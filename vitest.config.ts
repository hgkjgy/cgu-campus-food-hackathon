import { defineConfig } from "vitest/config";
import { sourceRoots } from "./tools/repo-checks/scope";

export default defineConfig({
  test: {
    include: sourceRoots.map((root) => `${root}/**/*.{test,spec}.{ts,tsx}`),
  },
});
