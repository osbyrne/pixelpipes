import { spawn, type ChildProcess } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const remote = args.includes("--remote");
const all = args.includes("--all");
const value = (key: string) => {
  const index = args.indexOf(key);
  return index >= 0 ? args[index + 1] : undefined;
};
const passthrough = args.filter(
  (arg, index) =>
    !["--remote", "--all", "--app", "--port"].includes(arg) &&
    args[index - 1] !== "--app" &&
    args[index - 1] !== "--port",
);
const requestedApp = value("--app") ?? "pixelpipes";
const appConfigs = {
  pixelpipes: { root: resolve(root, "apps/pixelpipes"), port: 5173 },
  pixelmod: { root: resolve(root, "apps/pixelmod"), port: 5174 },
  pixeltree: { root: resolve(root, "apps/pixeltree"), port: 5175 },
} as const;

if (remote && all) throw new Error("Tunnel mode supports one app at a time.");
if (!(requestedApp in appConfigs))
  throw new Error(`Unknown app: ${requestedApp}`);

const configuredPort = Number(value("--port"));
const selected = appConfigs[requestedApp as keyof typeof appConfigs];
const targets = all
  ? Object.entries(appConfigs).map(([name, config]) => ({ name, ...config }))
  : [
      {
        name: requestedApp,
        ...selected,
        port: Number.isInteger(configuredPort) && configuredPort > 0
          ? configuredPort
          : selected.port,
      },
    ];
const cloudflared = remote ? Bun.which("cloudflared") : undefined;
if (remote && !cloudflared) {
  console.error(
    "Remote development requires cloudflared on PATH. Install it from https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/",
  );
  process.exit(1);
}

const children = new Set<ChildProcess>();
let stopping = false;
let killTimer: ReturnType<typeof setTimeout> | undefined;

function stop(code: number, signal: NodeJS.Signals = "SIGTERM") {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const child of children) child.kill(signal);
  killTimer = setTimeout(() => {
    for (const child of children) child.kill("SIGKILL");
  }, 3000);
  killTimer.unref();
}

function track(child: ChildProcess, name: string) {
  children.add(child);
  child.on("error", (error) => {
    console.error(`${name}: ${error.message}`);
    stop(1);
  });
  child.on("close", (code, signal) => {
    children.delete(child);
    if (!stopping) stop(code ?? (signal ? 1 : 0));
    if (children.size === 0) clearTimeout(killTimer);
  });
  return child;
}

process.on("SIGINT", () => stop(130, "SIGINT"));
process.on("SIGTERM", () => stop(143));

const viteBin = join(
  dirname(fileURLToPath(import.meta.resolve("vite/package.json"))),
  "bin/vite.js",
);

function startVite(name: string, appRoot: string, port: number) {
  const serverHost = remote ? "127.0.0.1" : "0.0.0.0";
  const child = track(
    spawn(
      process.execPath,
      [
        viteBin,
        appRoot,
        "--config",
        join(appRoot, "vite.config.ts"),
        "--host",
        serverHost,
        "--port",
        String(port),
        "--strictPort",
        ...passthrough,
      ],
      {
        cwd: appRoot,
        stdio: ["inherit", remote ? "pipe" : "inherit", "inherit"],
      },
    ),
    `Vite (${name})`,
  );

  if (remote) {
    console.log(
      "Remote mode: the preview will be public to anyone with its URL.",
    );
    let output = "";
    let tunnelStarted = false;
    child.stdout!.on("data", (chunk: Buffer) => {
      process.stdout.write(chunk);
      if (tunnelStarted || stopping) return;
      output += chunk.toString().replace(/\x1b\[[0-9;]*m/g, "");
      const localUrl = output.match(/Local:\s+(http:\/\/[^\s]+)/)?.[1];
      if (!localUrl) return;
      tunnelStarted = true;
      track(
        spawn(
          cloudflared!,
          ["tunnel", "--url", localUrl, "--http-host-header", "localhost"],
          { stdio: "inherit" },
        ),
        "Cloudflare Tunnel",
      );
    });
  }
}

for (const target of targets) startVite(target.name, target.root, target.port);
