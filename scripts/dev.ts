import { spawn, type ChildProcess } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const remote = process.argv.includes("--remote");
const args = process.argv.slice(2).filter((arg) => arg !== "--remote");
const informational = args.some((arg) =>
  ["--help", "-h", "--version", "-v"].includes(arg),
);
const tunnelMode = remote && !informational;
const cloudflared = Bun.which("cloudflared");

if (tunnelMode && !cloudflared) {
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
const vite = track(
  spawn(
    process.execPath,
    [
      viteBin,
      "--host",
      tunnelMode ? "127.0.0.1" : "0.0.0.0",
      ...(tunnelMode
        ? ["--port", "5173", "--strictPort", "--clearScreen", "false"]
        : []),
      ...args,
    ],
    { stdio: ["inherit", tunnelMode ? "pipe" : "inherit", "inherit"] },
  ),
  "Vite",
);

if (tunnelMode) {
  console.log(
    "Remote mode: the preview will be public to anyone with its URL.",
  );
  let output = "";
  let tunnelStarted = false;
  vite.stdout!.on("data", (chunk: Buffer) => {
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
        {
          stdio: "inherit",
        },
      ),
      "Cloudflare Tunnel",
    );
  });
}
