import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  build: {
    outDir: "dist",
    emptyOutDir: true,
    sourcemap: true,
    lib: {
      entry: {
        "core/index": path.resolve(__dirname, "lib/core/index.ts"),
        "react/index": path.resolve(__dirname, "lib/react/index.ts"),
        "devtools/index": path.resolve(__dirname, "lib/devtools/index.ts"),
        "devtools/react/index": path.resolve(__dirname, "lib/devtools/react/index.ts"),
      },
      formats: ["es"],
    },
    rollupOptions: {
      external: [/^react(\/.*)?$/, /^react-dom(\/.*)?$/],
      output: {
        chunkFileNames: "chunks/[name]-[hash].js",
      },
    },
  },
});
