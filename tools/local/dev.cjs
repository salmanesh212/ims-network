/* eslint-disable @typescript-eslint/no-require-imports -- Cross-platform CLI */
// Starts `next dev` for the local Docker database (see docs/local-development.md).
const { spawn } = require("node:child_process");
const path = require("node:path");
// Forward slashes: NODE_OPTIONS treats backslashes inside quotes as escapes.
const preload = path.join(__dirname, "neon-fetch-preload.cjs").replaceAll("\\", "/");
const next = require.resolve("next/dist/bin/next");
const env = { ...process.env, NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ""} --require "${preload}"`.trim() };
const child = spawn(process.execPath, [next, "dev", ...process.argv.slice(2)], { stdio: "inherit", env });
child.on("exit", (code) => process.exit(code ?? 1));
