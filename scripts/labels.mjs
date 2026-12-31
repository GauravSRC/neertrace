import { chromium } from "playwright";
import fs from "node:fs";
const font = fs
  .readFileSync(
    "node_modules/@fontsource/noto-sans-devanagari/files/noto-sans-devanagari-devanagari-400-normal.woff2",
  )
  .toString("base64");
fs.mkdirSync("data/labels", { recursive: true });
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 480, height: 80 } });
await p.setContent(
  "<style>@font-face{font-family:Noto;src:url(data:font/woff2;base64," +
    font +
    ")}body{margin:0;background:transparent;font:42px/80px Noto;color:#1a3639}</style><body>जल</body>",
);
await p.evaluate(() => document.fonts.ready);
for (const [k, t] of Object.entries({
  ...[
    "संस्था",
    "नमूना क्रमांक",
    "स्थान",
    "संग्रह तिथि",
    "रिपोर्ट तिथि",
    "प्रकार",
    "घटक",
    "परिणाम",
    "इकाई",
  ],
  title: "जल परीक्षण रिपोर्ट",
})) {
  await p.evaluate((s) => (document.body.textContent = s), t);
  await p.screenshot({
    path: "data/labels/" + k + ".png",
    omitBackground: true,
  });
}
await b.close();
