import { resolve } from "node:path";
import { defineConfig } from "vite";

const pluginTarget = process.env.FIGMA_PLUGIN_TARGET ?? "es2017";
const pluginMinify = process.env.FIGMA_PLUGIN_MINIFY === "false" ? false : "esbuild";

export default defineConfig({
  build: {
    target: pluginTarget,
    minify: pluginMinify,
    outDir: "dist",
    emptyOutDir: false,
    lib: {
      entry: resolve(__dirname, "src/app/plugin.ts"),
      name: "FigOpsPlugin",
      formats: ["iife"],
      fileName: () => "plugin.js"
    },
    rollupOptions: {
      output: {
        inlineDynamicImports: true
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
