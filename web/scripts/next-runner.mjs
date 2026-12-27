import { spawn } from "node:child_process";
import { existsSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const rawWebRoot = path.resolve(import.meta.dirname, "..");
const webRoot = realpathSync.native ? realpathSync.native(rawWebRoot) : realpathSync(rawWebRoot);
process.chdir(webRoot);
const [subcommand = "dev", ...restArgs] = process.argv.slice(2);

const hasHostFlag =
  restArgs.includes("-H") || restArgs.includes("--hostname");
const normalizedRestArgs =
  (subcommand === "dev" || subcommand === "start") && !hasHostFlag
    ? ["-H", "127.0.0.1", ...restArgs]
    : restArgs;

const env = { ...process.env };
const args = [
  path.join(webRoot, "node_modules", "next", "dist", "bin", "next"),
  subcommand,
  ...normalizedRestArgs,
];

let nativeBlocked = false;
if (process.platform === "win32") {
  try {
    require("@next/swc-win32-x64-msvc");
  } catch {
    nativeBlocked = true;
  }
}

const wasmDir = path.join(webRoot, "node_modules", "@next", "swc-wasm-nodejs");
if (nativeBlocked && existsSync(wasmDir)) {
  env.NEXT_TEST_WASM = "1";
  env.NEXT_TEST_WASM_DIR = wasmDir;
}

if (
  (subcommand === "build" || (subcommand === "dev" && nativeBlocked)) &&
  !args.includes("--webpack") &&
  !args.includes("--turbopack")
) {
  args.push("--webpack");
}

const child = spawn(process.execPath, args, {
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
