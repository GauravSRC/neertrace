import type { Doc, Proposal } from "../../../packages/domain";
import { keys, problem, valid } from "../../../packages/domain";
import type { Worker as OCRWorker } from "tesseract.js";
type Page = Doc["pages"][number];
type Token = Page["tokens"][number];
export type Item = { doc: Doc; images: string[]; source: Blob };
const xy = (t: Token) => [
  Math.min(...t.polygon.map((p) => p[0])),
  t.polygon.reduce((a, p) => a + p[1], 0) / 4,
];
const join = (t: Token[]) =>
  t
    .map((i) => i.text.trim())
    .join(" ")
    .trim();
const aliases = [
  "issuer|laboratory name",
  "sample(?: id| no\\.?)?",
  "site|location",
  "collected|collection date",
  "reported|report date",
  "kind|test type",
];
export function parse(pages: Page[]) {
  const out = new Map<string, Proposal>();
  let count = 0,
    concern = "";
  pages.forEach((p, page) => {
    const add = (key: string, v: string, ts: Token[]) => {
      const prev = out.get(key);
      if (prev && prev.value !== v) {
        prev.reason = "Conflicting values";
        prev.status = "unresolved";
        return;
      }
      const reason =
        problem(key, v) ||
        (ts.some((t) => t.score !== null && t.score < 80)
          ? "Check OCR reading"
          : "");
      out.set(key, {
        key,
        raw: v,
        value: v,
        page,
        refs: ts.map((t) => t.id),
        reason,
        status: reason ? "unresolved" : "proposed",
      });
    };
    const lines: Token[][] = [];
    for (const t of [...p.tokens].sort((a, b) => xy(a)[1] - xy(b)[1])) {
      const last = lines.at(-1);
      if (last && Math.abs(xy(last[0])[1] - xy(t)[1]) < 0.015) last.push(t);
      else lines.push([t]);
    }
    let heads: [string, number][] = [];
    for (const line of lines) {
      line.sort((a, b) => xy(a)[0] - xy(b)[0]);
      const s = join(line);
      if (/reported concern|follow.up requested/i.test(s)) {
        concern = s;
        add("Concern", s, line);
        continue;
      }
      if (
        aliases.some((a, i) => {
          const m = s.match(
            new RegExp("^(?:" + a + ")\\s*[:#-]?\\s*(.+)$", "i"),
          );
          if (m) add(keys[i], m[1].trim(), line);
          return !!m;
        })
      )
        continue;
      const cols: [string, number][] = [];
      [/^(analyte|parameter|test)$/i, /^(result|value)$/i, /^units?$/i].forEach(
        (r, i) => {
          const t = line.find((t) => r.test(t.text.trim()));
          if (t) cols.push([keys[6 + i], xy(t)[0]]);
        },
      );
      if (cols.length === 3) {
        heads = cols;
        continue;
      }
      if (!heads.length || line.length < 2 || /synthetic|retain this/i.test(s))
        continue;
      const cells: Record<string, Token[]> = {
        Analyte: [],
        Result: [],
        Unit: [],
      };
      for (const t of line) {
        const x = xy(t)[0];
        const k = heads.reduce((a, b) =>
          Math.abs(a[1] - x) <= Math.abs(b[1] - x) ? a : b,
        )[0];
        cells[k].push(t);
      }
      if (!cells.Analyte.length) continue;
      count++;
      for (const [k, t] of Object.entries(cells))
        add(k + (count > 1 ? " " + count : ""), join(t), t.length ? t : line);
    }
  });
  for (const k of keys)
    if (!out.has(k))
      out.set(k, {
        key: k,
        raw: "",
        value: "",
        page: 0,
        refs: [],
        status: "unresolved",
        reason: "Source or header missing",
      });
  return {
    fields: [
      ...keys.map((k) => out.get(k)!),
      ...[...out.values()].filter((t) => !keys.includes(t.key)),
    ],
    concern,
  };
}
async function sha(data: ArrayBuffer) {
  return Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", data)),
    (v) => v.toString(16).padStart(2, "0"),
  ).join("");
}
export function imageSize(data: Uint8Array) {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  if (data[0] === 137) return [view.getUint32(16), view.getUint32(20)];
  for (let i = 2; i < data.length - 9;) {
    if (data[i] !== 255) break;
    const tag = data[i + 1],
      n = view.getUint16(i + 2);
    if ([192, 193, 194].includes(tag))
      return [view.getUint16(i + 7), view.getUint16(i + 5)];
    if (n < 2) break;
    i += n + 2;
  }
  throw Error("Unsupported JPEG header");
}
export async function read(
  file: File,
  progress: (s: string) => void,
  signal: AbortSignal,
  lang: string,
  syntheticId?: string,
): Promise<Item> {
  if (file.size > 10000000 || file.size < 20)
    throw Error("Choose a file up to 10 MB.");
  const data = new Uint8Array(await file.arrayBuffer()),
    started = new Date().toISOString();
  const pdf =
    String.fromCharCode(...data.slice(0, 5)) === "%PDF-" &&
    /\.pdf$/i.test(file.name);
  const png =
    data.slice(0, 8).join() === "137,80,78,71,13,10,26,10" &&
    /\.png$/i.test(file.name);
  const jpeg =
    data[0] === 255 &&
    data[1] === 216 &&
    data[2] === 255 &&
    /\.jpe?g$/i.test(file.name);
  if (!pdf && !png && !jpeg)
    throw Error("Check file signature and extension. Choose PDF, PNG or JPEG.");
  const hash = await sha(data.buffer),
    images: string[] = [],
    pages: Page[] = [];
  const canvas = document.createElement("canvas"),
    ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  let worker: OCRWorker | undefined,
    cleanup = () => {},
    status = "ok";
  const stop = () => {
    worker?.terminate();
    worker = undefined;
    cleanup();
  };
  signal.addEventListener("abort", stop);
  async function capture(p: Page, ocr: boolean) {
    signal.throwIfAborted();
    images.push(canvas.toDataURL("image/png"));
    if (ocr) {
      progress("Reading page " + (pages.length + 1) + " with Tesseract");
      try {
        const t = await import("tesseract.js");
        worker ??= await t.createWorker(lang, t.OEM.LSTM_ONLY, {
          workerPath: "/ocr/worker.min.js",
          corePath: "/ocr",
          langPath: "/ocr",
          workerBlobURL: false,
          cacheMethod: "none",
          errorHandler: () => {},
        });
        signal.throwIfAborted();
        const { data: r } = await worker.recognize(
          canvas,
          {},
          { blocks: true },
        );
        const tokens: Token[] = [];
        for (const b of r.blocks ?? [])
          for (const a of b.paragraphs)
            for (const l of a.lines)
              for (const word of l.words) {
                const { x0, y0, x1, y1 } = word.bbox;
                tokens.push({
                  id: String(tokens.length),
                  text: word.text,
                  level: "word",
                  score: word.confidence,
                  polygon: [
                    [x0, y0],
                    [x1, y0],
                    [x1, y1],
                    [x0, y1],
                  ].map(([x, y]) => [x / canvas.width, y / canvas.height]),
                });
              }
        p.method = "Tesseract 7";
        if (tokens.length) p.tokens = tokens;
        if (tokens.length < 3) status = "unreadable";
      } catch {
        signal.throwIfAborted();
        status = "adapter_unavailable";
        p.method = "OCR unavailable";
      }
    }
    pages.push(p);
  }
  try {
    progress("Rendering original");
    if (pdf) {
      const lib = await import("pdfjs-dist");
      lib.GlobalWorkerOptions.workerSrc = (
        await import("pdfjs-dist/build/pdf.worker.min.mjs?url")
      ).default;
      const task = lib.getDocument({
        data,
        maxImageSize: 16000000,
        useWasm: false,
        enableXfa: false,
        stopAtErrors: true,
        isOffscreenCanvasSupported: false,
      });
      cleanup = () => {
        void task.destroy();
      };
      const doc = await task.promise;
      if (doc.numPages > 5)
        throw Error("Limit of five pages. Split the file first.");
      for (let n = 1; n <= doc.numPages; n++) {
        signal.throwIfAborted();
        const page = await doc.getPage(n),
          base = page.getViewport({ scale: 1 });
        const w = base.width,
          h = base.height;
        if (!(
          w * h > 0 &&
          Math.max(w, h) < 12000 &&
          Math.max(w / h, h / w) < 20
        ))
          throw Error("Page dimensions outside limits");
        const v = page.getViewport({
          scale: Math.min(2.4, Math.sqrt(3000000 / (w * h))),
        });
        canvas.width = Math.ceil(v.width);
        canvas.height = Math.ceil(v.height);
        await page.render({
          canvas,
          viewport: v,
          annotationMode: lib.AnnotationMode.DISABLE,
        }).promise;
        const content = await page.getTextContent(),
          tokens: Token[] = [];
        for (const item of content.items) {
          if (!("str" in item) || !item.str.trim()) continue;
          const [a, b, c, d, x, y] = lib.Util.transform(
            v.transform,
            item.transform,
          );
          const length = Math.hypot(a, b) || 1,
            scale = (item.width * v.scale) / length;
          const style = content.styles[item.fontName],
            ascent = style?.ascent ?? 0.85,
            descent = style?.descent ?? -0.2;
          const polygon = [
            [0, ascent],
            [scale, ascent],
            [scale, descent],
            [0, descent],
          ].map(([i, j]) => [
            (x + a * i + c * j) / canvas.width,
            (y + b * i + d * j) / canvas.height,
          ]);
          tokens.push({
            id: String(tokens.length),
            level: "span",
            text: item.str,
            score: null,
            polygon,
          });
          if (tokens.length > 15000) throw Error("Page too dense");
        }
        const ops = await page.getOperatorList();
        const raster = ops.fnArray.some((op) =>
          [
            lib.OPS.paintImageXObject,
            lib.OPS.paintInlineImageXObject,
            lib.OPS.paintImageMaskXObject,
          ].some((code) => code === op),
        );
        const incomplete =
          !/\b(result|value|unit)\b/i.test(join(tokens)) || tokens.length < 6;
        await capture(
          {
            size: [w, h],
            rendered: [canvas.width, canvas.height],
            crop: page.view,
            rotation: page.rotate,
            transform: v.transform,
            tokens,
            method: "PDF.js 6.5.438",
          },
          raster || incomplete,
        );
        page.cleanup();
      }
    } else {
      const [w, h] = imageSize(data);
      if (!w || !h || w * h > 16000000 || Math.max(w, h) > 10000)
        throw Error("Resize image below 16 MP and 10,000 px per side");
      const bm = await createImageBitmap(file, {
        imageOrientation: "from-image",
      });
      const scale = Math.min(1, Math.sqrt(3000000 / (w * h)));
      canvas.width = Math.ceil(bm.width * scale);
      canvas.height = Math.ceil(bm.height * scale);
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bm, 0, 0, canvas.width, canvas.height);
      const size = [bm.width, bm.height];
      bm.close();
      await capture(
        {
          size,
          rendered: [canvas.width, canvas.height],
          crop: [0, 0, ...size],
          rotation: 0,
          transform: [
            canvas.width / size[0],
            0,
            0,
            canvas.height / size[1],
            0,
            0,
          ],
          tokens: [],
          method: "image",
        },
        true,
      );
    }
    signal.throwIfAborted();
    const engine = [...new Set(pages.map((p) => p.method))].join(" + ");
    const config = await sha(
      new TextEncoder().encode(engine + lang + "rules1.0").buffer,
    );
    const doc: Doc = {
      schemaVersion: "1.0",
      id: syntheticId || crypto.randomUUID(),
      hash,
      name: file.name.replace(/[/\\\u0000-\u001f]/g, "_").slice(0, 160),
      mime: pdf ? "application/pdf" : png ? "image/png" : "image/jpeg",
      bytes: file.size,
      classification: syntheticId ? "synthetic" : "unclassified",
      storage: "browser",
      run: crypto.randomUUID(),
      engine,
      language: lang,
      started,
      config,
      status,
      pages,
      ...parse(pages),
      rev: 1,
      audit: [],
      approved: null,
      links: [],
      disposition: "",
    };
    if (status !== "ok")
      for (const f of doc.fields) {
        f.reason = "OCR incomplete. Check source or retake";
        f.status = "unresolved";
      }
    if (!valid(doc)) throw Error("Incompatible record");
    return { doc, images, source: file };
  } finally {
    signal.removeEventListener("abort", stop);
    stop();
    canvas.width = canvas.height = 0;
  }
}
