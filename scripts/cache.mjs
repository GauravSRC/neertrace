import fs from "node:fs";
import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";
const base = "apps/web/dist/";
const hash = (x) => createHash("sha256").update(x).digest("hex");
let files = {};
for (let n of fs.readdirSync(base, { recursive: true }).sort()) {
  n = n.replaceAll("\\", "/");
  if (fs.statSync(base + n).isFile() && !["sw.js", "assets.json"].includes(n)) {
    const b = fs.readFileSync(base + n);
    files["/" + n] = {
      sha: hash(b),
      decoded: n.endsWith(".gz") ? hash(gunzipSync(b)) : undefined,
      bytes: b.length,
      group: n.startsWith("ocr/")
        ? n.includes("hin.")
          ? "hin"
          : "eng"
        : "app",
    };
  }
}
fs.writeFileSync(base + "assets.json", JSON.stringify(files));
fs.writeFileSync(
  base + "sw.js",
  fs
    .readFileSync("scripts/sw.js", "utf8")
    // Some static servers apply Content-Encoding to the traineddata response.
    .replace("hash !== a.sha", "(hash !== a.sha && hash !== a.decoded)")
    .replace("VERSION", hash(JSON.stringify(files)).slice(0, 16))
    .replace("ASSET_LIST", JSON.stringify(files)),
);
console.log(
  "Asset bytes",
  Object.fromEntries(
    ["app", "eng", "hin"].map((g) => [
      g,
      Object.values(files).reduce(
        (a, e) => a + (e.group === g ? e.bytes : 0),
        0,
      ),
    ]),
  ),
);
