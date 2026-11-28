import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// Commercial composition (M47): the open build resolves the tracked stub;
// a pro build sets SIMITLESS_COMMERCIAL_WEB to its own module path.
const commercialWeb =
  process.env.SIMITLESS_COMMERCIAL_WEB ?? path.resolve(import.meta.dirname, "src/commercial.ts");

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { "@commercial": commercialWeb },
    // A pro build's @commercial module lives in a sibling repo; dedupe so
    // its React resolves to this app's single instance.
    dedupe: ["react", "react-dom"],
  },
  server: {
    port: 5173,
    // The visitor's `Host` goes through unchanged, as it does through the
    // shipped proxy (docker/caddy/Caddyfile). The server decides things by
    // it — what a custom domain is a name for (B109), what a session made
    // there is good for (B130), where a sign-in link lands (B133) — and a
    // dev proxy that rewrote it to the API's own address made every one of
    // those untestable in a browser: the server only ever saw itself.
    proxy: {
      "/api": { target: "http://localhost:3001", changeOrigin: false },
      "/files": { target: "http://localhost:3001", changeOrigin: false },
      "/ws": { target: "ws://localhost:3001", ws: true, changeOrigin: false },
    },
  },
  test: {
    // Leaflet (view-map) touches window at import time.
    environment: "happy-dom",
  },
});
