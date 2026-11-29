import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

// Tauri sets TAURI_DEV_HOST when it runs on a phone or emulator.
const host = process.env.TAURI_DEV_HOST;

// Every build gets an id. It is baked into the app and written to /version.json, so a running app can tell when a newer build was deployed.
const buildId = new Date().toISOString();
const versionFile = (): Plugin => ({
  name: "version-json",
  generateBundle() { this.emitFile({ type: "asset", fileName: "version.json", source: JSON.stringify({ id: buildId }) }); },
});

export default defineConfig({
  plugins: [react(), versionFile()],
  define: { __BUILD_ID__: JSON.stringify(buildId) },
  clearScreen: false,
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules")) {
            if (id.includes("firebase")) return "vendor-firebase";
            if (id.includes("react") || id.includes("react-dom")) return "vendor-react";
            if (id.includes("docx")) return "vendor-docx";
            if (id.includes("pdf-lib")) return "vendor-pdf";
            return "vendor";
          }
        },
      },
    },
  },
  server: {
    port: 5173,
    strictPort: true,
    host: host ? "0.0.0.0" : false,
    hmr: host ? { protocol: "ws", host, port: 5174 } : undefined,
    watch: { ignored: ["**/src-tauri/**"] },
  },
});
