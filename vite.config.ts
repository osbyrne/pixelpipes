import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";
import solid from "@solidjs/vite-plugin";

export default defineConfig({
  plugins: [solid({ include: /\.[jt]sx$/ }), tailwindcss()],
  resolve: { dedupe: ["solid-js", "@solidjs/web"] },
  optimizeDeps: {
    include: ["solid-js", "@solidjs/web"],
    exclude: ["@ui-sdk/core"],
  },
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
});
