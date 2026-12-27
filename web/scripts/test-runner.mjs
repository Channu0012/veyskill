import { spawn } from "node:child_process";
import { existsSync, realpathSync } from "node:fs";
import path from "node:path";

const rawWebRoot = path.resolve(import.meta.dirname, "..");
const webRoot = realpathSync.native
  ? realpathSync.native(rawWebRoot)
  : realpathSync(rawWebRoot);
const repoRoot = path.resolve(webRoot, "..");
process.chdir(webRoot);

const localVitest = path.join(webRoot, "node_modules", "vitest", "vitest.mjs");
const fallbackNodeModules = path.join(repoRoot, "rea", "node_modules");
const fallbackVitest = path.join(fallbackNodeModules, "vitest", "vitest.mjs");

const vitestBin = existsSync(localVitest) ? localVitest : fallbackVitest;
if (!existsSync(vitestBin)) {
  console.error(
    "[test-runner] Could not locate vitest/vitest.mjs in web/node_modules or ../rea/node_modules."
  );
  process.exit(1);
}

const extraArgs = process.argv.slice(2);
const hasSubcommand = extraArgs.length > 0 && !extraArgs[0].startsWith("-");
const vitestArgs = hasSubcommand ? extraArgs : ["run", ...extraArgs];

const env = { ...process.env };
const existingNodePath = env.NODE_PATH ? env.NODE_PATH.split(path.delimiter) : [];
const nodePathParts = [
  path.join(webRoot, "node_modules"),
  fallbackNodeModules,
  ...existingNodePath,
].filter(Boolean);
env.NODE_PATH = Array.from(new Set(nodePathParts)).join(path.delimiter);

const child = spawn(process.execPath, [vitestBin, ...vitestArgs], {
  cwd: webRoot,
  env,
  stdio: "inherit",
});

for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, () => {
    if (!child.killed) {
      child.kill(sig);
    }
  });
}

child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
  }
  process.exit(code ?? 1);
});
