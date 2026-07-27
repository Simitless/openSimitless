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
    proxy: {
      "/api": "http://localhost:3001",
      "/files": "http://localhost:3001",
      "/ws": { target: "ws://localhost:3001", ws: true },
    },
  },
  test: {
    // Leaflet (view-map) touches window at import time.
    environment: "happy-dom",
  },
});
