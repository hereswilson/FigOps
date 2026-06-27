import { resolve } from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  root: ".",
  base: "./",
  build: {
    outDir: "dist",
    emptyOutDir: true,
    rollupOptions: {
      input: resolve(__dirname, "src/app/ui.html"),
      output: {
        entryFileNames: "ui.[hash].js",
        assetFileNames: "assets/[name].[hash][extname]"
      }
    }
  },
  resolve: {
    alias: {
      "@app": resolve(__dirname, "src/app"),
      "@core": resolve(__dirname, "src/core"),
      "@generated": resolve(__dirname, "src/generated"),
      "@modules": resolve(__dirname, "src/modules")
    }
  }
});
