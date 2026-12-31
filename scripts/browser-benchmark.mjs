import { createServer } from "vite";
import { chromium } from "playwright";
import fs from "node:fs";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
const labels = JSON.parse(fs.readFileSync("data/benchmark/standard.json"));
const cases = labels
  .filter((x) => x.split === "test")
  .map(({ id, file, digest }) => ({ id, file, digest }));
const server = await createServer({
  root: "apps/web",
  server: { host: "127.0.0.1", port: 4191, hmr: false, strictPort: true },
});
await server.listen();
const b = await chromium.launch();
const page = await b.newPage();
const rows = [];
try {
  await page.goto("http://127.0.0.1:4191/evidence.json");
  await page.evaluate(async () => {
    window.readFile = (await import("/src/read.ts")).read;
  });
  for (const { id, file, digest } of cases) {
    const raw = fs.readFileSync("artifacts/cohort/" + file);
    const row = await page.evaluate(
      async ({ data, ext }) => {
        const ctrl = new AbortController(),
          timer = setTimeout(() => ctrl.abort(), 90000);
        const file = new File([Uint8Array.fromBase64(data)], "page." + ext);
        const start = performance.now();
        try {
          const { doc } = await window.readFile(
            file,
            () => {},
            ctrl.signal,
            "eng",
          );
          const positions = {};
          for (const f of doc.fields) {
            const points = doc.pages[f.page].tokens
              .filter((t) => f.refs.includes(t.id))
              .flatMap((t) => t.polygon);
            if (points.length)
              positions[f.key] =
                points.reduce((s, p) => s + p[1], 0) / points.length;
          }
          return {
            digest: doc.hash,
            ms: Math.round(performance.now() - start),
            positions,
            values: Object.fromEntries(doc.fields.map((f) => [f.key, f.value])),
            uncertain: doc.fields
              .filter((f) => f.status === "unresolved")
              .map((f) => f.key),
            status: doc.status,
            ocr: Number(doc.engine.includes("Tesseract")),
          };
        } finally {
          clearTimeout(timer);
        }
      },
      { data: raw.toString("base64"), ext: file.split(".").at(-1) },
    );
    assert.equal(row.digest, digest);
    row.engine = "browser";
    row.id = id;
    row.attempts = [];
    row.rss = 0;
    rows.push(row);
    console.log(rows.length, "/", cases.length, row.ms, row.status);
    fs.writeFileSync(
      "artifacts/browser-rows.json",
      JSON.stringify({ rows, version: b.version() }),
    );
  }
  execFileSync("node", ["scripts/py.mjs", "scripts/browser_metrics.py"], {
    stdio: "inherit",
  });
} finally {
  await b.close();
  await server.close();
}
