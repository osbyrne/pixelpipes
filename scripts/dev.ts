import { spawn, type ChildProcess } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const remote = args.includes("--remote");
const value = (key: string) => {
  const index = args.indexOf(key);
  return index >= 0 ? args[index + 1] : undefined;
};
const passthrough = args.filter(
  (arg, index) =>
    !["--remote", "--app", "--port"].includes(arg) &&
    args[index - 1] !== "--app" &&
    args[index - 1] !== "--port",
);
const requestedApp = value("--app");
const launcherPort = 5172;
const appConfigs = {
  pixelpipes: {
    label: "Pixelpipes",
    root: resolve(root, "apps/pixelpipes"),
    port: 5173,
  },
  pixelmod: {
    label: "Pixelmod",
    root: resolve(root, "apps/pixelmod"),
    port: 5174,
  },
  pixeltree: {
    label: "Pixeltree",
    root: resolve(root, "apps/pixeltree"),
    port: 5175,
  },
} as const;

if (requestedApp && !(requestedApp in appConfigs))
  throw new Error(`Unknown app: ${requestedApp}`);

const configuredPort = Number(value("--port"));
const targets = requestedApp
  ? [
      {
        name: requestedApp,
        ...appConfigs[requestedApp as keyof typeof appConfigs],
        port:
          Number.isInteger(configuredPort) && configuredPort > 0
            ? configuredPort
            : appConfigs[requestedApp as keyof typeof appConfigs].port,
      },
    ]
  : Object.entries(appConfigs).map(([name, config]) => ({ name, ...config }));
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
let launcher: ReturnType<typeof Bun.serve> | undefined;

function stop(code: number, signal: NodeJS.Signals = "SIGTERM") {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  launcher?.stop(true);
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

const tunnelUrls = new Map<number, string>();
if (remote)
  console.log(
    "Remote mode: every preview will be public to anyone with its URL.",
  );

/** Opens a Cloudflare Quick Tunnel to a local port and records its public URL. */
function startTunnel(name: string, port: number) {
  const child = track(
    spawn(
      cloudflared!,
      [
        "tunnel",
        "--no-autoupdate",
        "--url",
        `http://127.0.0.1:${port}`,
        "--http-host-header",
        "localhost",
      ],
      { stdio: ["ignore", "inherit", "pipe"] },
    ),
    `Cloudflare Tunnel (${name})`,
  );
  let output = "";
  child.stderr!.on("data", (chunk: Buffer) => {
    if (tunnelUrls.has(port)) {
      // After startup, only surface cloudflared's errors.
      for (const line of chunk.toString().split("\n"))
        if (line.includes(" ERR ")) console.error(`${name} tunnel: ${line}`);
      return;
    }
    output += chunk.toString();
    const url = output.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/)?.[0];
    if (!url) return;
    tunnelUrls.set(port, url);
    output = "";
    console.log(`${name}: ${url}`);
  });
  child.stderr!.on("end", () => {
    if (!tunnelUrls.has(port) && output) process.stderr.write(output);
  });
}

function startVite(name: string, appRoot: string, port: number) {
  track(
    spawn(
      process.execPath,
      [
        viteBin,
        appRoot,
        "--config",
        join(appRoot, "vite.config.ts"),
        "--host",
        remote ? "127.0.0.1" : "0.0.0.0",
        "--port",
        String(port),
        "--strictPort",
        ...passthrough,
      ],
      {
        cwd: appRoot,
        stdio: "inherit",
        // Tunnelled pages are served over HTTPS on 443, so HMR must connect there.
        env: remote ? { ...process.env, PIXEL_REMOTE: "1" } : process.env,
      },
    ),
    `Vite (${name})`,
  );
  if (remote)
    startTunnel(appConfigs[name as keyof typeof appConfigs].label, port);
}

for (const target of targets) startVite(target.name, target.root, target.port);

if (!requestedApp) {
  const template = await Bun.file(join(root, "scripts/launcher.html")).text();
  const page = () =>
    template.replace(
      "<!--APPS-->",
      targets
        .map((target) => {
          if (!remote)
            return `<a data-port="${target.port}">${target.label}</a>`;
          const url = tunnelUrls.get(target.port);
          return url
            ? `<a href="${url}/">${target.label}</a>`
            : `<a aria-disabled="true">${target.label} (starting… reload)</a>`;
        })
        .join("\n    "),
    );
  launcher = Bun.serve({
    hostname: remote ? "127.0.0.1" : "0.0.0.0",
    port: launcherPort,
    fetch: () =>
      new Response(page(), {
        headers: { "content-type": "text/html; charset=utf-8" },
      }),
  });
  console.log(`Launcher: http://localhost:${launcherPort}/`);
  if (remote) startTunnel("Launcher", launcherPort);
}
