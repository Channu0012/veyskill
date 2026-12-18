import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const webRoot = path.resolve(import.meta.dirname, "..");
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
  if (
    (subcommand === "build" || subcommand === "dev") &&
    !args.includes("--webpack") &&
    !args.includes("--turbopack")
  ) {
    args.push("--webpack");
  }
}

const child = spawn(process.execPath, args, {
  cwd: webRoot,
  env,
  stdio: "inherit",
});

child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
  }
  process.exit(code ?? 1);
});
