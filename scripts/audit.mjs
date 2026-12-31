import fs from "node:fs";
import { chromium } from "playwright";
const dir = "docs/pilot/examples/";
const sample = JSON.parse(fs.readFileSync(dir + "reviewed.json"));
if (
  sample.records.some(
    (d) =>
      d.classification !== "synthetic" || !["screen", "later"].includes(d.id),
  )
)
  throw Error("Only the synthetic example can be printed");
const browser = await chromium.launch();
const p = await browser.newPage();
const esc = (x) => String(x).replaceAll("&", "&amp;").replaceAll("<", "&lt;");
const font = fs
  .readFileSync(
    "node_modules/@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-400-normal.woff2",
  )
  .toString("base64");
await p.setContent(
  "<style>@font-face{font-family:Plex;src:url(data:font/woff2;base64," +
    font +
    ")}@page{size:A4;margin:18mm}body{font:16px/1.45 Plex;color:#14282c}section{break-after:page}small{color:#186b5e}img{width:52%;display:block;margin:12px auto;border:1px solid #aac0bc}h1{border-top:4px solid #146453;padding-top:14px}p{margin:8px 0}</style>" +
    sample.records
      .map(
        (d) =>
          "<section><small>NEERTRACE / SYNTHETIC EXAMPLE / SIMULATED BROWSER REVIEW</small><h1>" +
          esc(d.name) +
          " · revision " +
          d.rev +
          "</h1><small>SHA-256 " +
          d.hash +
          '</small><img src="data:image/png;base64,' +
          fs
            .readFileSync("artifacts/" + d.id + "-audit.png")
            .toString("base64") +
          '"><h3>Review history</h3>' +
          d.audit
            .map(
              (a) =>
                "<p>r" +
                a.after +
                " · " +
                esc(a.op) +
                " · " +
                esc(a.reason) +
                "</p>",
            )
            .join("") +
          "<p>" +
          esc(d.concern) +
          " " +
          (d.concern ? "· open" : "") +
          "</p><small>" +
          sample.id +
          " · see reviewed.json for full geometry</small></section>",
      )
      .join(""),
);
await p.evaluate(() => document.fonts.ready);
await p.pdf({
  path: dir + "source-audit.pdf",
  preferCSSPageSize: true,
  printBackground: true,
});
await browser.close();
