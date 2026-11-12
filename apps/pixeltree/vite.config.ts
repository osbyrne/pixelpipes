import { defineConfig } from "vite";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createAppViteConfig } from "../../tooling/vite.ts";

const appRoot = dirname(fileURLToPath(import.meta.url));
export default defineConfig(({ mode }) =>
  createAppViteConfig({ root: appRoot, port: 5175, mode }),
);
