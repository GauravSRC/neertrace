import { spawnSync } from "node:child_process";
const cmd =
  process.platform === "win32"
    ? ".venv/Scripts/python.exe"
    : ".venv/bin/python";
const r = spawnSync(cmd, process.argv.slice(2), {
  stdio: "inherit",
  env: { ...process.env, PYTHONPATH: "python", PYTHONUTF8: "1" },
});
if (r.error) console.error("Run npm run setup first", r.error.message);
process.exit(r.status ?? 1);
