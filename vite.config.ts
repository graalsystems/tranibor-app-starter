// SPDX-License-Identifier: Apache-2.0
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: { outDir: "dist/client", emptyOutDir: true },
  // `npm run dev:web` sends the API and the sign-in to `npm run dev:server`.
  server: {
    proxy: {
      "/api": "http://localhost:8080",
      "/auth": "http://localhost:8080",
    },
  },
  test: {
    projects: [
      { extends: true, test: { name: "server", include: ["test/server/**/*.test.ts"], environment: "node" } },
      { extends: true, test: { name: "client", include: ["test/client/**/*.test.tsx"], environment: "jsdom" } },
    ],
  },
});
