import { defineConfig } from "vite";
import solid from "@solidjs/vite-plugin";
import stylex from "@stylexjs/unplugin";
export default defineConfig({
  plugins: [
    stylex.vite({
      dev: process.env.NODE_ENV !== "production",
      useCSSLayers: true,
      runtimeInjection: false,
    }),
    solid(),
  ],
  server: { host: "0.0.0.0" },
});
