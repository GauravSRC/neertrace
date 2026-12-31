import { execFileSync } from "node:child_process";
import fs from "node:fs";
const win = process.platform === "win32";
const run = (c, ...args) => execFileSync(c, args, { stdio: "inherit" });
if (Number(process.versions.node.split(".")[0]) !== 22)
  console.warn("Tested on Node 22.14+, use Node 22 LTS");
run("node", process.env.npm_execpath, "ci");
if (!process.argv.includes("--web")) {
  if (!fs.existsSync(".venv"))
    run(
      win ? "py" : "python3",
      ...(win ? ["-3.12"] : []),
      "-m",
      "venv",
      ".venv",
    );
  const py = win ? ".venv/Scripts/python.exe" : ".venv/bin/python";
  const args = [
    "-r",
    "requirements.txt",
    ...(process.argv.includes("--ocr") ? ["-r", "ocr.txt"] : []),
  ];
  try {
    run("uv", "pip", "install", "--python", py, ...args);
  } catch {
    run(py, "-m", "pip", "install", ...args);
  }
  run("node", "node_modules/playwright/cli.js", "install", "chromium");
}
