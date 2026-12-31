import fs from "node:fs";
const dir = "apps/web/public/";
fs.mkdirSync(dir + "ocr", { recursive: true });
fs.cpSync("data/demo", dir + "demo", { recursive: true });
for (const lang of ["eng", "hin"])
  fs.copyFileSync(
    "node_modules/@tesseract.js-data/" +
      lang +
      "/4.0.0_best_int/" +
      lang +
      ".traineddata.gz",
    dir + "ocr/" + lang + ".traineddata.gz",
  );
fs.copyFileSync(
  "node_modules/tesseract.js/dist/worker.min.js",
  dir + "ocr/worker.min.js",
);
for (const file of fs.readdirSync("node_modules/tesseract.js-core"))
  if (file.endsWith("-lstm.wasm.js"))
    fs.copyFileSync(
      "node_modules/tesseract.js-core/" + file,
      dir + "ocr/" + file,
    );
for (const pkg of [
  "tesseract.js",
  "tesseract.js-core",
  "pdfjs-dist",
  "@fontsource/ibm-plex-sans",
  "@fontsource/ibm-plex-mono",
  "@fontsource/noto-sans-devanagari",
  "@fontsource/source-serif-4",
]) {
  const base = "node_modules/" + pkg + "/";
  const name = fs.readdirSync(base).find((n) => /^license|^ofl/i.test(n));
  if (name)
    fs.copyFileSync(base + name, dir + pkg.split("/").pop() + ".license.txt");
}
if (fs.existsSync("evidence/claims.json"))
  fs.copyFileSync("evidence/claims.json", dir + "evidence.json");
else fs.writeFileSync(dir + "evidence.json", "{}");
