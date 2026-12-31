import { execFileSync } from "node:child_process";
const n = Number(execFileSync("git", ["rev-list", "--all", "--count"]));
console.log(n, "commits used,", 23 - n, "left");
if (n >= (process.argv.includes("--release") ? 23 : 20))
  throw Error("Commit budget reserved or exhausted");
