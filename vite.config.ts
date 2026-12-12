import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: "./",
  worker: { format: "es" },
  // ONNX Runtime Web locates its .wasm via import.meta.url; Vite bundles it as an asset.
  optimizeDeps: { exclude: ["onnxruntime-web"] },
});
