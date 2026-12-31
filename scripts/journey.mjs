import { chromium } from "playwright";
import { preview } from "vite";
import fs from "node:fs";
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
const mode = process.argv[2],
  record = mode === "record";
const remote = mode?.startsWith("https://");
const server = remote
  ? null
  : await preview({
      root: "apps/web",
      preview: { host: "127.0.0.1", port: 4189 },
    });
const base = remote ? mode : server.resolvedUrls.local[0].replace(/\/$/, "");
const b = await chromium.launch();
fs.mkdirSync("artifacts", { recursive: true });
const size = { width: 1440, height: 980 };
const c = await b.newContext({
  viewport: size,
  reducedMotion: "reduce",
  ...(record ? { recordVideo: { dir: "artifacts", size } } : {}),
});
const p = await c.newPage();
const errors = [],
  requests = [];
p.on("pageerror", (e) => {
  errors.push(e.message);
  console.error(e);
});
c.on("request", (r) => {
  if (/^https?:/.test(r.url())) requests.push([r.method(), r.url()]);
});
p.setDefaultTimeout(20000);
const click = (name) =>
  p.getByRole("button", { name, exact: true }).first().click();
const wait = async (n) => {
  if (record)
    await p.waitForTimeout(
      Math.max(50, n * 1000 - (performance.now() - start)),
    );
};
const screenshot = async (name) => {
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: "artifacts/" + name + ".png", fullPage: true });
};
const start = performance.now();
const timing = {};
try {
  await p.goto(base);
  await p.getByText("Water test records").waitFor();
  await screenshot("workspace");
  if (record)
    await p.evaluate(() => {
      const el = document.createElement("div");
      el.textContent = "AUTOMATED DEMO   /   SYNTHETIC";
      el.style =
        "position:fixed;bottom:4px;right:8px;background:#12292a;color:white;font:12px monospace;padding:5px;z-index:99";
      document.body.append(el);
    });
  await wait(6);
  await click("Start guided review");
  await p.locator("#f1").waitFor();
  await screenshot("review");
  console.log("guided", await p.locator(".fieldlist").innerText());
  await wait(16);
  await p.locator("#f10").click();
  await p.locator("polygon").first().waitFor();
  assert.equal(await p.locator("input[name=value]").inputValue(), "<0.05");
  await screenshot("qualifier");
  await wait(29);
  await p.locator("#f3").click();
  await p.locator("input[name=value]").fill("2026-04-03");
  await p
    .getByLabel("Review reason")
    .fill("Date order DD/MM/YYYY printed on source");
  await wait(39);
  await click("Save correction");
  await click("Approve listed fields");
  await wait(45);
  await click("Related samples");
  await wait(57);
  await click("Reject same sample");
  await p.getByText(/rejected · same_sample_record/).waitFor();
  await p
    .locator(".concern")
    .getByText(/Open concern/)
    .or(p.locator(".concern"))
    .first()
    .waitFor();
  await screenshot("cases");
  await wait(71);
  await click("Review L-208");
  await wait(80);
  await click("Approve listed fields");
  await wait(86);
  await p.goBack();
  await click("Approve follow-up");
  await p.getByText(/approved · followup_sample_for/).waitFor();
  await screenshot("linked");
  await wait(96);
  await click("Export");
  for (const fmt of ["JSON", "CSV"]) {
    const [file] = await Promise.all([p.waitForEvent("download"), click(fmt)]);
    const path = "artifacts/reviewed." + fmt.toLowerCase();
    await file.saveAs(path);
    if (fmt === "JSON") {
      const m = JSON.parse(fs.readFileSync(path));
      assert.equal(m.records.length, 2);
      assert(!m.records[0].disposition);
      assert.equal(m.records[0].observations[1].qualifier, "<");
    }
  }
  await wait(110);
  await click("Evidence");
  await screenshot("results");
  await wait(135);
  if (!record) {
    await p.goto(base + "/review/screen");
    await p.locator("#f1").waitFor();
    await p.setViewportSize({ width: 390, height: 844 });
    await click("हिन्दी");
    await p.locator("#f3").click();
    await click("Source · Collected");
    assert((await p.locator("polygon").count()) > 0);
    await screenshot("mobile");
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await p.setViewportSize(size);
    await click("EN");
    await p.goto(base + "/");
    async function upload(file, key) {
      const t = performance.now();
      await p
        .locator("input[type=file]")
        .setInputFiles({
          name: "unseen." + file.split(".").at(-1),
          mimeType: file.endsWith("pdf") ? "application/pdf" : "image/png",
          buffer: fs.readFileSync(file),
        });
      await p.locator("#f1").waitFor({ timeout: 80000 });
      timing[key] = Math.round(performance.now() - t);
      console.log(key, timing[key], await p.locator(".fieldlist").innerText());
      assert((await p.locator("polygon").count()) > 0);
      return p.locator("#f1").innerText();
    }
    assert.match(await upload("data/demo/study-a.pdf", "native"), /F-380/);
    await p.reload();
    await p.getByText(/No retained document/).waitFor();
    await p.goto(base + "/");
    assert.match(await upload("artifacts/fresh.png", "coldOCR"), /G-528/);
    await p.goto(base + "/settings");
    await p
      .getByText(/Not prepared/)
      .first()
      .waitFor();
    await click("Prepare English");
    await p
      .getByText("Ready", { exact: true })
      .first()
      .waitFor({ timeout: 90000 });
    await c.setOffline(true);
    await p.goto(base + "/");
    assert.match(await upload("artifacts/fresh.png", "offlineOCR"), /G-528/);
    await p.goto(base + "/");
    await upload("data/demo/mixed.pdf", "mixed");
    assert.match(await p.locator("main").innerText(), /Tesseract/);
    await c.setOffline(false);
  }
  assert.deepEqual(errors, []);
  assert.deepEqual(
    requests.filter(
      ([method, url]) =>
        method !== "GET" || new URL(url).origin !== new URL(base).origin,
    ),
    [],
  );
  if (!record)
    fs.writeFileSync(
      "artifacts/" + (remote ? "deployed" : "browser") + ".json",
      JSON.stringify(
        {
          base,
          browser: b.version(),
          timing,
          requests: requests.length,
          offOrigin: 0,
          post: 0,
          exit: 0,
        },
        null,
        2,
      ),
    );
  console.log("Browser verified", base);
} catch (e) {
  await screenshot("failure");
  console.error((await p.locator("body").innerText()).slice(0, 850));
  throw e;
} finally {
  await c.close();
  if (record) await p.video().saveAs("artifacts/NeerTrace_Demo.webm");
  await b.close();
  if (server) await server.close();
}
