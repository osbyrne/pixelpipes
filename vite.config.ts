import { defineConfig } from "vite";
import solid from "@solidjs/vite-plugin";
import stylex from "@stylexjs/unplugin";

export default defineConfig(({ mode }) => ({
  plugins: [
    stylex.vite({
      dev: mode !== "production",
      useCSSLayers: true,
      runtimeInjection: false,
    }),
    solid({ include: /\.[jt]sx$/ }),
  ],
  resolve: { dedupe: ["solid-js", "@solidjs/web"] },
  optimizeDeps: { include: ["solid-js", "@solidjs/web"] },
  server: {
    host: "0.0.0.0",
    port: 5173,
    strictPort: true,
  },
  preview: {
    host: "0.0.0.0",
    port: 4173,
    strictPort: true,
  },
}));
