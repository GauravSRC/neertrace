import fs from "node:fs";
import { execFileSync } from "node:child_process";
const sha = execFileSync("git", ["rev-parse", "HEAD"], {
  encoding: "utf8",
}).trim();
if (!/^[0-9a-f]{40}$/.test(sha)) throw Error("Missing source SHA");
fs.mkdirSync("artifacts", { recursive: true });
const s = fs
  .readFileSync("notebooks/neertrace_kaggle.ipynb", "utf8")
  .replace('REPO_REF = \\"\\"', 'REPO_REF = \\"' + sha + '\\"');
if (!s.includes(sha)) throw Error("Notebook cell changed");
fs.writeFileSync("artifacts/neertrace_kaggle.ipynb", s);
fs.writeFileSync(
  "artifacts/kaggle_config.py",
  JSON.parse(s).cells[1].source.join("") + "\n",
);
console.log("Import artifacts/neertrace_kaggle.ipynb ·", sha);
