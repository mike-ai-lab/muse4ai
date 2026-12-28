/**
 * Dev launcher: builds main once, starts Vite dev server (HMR on port 5199),
 * then launches Electron pointed at it via MUSE4AI_DEV_URL.
 * Renderer changes hot-reload instantly. Main changes require Ctrl+C and re-run.
 */
import { spawn } from "node:child_process";
import { createServer } from "vite";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

// Ensure node is on PATH for all child processes (needed when launched from a shell without node in PATH).
const nodeDir = path.dirname(process.execPath);
process.env.PATH = `${nodeDir}${path.delimiter}${process.env.PATH ?? ""}`;

// 1. Build the main process (fast, ~1s with esbuild).
console.log("[dev] Building main process...");
await new Promise((resolve, reject) => {
  const p = spawn(process.execPath, ["scripts/build-main.mjs"], { cwd: root, stdio: "inherit" });
  p.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`build-main exited ${code}`))));
});
console.log("[dev] Main built.");

// 2. Start Vite dev server.
const vite = await createServer({ root: path.join(root, "src/renderer"), configFile: path.join(root, "vite.config.ts") });
await vite.listen();
const devUrl = `http://localhost:${vite.config.server.port ?? 5199}`;
vite.printUrls();
console.log(`[dev] Renderer at ${devUrl}`);

// 3. Launch Electron with the dev URL in the environment.
const electron = spawn(
  process.platform === "win32" ? ".\\node_modules\\.bin\\electron.cmd" : "./node_modules/.bin/electron",
  ["."],
  {
    cwd: root,
    stdio: "inherit",
    env: { ...process.env, MUSE4AI_DEV_URL: devUrl },
    shell: process.platform === "win32",
  },
);

electron.on("close", async () => {
  await vite.close();
  process.exit(0);
});

process.on("SIGINT", async () => {
  electron.kill();
  await vite.close();
  process.exit(0);
});
