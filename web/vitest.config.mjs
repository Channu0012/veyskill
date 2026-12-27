import { existsSync, realpathSync } from "node:fs";
import path from "node:path";

const rawDir = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
const webRoot = realpathSync.native ? realpathSync.native(rawDir) : realpathSync(rawDir);
const fallbackVitestRoot = path.resolve(webRoot, "..", "rea", "node_modules", "vitest");
const localVitestRoot = path.join(webRoot, "node_modules", "vitest");
const vitestPkgDir = existsSync(localVitestRoot) ? localVitestRoot : fallbackVitestRoot;

const vitestConfig = {
  resolve: {
    alias: {
      "@": path.join(webRoot, "src"),
      vitest: vitestPkgDir,
    },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    globals: false,
    clearMocks: true,
    restoreMocks: true,
  },
};

export default vitestConfig;
