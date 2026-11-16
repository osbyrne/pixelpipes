import { resolve } from "node:path";
import solid from "@solidjs/vite-plugin";
import stylex from "@stylexjs/unplugin";
import type { UserConfig } from "vite";

export function createAppViteConfig(options: {
  root: string;
  port: number;
  mode: string;
}): UserConfig {
  return {
    root: resolve(options.root),
    plugins: [
      stylex.vite({
        dev: options.mode !== "production",
        useCSSLayers: true,
        runtimeInjection: false,
      }),
      solid({ include: /\.[jt]sx$/ }),
    ],
    resolve: { dedupe: ["solid-js", "@solidjs/web"] },
    optimizeDeps: { include: ["solid-js", "@solidjs/web"] },
    server: {
      host: "0.0.0.0",
      port: options.port,
      strictPort: true,
      // Set by scripts/dev.ts --remote: the page is reached through an HTTPS tunnel.
      hmr: process.env.PIXEL_REMOTE ? { clientPort: 443 } : undefined,
    },
    preview: { host: "0.0.0.0", port: options.port + 1000, strictPort: true },
  };
}
