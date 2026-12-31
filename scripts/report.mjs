import { chromium } from "playwright";
import fs from "node:fs";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
const read = (p) => fs.readFileSync(p, "utf8");
const load = (p) => JSON.parse(read(p));
const evidence = load("evidence/claims.json"),
  { run, source, scope, metrics: m, examples, demo, video, origin } = evidence;
const frozen = load("evidence/runs/" + run + "/public.json");
for (const k of Object.keys(frozen))
  assert.deepEqual(evidence[k], frozen[k], k);
const web = load("evidence/browser.json"),
  a = m["one-pass"],
  b = m.rules,
  c = m.reread;
const dir = "submission/",
  out = dir + "upload/";
fs.mkdirSync(out, { recursive: true });
const sha = (file) =>
  createHash("sha256").update(fs.readFileSync(file)).digest("hex");
const stamp = createHash("sha256");
for (const file of [
  "scripts/report.mjs",
  "evidence/claims.json",
  "evidence/browser.json",
  "evidence/screens/qualifier.png",
  "evidence/screens/linked.png",
  "package-lock.json",
])
  stamp.update(sha(file));
const fingerprint = stamp.digest("hex");
const repo = "https://github.com/GauravSRC/neertrace";
const short = source.slice(0, 10),
  human =
    "Pilot workflow and export package prepared; partner validation pending.";
const pct = (x) => (x * 100).toFixed(1) + "%";
const fraction = (n, d) => n + " / " + d;
const score = (v) => fraction(v.exact, v.n);
const main = score(a) + " exact tuples (" + pct(a.exact / a.n) + ")";
const interval = a.interval.map(pct).join(" to ");
const comparison = Object.entries(m)
  .filter(([k]) => !["abstain", "naive"].includes(k))
  .map(([k, v]) => k + " " + score(v))
  .join(", ");
for (const v of Object.values(m))
  assert(
    v.n === a.n &&
      v.exact <= v.proposed &&
      v.proposed <= v.n &&
      v.supported <= v.exact,
  );
assert(
  a.n > 0 && a.cases > 0 && evidence.status.benchmark === "measured_synthetic",
);
const optional = ["vlm", "gemini"]
  .map(
    (k) =>
      k.toUpperCase() +
      " " +
      (m[k]
        ? score(m[k])
        : evidence.stages[k]
          ? "incomplete or unavailable"
          : "not run"),
  )
  .join(" · ");
const controls = [
  m.native &&
    "On these same source bytes, the text-only control recovered " +
      score(m.native) +
      " complete tuples. Raster-only documents give that control no usable text.",
  m.browser &&
    "An independent Chromium run with PDF.js and English Tesseract returned " +
      score(m.browser) +
      " on the same held-out pages. It matched "+m.browser.language.hi.join(" / ")+" rows on Hindi-labelled forms and proposed the wrong same-sample link in "+m.browser.wrongSame+" of "+m.browser.pairs+" pairs. This is a concrete reason to check identity before approving any link.",
  "The one-pass pipeline proposed " +
    fraction(a.proposed, a.n) +
    " complete tuples. Of these, " +
    (a.proposed - a.exact) +
    " had at least one incorrect component. " +
    a.supported +
    " had both an exact reading and the expected result-row association. The source-region check uses the center of the supporting tokens. It cannot establish a correct table cell.",
  "In the Python one-pass run, among " +
    a.pairs +
    " related document pairs, " +
    a.wrongSame +
    " received a wrong same-sample proposal and " +
    a.unresolvedLinks +
    " were left unresolved. These are software proposals measured before a human decision. The benchmark does not tell us whether a reviewer would accept a mistaken link.",
]
  .filter(Boolean)
  .join(" ");
const summary = [
  "NeerTrace | Evidence-linked water-test follow-up",
  "Gaurav Singh, IIT (BHU) Varanasi · individual entry under outlier",
  "A coordinator receives a field screening record for W-017 and a laboratory report for W-071. Both describe the same well. A single mistaken link could hide an outstanding request for follow-up. I built NeerTrace to let a reviewer trace each proposed value back to the document and decide what belongs together.",
  "Stage 3 described a design. I have since built a working browser application, an authenticated local service, an original synthetic benchmark and a proposed offline handoff. A reviewer can load a small PDF, PNG or JPEG, inspect the source highlight, correct a date with a reason, reject the wrong sample and approve a later collection as a separate follow-up. Reviewed revisions export as CSV and JSON. Changes require review again. A reported concern stays open until a separate authorized decision with reviewed evidence.",
  "The browser uses PDF.js for native text and Tesseract for images. Uploads stay in memory by default. Offline OCR requires a prior asset download. The private prototype runs on loopback with SQLite, signed sessions and role checks. The browser role is a simulation. No public API key is required.",
  "I recorded this synthetic evaluation (" +
    origin +
    ", " +
    run +
    "). The cohort covered " +
    scope +
    ". On the held-out answerable rows the PDFium / RapidOCR one-pass baseline returned " +
    main +
    ". Exactness requires issuer, site, sample, collection date, analyte and basis, result with qualifier and unit. Unresolved required values count against the total. Rule-based filtering gave " +
    score(b) +
    " and bounded crop rereading gave " +
    score(c) +
    ". " +
    optional +
    ". The case-resampled descriptive interval for one pass was " +
    interval +
    ". These layouts come from one generator. They cannot establish performance in real laboratories.",
  controls,
  "English, mixed and Hindi-labelled forms expose weaknesses in header and row recognition. An OCR score never approves a record. A blank, not tested, not detected, BDL and zero have different meanings. A less-than sign is preserved without inventing a detection limit. No chemical prediction, potability judgment or treatment advice is generated.",
  "My background in Industrial Chemistry, river monitoring and document-grounded extraction informed the focus on sample identity, method and source evidence. The next step is a permission-cleared shadow review with two independent annotators and a receiving-system mapping exercise. There is no measured human time saving, authority integration or endorsement. " +
    human,
  demo
    ? "Application " + demo
    : "The application is available to build from source.",
  "Repository " + repo,
].join("\n\n");
const count = {
  unicode: [...summary].length,
  utf16: summary.length,
  crlf: summary.replaceAll("\n", "\r\n").length,
};
assert(
  Math.max(...Object.values(count)) < 5000 &&
    !/TODO|placeholder|undefined|NaN/.test(summary),
);
const results =
  "<!-- results -->\n**Measured on synthetic documents** · " +
  scope +
  ". " +
  origin +
  " run \x60" +
  run +
  "\x60 at \x60" +
  short +
  "\x60. One pass achieved " +
  main +
  ". Matched comparison · " +
  comparison +
  ". " +
  optional +
  ". See [claims](evidence/claims.json). " +
  human +
  (demo ? "\n\n[Open the verified application](" + demo + ")" : "") +
  (video ? "\n\n[Short demonstration](" + video + ")" : "") +
  "\n<!-- /results -->";
const readme = read("README.md").replace(
  /<!-- results -->[\s\S]*?<!-- \/results -->/,
  results,
);
assert(readme.includes(results));
const hashFile = dir + "manifest.json";
const names = [
  "NeerTrace_Final_Report.pdf",
  "NeerTrace_Final_Deck.pdf",
  "NeerTrace_Evidence_Appendix.pdf",
];
const verify = () => {
  const manifest = load(hashFile);
  assert.equal(manifest.fingerprint, fingerprint);
  assert.equal(read("README.md"), readme);
  assert.equal(read(dir + "final_summary.txt"), summary);
  assert.deepEqual(fs.readdirSync(out).sort(), [...names].sort());
  assert.deepEqual(manifest.count, count);
  let total = 0;
  for (const file of names) {
    const entry = manifest.files[file];
    assert.equal(entry.sha, sha(out + file));
    assert.equal(entry.bytes, fs.statSync(out + file).size);
    total += entry.bytes;
  }
  assert(total < 18000000);
  console.log(
    run,
    count,
    manifest.files,
    "Total",
    total,
    "Demo",
    demo || "pending",
    "Video",
    video || "pending",
  );
};
if (process.argv.includes("--verify")) {
  verify();
  process.exit(0);
}
if (fs.existsSync(hashFile) && load(hashFile).fingerprint === fingerprint) {
  try {
    verify();
    process.exit(0);
  } catch {}
}
fs.writeFileSync("README.md", readme);
fs.writeFileSync(dir + "final_summary.txt", summary);
const paragraph = (s) => "<p>" + s + "</p>";
const note = (s) => "<aside>" + s + "</aside>";
const grid = (...cards) =>
  '<div class="grid">' +
  cards
    .map(([h, s]) => "<article><b>" + h + "</b><p>" + s + "</p></article>")
    .join("") +
  "</div>";
const table = (headers, rows) =>
  "<table><thead><tr>" +
  headers.map((k) => "<th>" + k + "</th>").join("") +
  "</tr></thead><tbody>" +
  rows
    .map((r) => "<tr>" + r.map((k) => "<td>" + k + "</td>").join("") + "</tr>")
    .join("") +
  "</tbody></table>";
const img = (name, cls = "") =>
  '<img class="' +
  cls +
  '" src="data:image/png;base64,' +
  fs.readFileSync("evidence/screens/" + name + ".png").toString("base64") +
  '">';
const badge = (value, label) =>
  '<div class="badge"><strong>' +
  value +
  "</strong><span>" +
  label +
  "</span></div>";
const block = (title, content) => "<h3>" + title + "</h3>" + content;
const link = (url, label) => '<a href="' + url + '">' + label + "</a>";
const contact =
  link(repo, "github.com/GauravSRC/neertrace") +
  (demo ? "<br>" + link(demo, demo) : "<br>Deployment pending") +
  (video ? "<br>" + link(video, "Video demonstration") : "");
function diagram(rows) {
  return (
    '<svg viewBox="0 0 700 ' +
    rows.length * 85 +
    '" xmlns="http://www.w3.org/2000/svg">' +
    rows
      .map((row, i) =>
        row
          .map(
            (s, j) =>
              '<g transform="translate(' +
              j * 239 +
              " " +
              i * 85 +
              ')"><rect width="218" height="68" rx="8" fill="' +
              ["#173e3a", "#dcece6", "#f4dfbc"][j] +
              '"/><text x="109" y="29" text-anchor="middle" fill="' +
              (j ? "#193135" : "#f4f1e7") +
              '" font-size="15">' +
              s
                .split("|")
                .map(
                  (v, l) =>
                    '<tspan x="109" dy="' +
                    (l ? 20 : 0) +
                    '">' +
                    v +
                    "</tspan>",
                )
                .join("") +
              "</text>" +
              (j === 2
                ? ""
                : '<path d="M219 34h16m-5 -5l5 5 -5 5" fill="none" stroke="#327268" stroke-width="2"/>') +
              "</g>",
          )
          .join(""),
      )
      .join("") +
    "</svg>"
  );
}
const pipeline = diagram([
  [
    "Source bytes|hash + page",
    "Native spans or|OCR polygons",
    "Proposals|with references",
  ],
  [
    "Human correction|reason + revision",
    "Identity and date|review",
    "Approved handoff|CSV + JSON",
  ],
]);
const architecture = diagram([
  [
    "Browser|no account",
    "PDF.js + Tesseract|same-origin assets",
    "Memory or|opt-in draft",
  ],
  [
    "Private localhost|session + CSRF",
    "PDFium + optional|RapidOCR",
    "SQLite + reviewer|approver checks",
  ],
  [
    "Kaggle|synthetic only",
    "CPU + optional|Granite / Gemini",
    "ZIP → recompute|public aggregates",
  ],
]);
const states = diagram([
  [
    "Proposed field|or unresolved",
    "Reviewer inspects|source and corrects",
    "Approved revision|edit invalidates",
  ],
  [
    "Reported concern|open",
    "Reviewed follow-up|still open",
    "Reason + evidence|human disposition",
  ],
]);
const story = grid(
  [
    "W-017 · field record",
    "Reed Group requested laboratory follow-up at East well. The form gives the date order explicitly.",
  ],
  [
    "W-071 · different ID",
    "The well and date match. The identifier does not. Reject the same-sample candidate.",
  ],
  [
    "L-208 · later collection",
    "A different issuer reports a new sample at East well. Review the collection date and approve a follow-up link.",
  ],
  [
    "Original concern · open",
    "The follow-up adds evidence. Closing the workflow needs a separate human decision and a reason.",
  ],
);
const limits = grid(
  [
    "Source quality",
    "An unreadable digit, missing unit or ambiguous date needs a person or a retake. Row alignment can fail even when OCR text looks convincing.",
  ],
  [
    "Language",
    "Hindi labels and tilted forms are stressors. Interface translation preserves raw strings. English OCR quality cannot be assumed for Hindi.",
  ],
  [
    "Data custody",
    "The browser keeps uploads in memory unless saved. A local draft is unencrypted and may be evicted. Purge cannot retract prior downloads.",
  ],
  [
    "Decision rights",
    "The public role is fictional. The loopback approver may also review. This does not establish independent sign-off, laboratory validity or safety.",
  ],
);
const bars = Object.entries(m)
  .map(
    ([k, v]) =>
      '<div class="bar"><label>' +
      k +
      '</label><div><i style="width:' +
      pct(v.exact / v.n) +
      '"></i></div><b>' +
      score(v) +
      "</b></div>",
  )
  .join("");
const methods = table(
  ["Method", "Exact", "Proposed", "Right row", "Both"],
  Object.entries(m).map(([k, v]) => [
    k,
    score(v),
    v.proposed,
    v.regions,
    v.supported,
  ]),
);
const lang = table(
  ["Group", "Exact / eligible"],
  ["language", "mode", "family"].flatMap((k) =>
    Object.entries(a[k]).map(([label, v]) => [
      k + " · " + label,
      v.join(" / "),
    ]),
  ),
);
const qual = table(
  ["True qualifier", "Retained", "All", "Confusions"],
  Object.entries(a.confusion).map(([k, v]) => [
    k,
    v[k] || 0,
    Object.values(v).reduce((x, y) => x + y, 0),
    Object.entries(v)
      .filter(([l]) => l !== k)
      .map(([l, z]) => l + " × " + z)
      .join(", ") || "—",
  ]),
);
const perf = table(
  ["Measurement", "Scope", "Observed"],
  [
    [
      "First OCR",
      "Worker initialization included",
      evidence.firstOCRms + " ms",
    ],
    [
      "CPU p50 / p95",
      "Held-out page, one pass estimate",
      a.p50 + " / " + a.p95 + " ms",
    ],
    [
      "CPU p50 / p95",
      "Including attempted rereads",
      c.p50 + " / " + c.p95 + " ms",
    ],
    [
      "Resident memory",
      "Largest post-page process sample",
      a.maxSampledMiB + " MiB",
    ],
    ["Calls", "Held-out OCR pages / rereads", a.ocrCalls + " / " + c.rereads],
    [
      "Browser PDF",
      "Fresh single-page native upload",
      web.timing.native + " ms",
    ],
    [
      "Browser PNG",
      "First online / prepared offline",
      web.timing.coldOCR + " / " + web.timing.offlineOCR + " ms",
    ],
    ["Mixed PDF", "Prepared, single upload", web.timing.mixed + " ms"],
  ],
);
const status = table(
  ["Stage 3 proposal", "Current evidence"],
  [
    [
      "Field-to-lab reconciliation",
      "Browser journey exercised with fictional records and an ID swap.",
    ],
    [
      "Grounded extraction",
      "Live PDF and PNG uploads tested. Source polygons and revisions exported.",
    ],
    ["Offline access", "Prepared OCR tested with Chromium disconnected."],
    [
      "Diverse reports",
      "Grouped synthetic challenge only. No independent issuing laboratory.",
    ],
    [
      "NGO workflow study",
      "Consent, study tasks and annotation sheets prepared. No participants.",
    ],
    [
      "Receiving authority",
      "Proposed mapping and rejection log. No official endpoint or acceptance.",
    ],
  ],
);
const protocol =
  paragraph(
    scope +
      ". Hold out complete template families. The standard comparison takes four preset bundles per family. Development, calibration and test families are disjoint. All related sources remain together. Documents carry fictional names and a visible synthetic footer.",
  ) +
  paragraph(
    "The generator varies field order, header placement, modes, result notation and language. An opaque file ID is separate from the label manifest. Scans contain only raster images. The evaluator excludes blank and explicitly hidden or severe stress results from the answerable denominator and counts qualifier states separately.",
  );
const exact = paragraph(
  "Count an exact tuple only when issuer, site, sample ID, collection date, analyte with basis, decimal or qualifier and unit agree. Unresolved required fields stay in the denominator. A correct value at a wrong location fails the joint score.",
);
const uncertainty = note(
  "One pass · " +
    main +
    ". Descriptive 95% case bootstrap range " +
    interval +
    " across " +
    a.cases +
    " held-out cases. The families share one generator. This interval does not quantify variation across real laboratories.",
);
const assessment = paragraph(
  (m.native ? "Native uses text alone. " : "") + (m.browser ? "Browser uses English Tesseract. " : "") + "Rules withhold flagged fields. Reread tried "+c.rereads+" crops, up to two per source. "+(a.exact===c.exact?"It did not increase exact matches. ":"")+"The default remains one pass with review. " +
    optional +
    ".",
);
const scenario = paragraph(
  "A campus or NGO coordinator has two records from the same well. The identifiers differ by two transposed digits. Entering a correct value against the wrong sample would leave a misleading history.",
);
const study = paragraph(
  "Ask a coordinator to walk through one field-to-lab case. Agree on purpose, permission, storage and retention before any historical review. Use two qualified independent annotators and adjudicate disagreements. Freeze a held-out issuer before comparing manual and assisted review.",
);
const sources = paragraph(
  link("https://ejalshakti.gov.in/WQMIS/Main/report", "JJM WQMIS reporting") +
    " · " +
    link(
      "https://portal.mwater.co/resource_center/workflows.html",
      "mWater workflows",
    ) +
    " · " +
    link(
      "https://mozilla.github.io/pdf.js/api/draft/api.js.html",
      "PDF.js API",
    ) +
    " · " +
    link("https://github.com/naptha/tesseract.js", "Tesseract.js") +
    " · " +
    link("https://pypdfium2.readthedocs.io/", "pypdfium2") +
    " · " +
    link("https://github.com/RapidAI/RapidOCR", "RapidOCR"),
);
const report = [
  [
    "01 / Problem",
    "Keep the sample with its evidence.",
    scenario +
      story +
      block("What I built", pipeline) +
      note(
        "Gaurav Singh · IIT (BHU) Varanasi · solo entrant · outlier<br>NeuraViz AI Challenge 2026–27 · Stage 4 · synthetic evaluation",
      ),
  ],
  [
    "02 / Source review",
    "The sign belongs to the result.",
    paragraph(
      "Select Result 2. The highlight points to the original span on the fictional field form. The proposal retains &lt;0.05 mg/L. It describes a reported bound. No detection limit is inferred.",
    ) +
      img("qualifier") +
      note(
        "Screen capture · automated browser walkthrough. The amber date remains subject to review.",
      ),
  ],
  [
    "03 / Progress",
    "From proposal to working review.",
    status +
      block(
        "A practical distinction",
        paragraph(
          "WQMIS already covers water testing and remedial reporting. mWater supports workflow approvals. NeerTrace focuses on reconciling incoming heterogeneous records before a reviewed handoff.",
        ),
      ) +
      block(
        "Evidence boundary",
        paragraph(
          human +
            " The proposed 240-document pilot and 30% reduction in review time remain prospective. No partner, government endorsement or score for the new system is claimed.",
        ),
      ) +
      sources,
  ],
  [
    "04 / Architecture",
    "Three execution boundaries.",
    architecture +
      block(
        "Local by default",
        paragraph(
          "PDF.js renders the supplied page. Native text spans retain their geometry. Raster and mixed pages use structured worker OCR. An explicit cache download enables offline operation. No cloud secret belongs in the browser.",
        ),
      ) +
      block(
        "Durable private review",
        paragraph(
          "The same interface runs behind FastAPI on loopback. Ownership, role, origin, CSRF and expected revision are checked at the server. Originals and actions remain together until deletion or retention expiry.",
        ),
      ) +
      block(
        "Recorded experiments",
        paragraph(
          "A separate notebook evaluates synthetic data. A failed live request cannot be replaced by an example. Only sanitized metrics and known synthetic references enter public evidence.",
        ),
      ),
  ],
  [
    "05 / Decisions",
    "A later test is another observation.",
    states +
      story +
      block(
        "Semantics before matching",
        paragraph(
          "Nitrate and nitrate as N remain separate. MPN and CFU retain the reported method and volume. Blank, BDL, not tested, not detected and zero are distinct. Collection and reporting dates have independent fields.",
        ),
      ) +
      note(
        "No automatic closure. No claim about potability, disease or treatment.",
      ),
  ],
  [
    "06 / Synthetic benchmark",
    "What survived the whole tuple?",
    protocol + exact + bars + uncertainty + assessment,
  ],
  [
    "07 / Error analysis",
    "Where context gets lost.",
    lang +
      paragraph(
        "One pass recovered "+a.perField.Result.join(" / ")+" results but only "+score(a)+" whole tuples. Missing identity or a wrong row can invalidate a reading. Small slices do not establish parity.",
      ) +
      block("Qualifier retention", qual),
  ],
  [
    "08 / Runtime",
    "Cost of a review proposal.",
    perf +
      paragraph(
        "CPU experiment · " +
          origin +
          " · PDFium and PP-OCRv4 via RapidOCR. Page latency includes parsing and rendering. Subtracting logged crop-read time estimates the one-pass path. Memory samples are not a continuous peak measurement.",
      ) +
      paragraph(
        "Separate Chromium " +
          web.browser +
          " journey on Windows, Intel Core i5-1335U. Wall times include the interface and first-use costs on a shared machine. No controlled speedup is inferred. The journey observed " +
          web.requests +
          " requests and no off-origin requests.",
      ) +
      note(
        "These are machine timings. The manual versus assisted study has no participant outcomes.",
      ),
  ],
  [
    "09 / Responsible use",
    "What still needs a person.",
    limits +
      block("Pilot protocol", study) +
      block(
        "Proposed handoff",
        paragraph(
          "Map each JSON field to the receiving schema, dry-run a synthetic batch, log rejects, reconcile duplicate revisions and obtain explicit acceptance. CSV is a convenience projection. JSON retains tokens, original values and decision history.",
        ),
      ) +
      note(human),
  ],
  [
    "10 / Next evidence",
    "Start with one real workflow.",
    study +
      block(
        "Why this problem",
        paragraph(
          "My Industrial Chemistry training at IIT (BHU), river-monitoring work and document extraction experience shaped the emphasis on sample identity, analytical basis and reproducibility. River imagery cannot identify chemical water quality.",
        ),
      ) +
      block(
        "Reproduce the result",
        paragraph(contact) +
          paragraph(
            "Run " +
              run +
              " · source " +
              source +
              ". See the repository for the protocol, model lock, pilot worksheets and evaluation code.",
          ),
      ) +
      block("Primary references", sources) +
      note(
        "A credible next result needs permission-cleared real reports, adjudicated evidence and measured reviewer effort.",
      ),
  ],
];
const deck = [
  [
    "Field to laboratory",
    "NeerTrace",
    paragraph(
      "Review water-test records without losing the sample, the source or the original concern.",
    ) +
      pipeline +
      paragraph(
        "Gaurav Singh · IIT (BHU) Varanasi · outlier · individual entry",
      ),
  ],
  ["01 / The failure", "W-017 is easy to mistake for W-071.", scenario + story],
  [
    "02 / Working prototype",
    "Read the value in its original context.",
    '<div class="duo">' +
      img("qualifier") +
      "<div>" +
      paragraph("Select a field to see the original span.") +
      paragraph(
        "Keep &lt;0.05 as a bound. Resolve the date from the source note. Record a reason.",
      ) +
      note("Actual browser capture · synthetic form") +
      "</div></div>",
  ],
  [
    "03 / Architecture",
    "Review locally. Measure separately.",
    architecture +
      paragraph(
        "The browser processes new sources without a key. The private prototype adds server checks. Recorded results carry their own run identity.",
      ),
  ],
  [
    "04 / Safeguard",
    "A follow-up cannot close a concern.",
    '<div class="duo">' +
      img("linked") +
      "<div>" +
      paragraph("Reject W-071. Verify L-208 as a later collection.") +
      paragraph(
        "The original flag remains visible. Disposition requires separate reviewed evidence.",
      ) +
      "</div></div>",
  ],
  [
    "05 / Measured synthetic",
    "Exactness includes sample context.",
    paragraph(scope) + bars + uncertainty + paragraph(optional),
  ],
  [
    "06 / Human control",
    "A pilot still needs permission.",
    limits + note(human),
  ],
  [
    "07 / Next step",
    "Walk through one case with a reviewer.",
    study +
      block("Open the prototype", paragraph(contact)) +
      note(
        "Gaurav Singh · outlier · no authority integration or human time-saving result claimed.",
      ),
  ],
];
const appendix = [
  [
    "A / Reproduction",
    "Run and data identity.",
    protocol +
      block(
        "Versioned evidence",
        table(
          ["Item", "Value"],
          [
            ["Run", run],
            ["Commit", source],
            ["Label / split SHA-256", evidence.plan],
            [
              "Packages",
              Object.entries(evidence.packages)
                .map(([k, v]) => k + " " + v)
                .join(" · "),
            ],
            ["Stage counts", JSON.stringify(evidence.stages)],
          ],
        ),
      ) +
      block(
        "From a clean checkout",
        "<pre>npm run setup -- --ocr\nnpm run demo:seed\nnpm run check\nnode scripts/py.mjs -m neertrace.bench standard\nnpm run submission:build</pre>",
      ) +
      note(
        "The claims file and public run manifest include weight hashes. The measured record remains pinned to its source commit.",
      ),
  ],
  [
    "B / Metrics",
    "Coverage and localization.",
    exact +
      methods +
      paragraph(
        "Proposed means all identity fields plus nonempty analyte, interpretable result and unit. Conditional errors count proposals minus exact matches. All-abstain and fixed zero with missing context are sanity controls.",
      ) +
      paragraph(
        "The mean vertical center of supporting result tokens must lie inside the generated result row band on the same single page. This is row association only. The joint column requires the exact tuple too. A skewed image uses the original band with a small vertical margin implicit in the row height.",
      ) +
      uncertainty +
      assessment,
  ],
  [
    "C / Errors",
    "Which qualifier was retained?",
    qual +
      block(
        "Recorded synthetic failures",
        table(
          ["Method", "Document", "Expected result", "Observation"],
          examples.map((x) => [
            x.engine,
            x.id,
            x.expected.replaceAll("<", "&lt;"),
            x.predicted,
          ]),
        ),
      ) +
      paragraph(
        "Mismatch may involve a different field in the tuple. Missing and blank are displayed separately. No probability calibration is claimed. Only a small number of families are independent.",
      ),
  ],
  [
    "D / Relationships",
    "Test proposals apart from decisions.",
    table(
      ["Measure", "Numerator / denominator"],
      [
        ["Wrong same-sample proposals", fraction(a.wrongSame, a.pairs)],
        ["Useful follow-up recall", fraction(a.correctLinks, a.positive)],
        [
          "Useful precision",
          a.links ? fraction(a.correctLinks, a.links) : "No positive proposals",
        ],
        ["Unresolved pairs", fraction(a.unresolvedLinks, a.pairs)],
        ["Original concern extracted", fraction(a.concernKept, a.pairs)],
      ],
    ) +
      paragraph(
        "The Python one-pass concern measure checks the original record. Separate state tests cover failed follow-up, edits, user role and export. They cannot establish medical correctness.",
      ) +
      (m.browser ? note("The browser proposed "+m.browser.wrongSame+" incorrect same-sample match in "+m.browser.pairs+" pairs and left "+m.browser.unresolvedLinks+" unresolved. Its higher extraction count does not remove the need for identity checks.") : "") + states +
      block(
        "Access tests",
        paragraph(
          "Exercise the API directly with separate owners, missing origin and CSRF, stale writes and reused idempotency keys. Browser checks cover uploads, disconnected reload and keyboard-accessible controls.",
        ),
      ),
  ],
  [
    "E / Field validation",
    "An offline receiving contract.",
    study +
      table(
        ["Step", "Evidence to keep"],
        [
          [
            "Permission",
            "Scope, authorized users, consent, expiry, deletion and publication limits.",
          ],
          [
            "Annotation",
            "Independent rows, source regions, qualifiers, basis, identity conflicts and adjudication.",
          ],
          [
            "Study",
            "Anonymous pair, active time, interruptions, final correctness and operational delay.",
          ],
          [
            "Handoff",
            "Mapping version, duplicate key, receiving rejection log and signed acceptance.",
          ],
        ],
      ) +
      block(
        "Licensing and source notes",
        paragraph(
          "Synthetic records are original. Fontsource fonts use SIL OFL. PDF.js and Tesseract use Apache 2.0. Consult the packaged PDFium notices for embedded components. Model and dependency provenance is listed in the repository.",
        ) + sources,
      ) +
      note(human),
  ],
];
const font = (name, pkg, w = 400) =>
  "@font-face{font-family:" +
  name +
  ";font-weight:" +
  w +
  ";src:url(data:font/woff2;base64," +
  fs
    .readFileSync(
      "node_modules/@fontsource/" +
        pkg +
        "/files/" +
        pkg +
        "-latin-" +
        w +
        "-normal.woff2",
    )
    .toString("base64") +
  ")}";
const bws = await chromium.launch();
const files = {};
try {
  for (const [index, parts] of [report, deck, appendix].entries()) {
    const title = ["Final report", "Presentation", "Evidence appendix"][index],
      land = index === 1;
    const width = land ? 1280 : 794,
      height = land ? 720 : 1123;
    const page = await bws.newPage({ viewport: { width, height } });
    const css =
      font("Plex", "ibm-plex-sans") +
      font("Plex", "ibm-plex-sans", 600) +
      font("Serif", "source-serif-4", 500) +
      "@page{size:" +
      width +
      "px " +
      height +
      "px;margin:0}*{box-sizing:border-box}body{margin:0;font:17px/1.46 Plex;color:#183135;background:#f9f8f2}section{width:" +
      width +
      "px;height:" +
      height +
      "px;position:relative;padding:0 56px;break-after:page}section:last-child{break-after:auto}header,footer{display:flex;justify-content:space-between;align-items:center}header{padding:28px 0 17px;border-bottom:2px solid #318475;font-weight:600}small,footer{font-size:13px;letter-spacing:.4px}footer{position:absolute;bottom:24px;left:56px;right:56px;border-top:1px solid #c9d4cc;padding-top:12px}h1{font:500 46px/1.07 Serif;margin:15px 0 24px;letter-spacing:-1.4px}h3{font-size:21px;margin:24px 0 8px}p{margin:10px 0 19px}a{color:#167064;text-decoration:underline}main{display:flow-root}label{font-weight:600}aside,pre{background:#183c39;color:#faf6ea;padding:19px 23px;border-radius:9px;margin:20px 0;font-size:16px}pre{line-height:1.65}svg{display:block;width:100%;margin:24px auto}img{display:block;margin:auto;max-height:590px;max-width:100%;border-radius:9px}.grid{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin:24px 0}article{background:#e3ede7;padding:19px;border-top:3px solid #489987}article p{font-size:16px;margin:6px 0 0}table{width:100%;border-collapse:collapse;margin:16px 0;font-size:15px}td,th{border-bottom:1px solid #c9d4cc;text-align:left;padding:7px;overflow-wrap:anywhere}th{background:#dae8df}td:first-child{font-weight:600;min-width:94px}.bar{display:grid;grid-template-columns:110px 1fr 95px;align-items:center;gap:14px;margin:14px 0}.bar div,.bar i{display:block;height:16px;background:#d3e2db;border-radius:3px}.bar i{background:#157968}section:first-child{background:#102629;color:#f5f3e9}section:first-child article{color:#183135}section:first-child table{background:#eef3e9;color:#183135}.deck{font-size:23px;line-height:1.4}.deck h1{font-size:48px}.deck:first-child h1{font-size:75px}.deck svg{max-width:820px;max-height:305px}.deck article p,.deck aside{font-size:20px}.deck img{max-height:453px}.duo{display:grid;grid-template-columns:1.5fr 1fr;gap:38px;align-items:center}.deck .bar{grid-template-columns:160px 1fr 120px;margin:9px 0}.deck header{font-size:18px}.deck p{margin:8px 0 16px}.deck aside{margin:12px 0}.deck .grid{margin:12px 0}.deck article{padding:15px 19px}.deck h3{font-size:25px}";
    await page.setContent(
      "<style>" +
        css +
        "</style>" +
        parts
          .map(
            ([label, titleText, body], i) =>
              '<section class="' +
              (land ? "deck" : "") +
              '"><header><span>NeerTrace &nbsp; / &nbsp; ' +
              title +
              "</span><small>" +
              label +
              "</small></header><main><h1>" +
              titleText +
              "</h1>" +
              body +
              "</main><footer><span>outlier &nbsp; · &nbsp; Gaurav Singh &nbsp; / &nbsp; " +
              run +
              "</span><span>" +
              String(i + 1).padStart(2, "0") +
              " &nbsp; / &nbsp; " +
              parts.length +
              "</span></footer></section>",
          )
          .join(""),
    );
    await page.evaluate(() => document.fonts.ready);
    const overflow = await page.evaluate(() =>
      Array.from(document.querySelectorAll("section"), (s, i) => [
        i + 1,
        Math.round(
          s.querySelector("main").getBoundingClientRect().bottom -
            s.querySelector("footer").getBoundingClientRect().top,
        ),
        s.scrollWidth - s.clientWidth,
      ]).filter(([, y, x]) => y > -6 || x > 1),
    );
    if (overflow.length)
      throw Error(title + " overflow " + JSON.stringify(overflow));
    const path = out + names[index];
    await page.pdf({
      path,
      printBackground: true,
      preferCSSPageSize: true,
      tagged: true,
    });
    files[names[index]] = {
      pages: parts.length,
      bytes: fs.statSync(path).size,
      sha: sha(path),
    };
    await page.close();
  }
} finally {
  await bws.close();
}
fs.writeFileSync(
  hashFile,
  JSON.stringify(
    { fingerprint, run, source, count, files, demo, video },
    null,
    2,
  ) + "\n",
);
execFileSync("node", ["scripts/py.mjs", "scripts/inspect_submission.py"], {
  stdio: "inherit",
});
verify();
