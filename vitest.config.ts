import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: [
      "contract/**/*.{test,spec}.{ts,tsx}",
      "tools/**/*.{test,spec}.{ts,tsx}",
      "backend/**/*.{test,spec}.{ts,tsx}",
      "frontend/**/*.{test,spec}.{ts,tsx}",
    ],
  },
});
