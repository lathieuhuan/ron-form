/// <reference types="vitest/config" />

import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import checker from "vite-plugin-checker";

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    checker({
      typescript: true,
    }),
  ],
  resolve: {
    alias: {
      "@lib": path.resolve(__dirname, "./lib"),
      "@src": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    outDir: "dist-demo",
  },
  test: {
    root: "./",
    typecheck: {
      exclude: ["src", "lib/react"],
      include: ["lib/**/*.test-d.ts"],
      tsconfig: "tsconfig.vitest.json",
    },
  },
});
