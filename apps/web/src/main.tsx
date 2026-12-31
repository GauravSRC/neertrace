import { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { entries, set, clear, del, get } from "idb-keyval";
import {
  ArrowRight,
  ArrowLeft,
  FolderOpen,
  FileText,
  FileUp,
  ScanLine,
  Check,
  ShieldCheck,
  ChevronRight,
  Settings2,
  Languages,
  Download,
  ZoomIn,
  ZoomOut,
  Sun,
  BookOpen,
  FlaskConical,
  Link2,
  AlertTriangle,
  Trash2,
  Database,
  ClipboardCheck,
} from "lucide-react";
import {
  type Doc,
  type Docs,
  type Change,
  act,
  approved,
  complete,
  ready,
  relation,
  values,
  result,
  manifest,
  csv,
  valid,
} from "../../../packages/domain";
import { read, type Item } from "./read";
import { Study, Evidence } from "./panels";
import logo from "./mark.svg";
import "@fontsource/ibm-plex-sans/latin-400.css";
import "@fontsource/ibm-plex-sans/latin-600.css";
import "@fontsource/ibm-plex-mono/latin-400.css";
import "@fontsource/source-serif-4/latin-500.css";
import "@fontsource/noto-sans-devanagari/devanagari-400.css";
import "./style.css";
const local = location.origin === "http://127.0.0.1:8130";
type Session = { user: string; csrf: string; role: string };
let session: Session | undefined;
async function api(op: string, data: object = {}) {
  const r = await fetch("/api/" + op, {
    method: "POST",
    headers: {
      "Content-Type":
        data instanceof File ? "application/octet-stream" : "application/json",
      "X-CSRF": session?.csrf || "",
      "Idempotency-Key": crypto.randomUUID(),
    },
    body: data instanceof File ? data : JSON.stringify(data),
  });
  if (!r.ok)
    throw Error(
      r.status === 409
        ? "Duplicate or stale revision. Sign in again to refresh."
        : r.status === 401
          ? "Sign in with a local account."
          : "Request denied. Check role, file and current revisions.",
    );
  return r.json();
}
export function download(name: string, content: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([content], { type: "text/plain;charset=utf-8" }),
  );
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const demos = ["screen", "other", "later"];
const names: Record<string, string> = {
  screen: "screen.pdf",
  other: "other.pdf",
  later: "later.pdf",
  states: "states.pdf",
  retake: "retake.jpg",
};
async function assets(cmd: string) {
  if (local || !navigator.serviceWorker)
    throw Error("Requires the public build on HTTPS or localhost");
  const reg = await navigator.serviceWorker.ready,
    channel = new MessageChannel();
  return new Promise<Pack[]>((resolve, reject) => {
    channel.port1.onmessage = (e) =>
      typeof e.data === "string" ? reject(Error(e.data)) : resolve(e.data);
    reg.active!.postMessage(cmd, [channel.port2]);
  });
}
type Pack = { group: string; bytes: number; ready: boolean };
if (!local && navigator.serviceWorker && import.meta.env.PROD)
  navigator.serviceWorker.register("/sw.js").catch(() => {});
const labels: Record<string, string> = {
  Issuer: "संस्था",
  Sample: "नमूना",
  Site: "स्थान",
  Collected: "संग्रह तिथि",
  Reported: "रिपोर्ट तिथि",
  Kind: "प्रकार",
  Analyte: "घटक",
  Result: "परिणाम",
  Unit: "इकाई",
  Concern: "दर्ज चिंता",
};
function App() {
  const [route, setRoute] = useState(location.pathname),
    [hi, language] = useState(localStorage.lang === "hi"),
    [light, theme] = useState(false);
  const [items, put] = useState<Record<string, Item>>({}),
    [saved, remember] = useState<string[]>([]),
    [selection, select] = useState("screen");
  const [busy, phase] = useState(""),
    [error, fail] = useState(""),
    [toast, say] = useState(""),
    [logged, login] = useState(false);
  const [packs, report] = useState<Pack[]>([]),
    [lang, ocr] = useState("eng"),
    [drag, lift] = useState(false);
  const job = useRef<AbortController | null>(null),
    input = useRef<HTMLInputElement>(null);
  const t = (en: string, h: string) => (hi ? h : en);
  const [, tab, rid] = route.split("/"),
    id = rid || selection;
  const docs: Docs = Object.fromEntries(
    Object.entries(items).map(([k, v]) => [k, v.doc]),
  );
  const d = Object.hasOwn(docs, id) ? docs[id] : undefined,
    list = Object.values(docs),
    focus = useRef<HTMLElement>(null);
  const go = (url: string) => {
    history.pushState({}, "", url);
    setRoute(url);
    fail("");
    window.scrollTo(0, 0);
    if (url.split("/")[2]) select(url.split("/")[2]);
  };
  const run = async (fn: () => Promise<void>) => {
    fail("");
    try {
      await fn();
    } catch (e) {
      fail(
        (e as Error).message ||
          "Unable to read. Check encryption or file quality.",
      );
      window.scrollTo(0, 0);
    } finally {
      phase("");
    }
  };
  function update(i: Item) {
    if (!valid(i.doc)) throw Error("Record schema mismatch");
    put((prev) => ({ ...prev, [i.doc.id]: i }));
  }
  async function load(files: (File | string)[], url = "") {
    const ctrl = new AbortController();
    job.current = ctrl;
    const timer = setTimeout(() => ctrl.abort(), 100000);
    try {
      for (const entry of files) {
        const demo = typeof entry === "string";
        if (demo && items[entry]) continue;
        phase(t("Opening source", "स्रोत खोल रहे हैं"));
        const file = demo
          ? new File(
              [
                await (
                  await fetch("/demo/" + names[entry], { signal: ctrl.signal })
                ).blob(),
              ],
              names[entry],
            )
          : entry;
        let item: Item;
        if (local) {
          const doc = await api("upload", file);
          item = {
            doc,
            images: await api("view", { id: doc.id }),
            source: file,
          };
        } else
          item = await Promise.race([
            read(file, phase, ctrl.signal, lang, demo ? entry : undefined),
            new Promise<never>((_, reject) =>
              ctrl.signal.addEventListener("abort", () =>
                reject(Error("Cancelled or timed out.")),
              ),
            ),
          ]);
        if (ctrl.signal.aborted) return;
        const dup = list.find((r) => r.hash === item.doc.hash);
        if (dup && !demo) {
          go("/review/" + dup.id);
          say("Already open");
          return;
        }
        update(item);
        if (!demo) url = "/review/" + item.doc.id;
      }
      if (url) go(url);
    } finally {
      clearTimeout(timer);
      job.current = null;
    }
  }
  useEffect(() => {
    window.onpopstate = () => setRoute(location.pathname);
    if (!local)
      void run(async () => {
        const savedItems = await entries<string, Item>();
        for (const [, i] of savedItems) if (valid(i.doc)) update(i);
        remember(savedItems.map(([k]) => k));
        if (names[rid]) await load(demos.includes(rid) ? demos : [rid]);
      });
  }, []);
  useEffect(() => {
    document.documentElement.lang = hi ? "hi" : "en";
    localStorage.lang = hi ? "hi" : "en";
  }, [hi]);
  useEffect(() => {
    focus.current?.focus();
    if (tab === "settings" && !local && import.meta.env.PROD)
      void run(async () => report(await assets("status")));
  }, [route]);
  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => say(""), 3000);
      return () => clearTimeout(timer);
    }
  }, [toast]);
  async function change(doc: Doc, c: Change) {
    const next = local
      ? await api("review", {
          id: doc.id,
          rev: doc.rev,
          change: c,
          targetRev: docs[c.target || ""]?.rev,
        })
      : act(doc, c, docs);
    const i = { ...items[doc.id], doc: next };
    if (saved.includes(doc.id)) {
      const prev = await get<Item>(doc.id);
      if (prev?.doc.rev !== doc.rev)
        throw Error("Draft changed in another tab. Reload.");
      await set(doc.id, i);
    }
    update(i);
    say(t("Decision recorded", "निर्णय दर्ज हुआ"));
  }
  function purge(key?: string) {
    if (
      !confirm(
        "Delete " +
          (key ? "this document" : "all documents") +
          " and its history? Downloaded copies remain.",
      )
    )
      return;
    void run(async () => {
      job.current?.abort();
      if (local) {
        for (const doc of list.filter((v) => !key || v.id === key))
          await api("purge", { id: doc.id, rev: doc.rev });
      } else if (key) await del(key);
      else await clear();
      put(
        key
          ? Object.fromEntries(Object.entries(items).filter(([k]) => k !== key))
          : {},
      );
      remember(saved.filter((k) => key && key !== k));
      say("Removed");
    });
  }
  async function output(format: string) {
    if (!d) throw Error("Choose a source");
    const m = local
      ? await api("export", { id: d.id, rev: d.rev })
      : manifest(d, docs);
    download(
      "neertrace-r" + d.rev + "." + format,
      format === "csv"
        ? csv(
            m.records.flatMap(
              (r: { observations: object[] }) => r.observations,
            ),
          )
        : JSON.stringify(m, null, 2),
    );
    say("Reviewed export created");
  }
  const guide = () => run(() => load(demos, "/review/screen"));
  const nav = [
    ["/", t("Workspace", "कार्यस्थल"), FolderOpen],
    ["/exports", t("Exports", "निर्यात"), Download],
    ["/evidence", t("Evidence", "साक्ष्य"), BookOpen],
    ["/study", t("Study", "अध्ययन"), FlaskConical],
  ] as const;
  const docList = (
    <section className="panel">
      {list.map((r) => (
        <div className="line" key={r.id}>
          <button className="plain grow" onClick={() => go("/review/" + r.id)}>
            <FileText />
            {values(r).Sample || r.name}{" "}
            <small>
              {r.name} · r{r.rev} {saved.includes(r.id) ? "· saved" : ""}
            </small>
          </button>
          <span className={approved(r) ? "ok" : "warn"}>
            {approved(r) ? "Reviewed" : "In review"}
          </span>
          <button aria-label={"Delete " + r.name} onClick={() => purge(r.id)}>
            <Trash2 />
          </button>
        </div>
      ))}
    </section>
  );
  return (
    <div className={light ? "light app" : "app"}>
      <header>
        <div className="bar">
          <button className="plain brand" onClick={() => go("/")}>
            <img width="34" src={logo} alt="" />
            NeerTrace
          </button>
          <nav>
            {nav.map(([path, label, Icon]) => (
              <button
                key={path}
                aria-current={
                  path === route ||
                  (path === "/" && ["review", "cases", "demo"].includes(tab))
                    ? "page"
                    : undefined
                }
                onClick={() => go(path)}
              >
                <Icon />
                {label}
              </button>
            ))}
          </nav>
          <div className="tools">
            <button className="plain" onClick={() => language(!hi)}>
              <Languages />
              {hi ? "EN" : "हिन्दी"}
            </button>
            <button
              aria-label="Settings"
              className="plain"
              onClick={() => go("/settings")}
            >
              <Settings2 />
            </button>
          </div>
        </div>
      </header>
      <main tabIndex={-1} ref={focus}>
        {error && (
          <p role="alert" className="bad panel">
            {error}
          </p>
        )}
        {local && (
          <div className="line">
            <Database />
            Private SQLite · 127.0.0.1 {session?.role}{" "}
            {logged && (
              <button
                onClick={() =>
                  run(async () => {
                    await api("logout");
                    location.replace("/");
                  })
                }
              >
                Sign out
              </button>
            )}
          </div>
        )}
        {local && !logged ? (
          <form
            className="panel narrow"
            onSubmit={(e) => {
              e.preventDefault();
              const data = Object.fromEntries(new FormData(e.currentTarget));
              void run(async () => {
                session = await api("login", data);
                for (const doc of await api("list"))
                  update({
                    doc,
                    images: await api("view", { id: doc.id }),
                    source: new Blob(),
                  });
                login(true);
              });
            }}
          >
            <h1>Local review</h1>
            <label>
              Username
              <input name="name" required />
            </label>
            <label>
              Password
              <input name="password" type="password" required />
            </label>
            <button className="primary">Sign in</button>
          </form>
        ) : !tab || tab === "demo" ? (
          <>
            <div className="spread intro">
              <div>
                <div className="eyebrow">
                  {t("Review workspace", "समीक्षा कार्यस्थल")}
                </div>
                <h1>{t("Water test records", "जल परीक्षण रिकॉर्ड")}</h1>
              </div>
              <span className="tag">
                <ShieldCheck />
                {local
                  ? "Private service"
                  : t("Local to this browser", "इसी ब्राउज़र में")}
              </span>
            </div>
            <div className="home">
              {!local && (
                <section className="hero">
                  <svg
                    className="contours"
                    viewBox="0 0 620 360"
                    preserveAspectRatio="xMidYMid slice"
                    aria-hidden="true"
                  >
                    {Array.from({ length: 32 }, (_, i) => (
                      <path
                        key={i}
                        d={
                          "M -10 " +
                          (240 + i * 8) +
                          " Q 210 " +
                          (350 + i * 6) +
                          " 330 " +
                          (186 + i * 6) +
                          " T 660 " +
                          (-110 + i * 10)
                        }
                      />
                    ))}
                  </svg>
                  <div className="heroText">
                    <div className="eyebrow">
                      <span className="dot" />
                      {t("Guided case", "निर्देशित उदाहरण")} &nbsp; / &nbsp;{" "}
                      {t("Synthetic", "काल्पनिक")}
                    </div>
                    <h2>{t("Which sample came back?", "कौन सा नमूना लौटा?")}</h2>
                    <p>
                      {t(
                        "Match a field record to the right lab report. Keep the original concern in view.",
                        "फ़ील्ड रिकॉर्ड को सही लैब रिपोर्ट से जोड़ें। मूल चिंता पर नज़र रखें।",
                      )}
                    </p>
                    <button className="primary" onClick={guide}>
                      {t("Start guided review", "समीक्षा शुरू करें")}
                      <ArrowRight />
                    </button>
                  </div>
                  <div className="papers" aria-hidden="true">
                    <article>
                      <b>Vale Laboratory</b>
                      <hr />
                      W-071
                    </article>
                    <article>
                      <small>FIELD RECORD</small>
                      <b>Reed Field Register</b>
                      <hr />
                      <strong>W-017</strong>
                      <p>East well &nbsp; · &nbsp; 03 Apr 2026</p>
                      <hr />
                      Nitrate &nbsp; &nbsp; 12.00 mg/L
                      <hr />
                      Fluoride &nbsp; &lt;0.05 mg/L
                      <hr />
                      <em>Follow-up requested</em>
                    </article>
                  </div>
                </section>
              )}
              <section
                className={"upload panel " + (drag ? "drag" : "")}
                onDragOver={(e) => {
                  e.preventDefault();
                  lift(true);
                }}
                onDragLeave={() => lift(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  lift(false);
                  const f = e.dataTransfer.files[0];
                  if (f) void run(() => load([f]));
                }}
              >
                <div className="round">
                  <FileUp />
                </div>
                <h3>{t("Add a document", "दस्तावेज़ जोड़ें")}</h3>
                <p>
                  {t(
                    "Drop a PDF, PNG or JPEG here",
                    "PDF, PNG या JPEG यहाँ छोड़ें",
                  )}
                </p>
                <input
                  ref={input}
                  hidden
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (f) void run(() => load([f]));
                  }}
                />
                <button onClick={() => input.current?.click()}>
                  {t("Choose file", "फ़ाइल चुनें")}
                </button>
                <small>10 MB · {t("Up to 5 pages", "अधिकतम 5 पृष्ठ")}</small>
              </section>
            </div>
            {list.length > 0 && (
              <>
                <h3>{t("Open records", "खुले रिकॉर्ड")}</h3>
                {docList}
              </>
            )}
            {!local && (
              <>
                <h3>{t("Practice with a source", "उदाहरण चुनें")}</h3>
                <div className="tiles">
                  {(
                    [
                      [
                        "screen",
                        t("Field screening", "फ़ील्ड जाँच"),
                        "W-017 · PDF",
                        ClipboardCheck,
                      ],
                      [
                        "states",
                        t("Bilingual report", "द्विभाषी रिपोर्ट"),
                        "03/04/2026 · PDF",
                        Languages,
                      ],
                      [
                        "retake",
                        t("Unclear capture", "धुंधली तस्वीर"),
                        "Retake · JPEG",
                        ScanLine,
                      ],
                    ] as const
                  ).map(([k, title, sub, Icon]) => (
                    <button
                      key={k}
                      onClick={() =>
                        run(() =>
                          load(k === "screen" ? demos : [k], "/review/" + k),
                        )
                      }
                    >
                      <Icon />
                      <span>
                        {title}
                        <small>{sub}</small>
                      </span>
                      <ChevronRight />
                    </button>
                  ))}
                </div>
              </>
            )}
            <p className="muted">
              {local
                ? "Uploaded records are stored in the private service."
                : t(
                    "Uploads stay in memory until you save a draft. Examples are fictional.",
                    "ड्राफ़्ट सहेजने तक फ़ाइलें केवल मेमोरी में रहती हैं। उदाहरण काल्पनिक हैं।",
                  )}
            </p>
          </>
        ) : tab === "settings" ? (
          <section className="narrow">
            <h1>{t("Settings", "सेटिंग")}</h1>
            <div className="panel">
              <div className="line">
                <button onClick={() => language(!hi)}>
                  <Languages />
                  English / हिन्दी
                </button>
                <button onClick={() => theme(!light)}>
                  <Sun />
                  Theme
                </button>
              </div>
              {!local && (
                <>
                  <h3>Offline preparation</h3>
                  <p>
                    Download before disconnecting. A first visit needs a
                    connection. A browser may evict saved data.
                  </p>
                  {packs.map((p) => (
                    <div className="line" key={p.group}>
                      {p.group} · {(p.bytes / 1e6).toFixed(1)} MB{" "}
                      <span className={p.ready ? "ok" : "warn"}>
                        {p.ready ? "Ready" : "Not prepared"}
                      </span>
                    </div>
                  ))}
                  <div className="line">
                    {["eng", "hin", "remove"].map((cmd, i) => (
                      <button
                        key={cmd}
                        onClick={() =>
                          run(async () => {
                            phase("Updating assets");
                            report(await assets(cmd));
                          })
                        }
                      >
                        {
                          ["Prepare English", "Include Hindi", "Remove caches"][
                            i
                          ]
                        }
                      </button>
                    ))}
                  </div>
                  <label>
                    OCR language
                    <select value={lang} onChange={(e) => ocr(e.target.value)}>
                      <option value="eng">English</option>
                      <option value="eng+hin">
                        English + हिन्दी (experimental)
                      </option>
                    </select>
                  </label>
                </>
              )}
              <h3>Retention</h3>
              <p>
                {local
                  ? "Private service retention applies."
                  : "Drafts are unencrypted on this device. Avoid shared browsers."}{" "}
                Purging removes app copies. Backups and downloaded files remain.
              </p>
              <button onClick={() => purge()}>
                <Trash2 />
                Delete document data
              </button>
            </div>
            {docList}
          </section>
        ) : tab === "evidence" ? (
          <Evidence />
        ) : tab === "study" ? (
          <Study />
        ) : tab === "exports" ? (
          <section className="narrow">
            <h1>{t("Reviewed exports", "सत्यापित निर्यात")}</h1>
            <div className="panel">
              <label>
                Source revision
                <select
                  value={selection}
                  onChange={(e) => select(e.target.value)}
                >
                  <option value="">Choose record</option>
                  {list.map((v) => (
                    <option key={v.id} value={v.id}>
                      {values(v).Sample} · r{v.rev}
                    </option>
                  ))}
                </select>
              </label>
              {d && ready(d, docs) ? (
                <>
                  <h3>Approved records only</h3>
                  {[
                    d,
                    ...d.links
                      .filter((l) => l.decision === "approved")
                      .map((l) => docs[l.target]),
                  ].map((r) => (
                    <p key={r.id}>
                      {values(r).Sample} · r{r.rev} · {r.hash.slice(0, 12)} ·{" "}
                      {r.concern && !r.disposition
                        ? "Concern open"
                        : "Reviewed"}
                    </p>
                  ))}
                  <p>
                    JSON includes source coordinates and history. CSV is a flat
                    handoff for reconciliation.
                  </p>
                  {["json", "csv"].map((f) => (
                    <button key={f} onClick={() => run(() => output(f))}>
                      <Download />
                      {f.toUpperCase()}
                    </button>
                  ))}
                </>
              ) : (
                <p className="warn">
                  Choose a reviewed revision. Changed links require fresh
                  approval.
                </p>
              )}
            </div>
            {docList}
          </section>
        ) : !d ? (
          <div className="panel">
            {busy ||
              "No retained document. Re-upload your original to continue."}
            <button onClick={() => go("/")}>Workspace</button>
          </div>
        ) : (
          <>
            <div className="spread">
              <button className="plain" onClick={() => go("/")}>
                <ArrowLeft />
                {t("Workspace", "कार्यस्थल")}
              </button>
              <small>
                {local
                  ? session?.user
                  : t(
                      "Browser reviewer · simulated role",
                      "ब्राउज़र समीक्षक · अभ्यास भूमिका",
                    )}{" "}
                · {d.engine}
              </small>
            </div>
            <div className="spread">
              <h1>
                {values(d).Sample || d.name} <small> / r{d.rev}</small>
              </h1>
              <div className="line">
                {!local && !saved.includes(id) && !names[id] && (
                  <button
                    onClick={() => {
                      if (
                        confirm(
                          "Save original and history unencrypted in this browser? Avoid shared devices.",
                        )
                      )
                        void run(async () => {
                          await set(id, items[id]);
                          remember([...saved, id]);
                          say("Draft saved");
                        });
                    }}
                  >
                    Save draft
                  </button>
                )}
                <button
                  onClick={() =>
                    go(tab === "cases" ? "/review/" + id : "/cases/" + id)
                  }
                >
                  <Link2 />
                  {tab === "cases"
                    ? t("Review source", "स्रोत देखें")
                    : t("Related samples", "संबंधित नमूने")}
                </button>
                {ready(d, docs) && (
                  <button
                    onClick={() => {
                      select(id);
                      go("/exports");
                    }}
                  >
                    <Download />
                    Export
                  </button>
                )}
              </div>
            </div>
            {d.concern && (
              <div className="concern">
                <AlertTriangle />
                {d.disposition && ready(d, docs)
                  ? "Disposition recorded · " + d.disposition
                  : t("Open concern", "लंबित चिंता")}{" "}
                <span>{d.concern}</span>
              </div>
            )}
            {tab === "cases" ? (
              <Cases
                {...{ d, docs, go }}
                change={(c) => run(() => change(d, c))}
              />
            ) : (
              <Review
                key={d.id}
                {...{ d, hi, t }}
                images={items[id].images}
                change={(c) => run(() => change(d, c))}
              />
            )}
            <details className="panel">
              <summary>Revision history · {d.audit.length} decisions</summary>
              <small>SHA-256 · {d.hash}</small>
              {d.audit.map((a) => (
                <p key={a.after}>
                  r{a.after} · {a.actor} · {a.op} {a.key} {a.old} → {a.value} ·{" "}
                  {a.reason} · {a.at}
                </p>
              ))}
            </details>
          </>
        )}
      </main>
      {busy && (
        <div role="status" className="modal">
          <section className="panel">
            <h3>{busy}</h3>
            <progress />
            {job.current && !local && (
              <button onClick={() => job.current?.abort()}>Cancel</button>
            )}
          </section>
        </div>
      )}
      {toast && (
        <div role="status" className="toast">
          <Check />
          {toast}
        </div>
      )}
    </div>
  );
}
function Review({
  d,
  images,
  t,
  hi,
  change,
}: {
  d: Doc;
  images: string[];
  hi: boolean;
  t: (a: string, b: string) => string;
  change: (c: Change) => void;
}) {
  const [active, pick] = useState(
      d.fields.findIndex((f) => f.key === "Sample"),
    ),
    [page, show] = useState(0),
    [scale, zoom] = useState(100),
    [source, switchTo] = useState(false);
  const f = d.fields[active],
    p = d.pages[page];
  const hits = p.tokens.filter(
    (token) => f.page === page && f.refs.includes(token.id),
  );
  const choose = (i: number) => {
    pick(i);
    show(d.fields[i].page);
    document.getElementById("f" + i)?.scrollIntoView({ block: "nearest" });
  };
  const issue = () => {
    for (let n = 1; n <= d.fields.length; n++) {
      const i = (active + n) % d.fields.length;
      if (d.fields[i].status === "unresolved") {
        choose(i);
        break;
      }
    }
  };
  const changeZoom = (n: number) =>
    zoom((s) => Math.min(250, Math.max(60, s + n)));
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (
        /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement)?.tagName) ||
        e.ctrlKey ||
        e.metaKey
      )
        return;
      if (e.key === "j") choose((active + 1) % d.fields.length);
      if (e.key === "k")
        choose((active + d.fields.length - 1) % d.fields.length);
      if (e.key === "n") issue();
      if (["+", "-"].includes(e.key)) changeZoom(e.key === "+" ? 20 : -20);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  });
  const name = (k: string) =>
    hi ? k.replace(/^\w+/, (m) => labels[m] || m) : k;
  return (
    <>
      {d.status !== "ok" && (
        <p className="warn">
          {d.status} · Check each field manually. Request a clearer capture if
          unreadable.
        </p>
      )}
      <div className="mobile line">
        <button aria-pressed={!source} onClick={() => switchTo(false)}>
          Fields
        </button>
        <button aria-pressed={source} onClick={() => switchTo(true)}>
          Source · {f.key}
        </button>
      </div>
      <div className={"review " + (source ? "source" : "fields")}>
        <section className="viewer panel">
          <div className="spread">
            <strong>
              <FileText /> {d.name}
            </strong>
            <div className="line">
              <button aria-label="Zoom out" onClick={() => changeZoom(-20)}>
                <ZoomOut />
              </button>
              {scale}%
              <button aria-label="Zoom in" onClick={() => changeZoom(20)}>
                <ZoomIn />
              </button>
            </div>
          </div>
          <div className="scroll">
            <div className="sheet" style={{ width: scale + "%" }}>
              <img src={images[page]} alt={"Source page " + (page + 1)} />
              <svg
                viewBox="0 0 1000 1000"
                preserveAspectRatio="none"
                aria-label="Selected evidence"
              >
                {hits.map((token) => (
                  <polygon
                    key={token.id}
                    points={token.polygon
                      .map(([x, y]) => x * 1000 + "," + y * 1000)
                      .join(" ")}
                  />
                ))}
              </svg>
            </div>
          </div>
          <div className="spread">
            <small>
              Page {page + 1} / {d.pages.length} · {name(f.key)} ·{" "}
              {hits.length ? hits[0].level : "page only"}
            </small>
            {d.pages.length > 1 && (
              <select
                aria-label="Source page"
                value={page}
                onChange={(e) => show(+e.target.value)}
              >
                {d.pages.map((_, i) => (
                  <option key={i} value={i}>
                    {i + 1}
                  </option>
                ))}
              </select>
            )}
          </div>
        </section>
        <section className="inspector panel">
          <div className="spread">
            <h3>{t("Extracted fields", "निकाले गए फ़ील्ड")}</h3>
            <button className="plain warn" onClick={issue}>
              {d.fields.filter((v) => v.status === "unresolved").length}{" "}
              {t("to check", "जाँचें")} <ChevronRight />
            </button>
          </div>
          <div className="fieldlist">
            {d.fields.map((v, i) => (
              <button
                className="field"
                id={"f" + i}
                key={v.key}
                aria-pressed={i === active}
                onClick={() => choose(i)}
              >
                <span>{name(v.key)}</span>
                <code>{v.value || "—"}</code>
                {v.status === "unresolved" ? (
                  <AlertTriangle className="warn" />
                ) : v.status === "human_confirmed" ? (
                  <Check className="ok" />
                ) : (
                  <ChevronRight />
                )}
              </button>
            ))}
          </div>
          <form
            key={f.key + d.rev}
            onSubmit={(e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              change({
                op: "edit",
                key: f.key,
                value: String(form.get("value")),
                reason: String(form.get("reason")),
                page,
              });
            }}
          >
            <small>
              {t("Original", "मूल")} · {f.raw || "—"}{" "}
              {f.key.startsWith("Result") ? " / " + result(f.value)[0] : ""}
            </small>
            {f.reason && (
              <small className={f.status === "unresolved" ? "warn" : ""}>
                {f.reason}
              </small>
            )}
            <label>
              {name(f.key)}
              <input
                name="value"
                maxLength={500}
                required
                defaultValue={f.value}
              />
            </label>
            <input
              name="reason"
              aria-label="Review reason"
              maxLength={500}
              required
              placeholder={t("Reason or source note", "कारण या स्रोत टिप्पणी")}
            />
            <div className="line">
              <button type="submit">{t("Save correction", "सुधार सहेजें")}</button>
              <button
                type="button"
                className="plain"
                onClick={() =>
                  change({
                    op: "retake",
                    key: f.key,
                    page,
                    reason: "Source unreadable. Retake requested.",
                  })
                }
              >
                {t("Request retake", "नई तस्वीर माँगें")}
              </button>
            </div>
          </form>
          <button
            className="primary wide"
            disabled={!complete(d) || approved(d)}
            onClick={() =>
              change({
                op: "approve",
                reason: "All listed fields checked against original",
              })
            }
          >
            <Check />
            {approved(d)
              ? t("Revision approved", "स्वीकृत")
              : t("Approve listed fields", "फ़ील्ड स्वीकार करें")}
          </button>
        </section>
      </div>
      <small>
        J / K · move between fields &nbsp; N · next issue &nbsp; + / − · zoom
        &nbsp; Only listed observations are reviewed. Check for missing rows.
      </small>
    </>
  );
}
function Cases({
  d,
  docs,
  go,
  change,
}: {
  d: Doc;
  docs: Docs;
  go: (s: string) => void;
  change: (c: Change) => void;
}) {
  const [reason, note] = useState("");
  const follow = d.links.find(
    (l) => l.decision === "approved" && l.kind === "followup_sample_for",
  );
  return (
    <>
      <h3>Compare with {values(d).Sample}</h3>
      <p>
        Check issuer, site and collection date. Linking a later collection
        leaves the original observation in place.
      </p>
      {Object.keys(docs).length === 1 && (
        <button onClick={() => go("/")}>Add another source</button>
      )}
      {Object.values(docs)
        .filter((r) => r.id !== d.id)
        .map((r) => {
          const v = values(r),
            kind = relation(d, r),
            link = d.links.find((l) => l.target === r.id),
            same = kind === "same_sample_record",
            later = kind === "followup_sample_for";
          return (
            <section className="panel" key={r.id}>
              <div className="spread">
                <div>
                  <h3>
                    {v.Sample} · {v.Issuer}
                  </h3>
                  <p>
                    {v.Site} · {v.Collected} · {v.Analyte} {v.Result} {v.Unit}
                  </p>
                </div>
                <button onClick={() => go("/review/" + r.id)}>
                  Review {v.Sample}
                  <ArrowRight />
                </button>
              </div>
              <p className={same || later ? "ok" : "warn"}>
                {later
                  ? "New collection · possible follow-up"
                  : same
                    ? "Matching collection context"
                    : values(d).Sample !== v.Sample
                      ? "Different sample ID · same sample blocked"
                      : "Insufficient context"}
              </p>
              {link && link.revision === r.rev ? (
                <strong>
                  {link.decision} · {link.kind} · r{link.revision}
                </strong>
              ) : (
                <div className="line">
                  <button
                    onClick={() =>
                      change({
                        op: "reject",
                        target: r.id,
                        kind: "same_sample_record",
                        reason:
                          "Same sample rejected after comparison of source identifiers and dates",
                      })
                    }
                  >
                    Reject same sample
                  </button>
                  {(same || later) && (
                    <button
                      className="primary"
                      disabled={!approved(d) || !approved(r)}
                      onClick={() =>
                        change({
                          op: "link",
                          target: r.id,
                          kind,
                          reason:
                            "Compared both reviewed sources at " +
                            v.Site +
                            " / " +
                            v.Collected,
                        })
                      }
                    >
                      {later ? "Approve follow-up" : "Approve same sample"}
                    </button>
                  )}
                  {same && (
                    <button
                      disabled={!approved(d) || !approved(r)}
                      onClick={() =>
                        change({
                          op: "link",
                          target: r.id,
                          kind: "corrected_report_for",
                          reason: "Reviewer verified corrected report",
                        })
                      }
                    >
                      Approve correction link
                    </button>
                  )}
                  {(!approved(d) || !approved(r)) && (
                    <small>Review both sources before linking.</small>
                  )}
                </div>
              )}
            </section>
          );
        })}
      {d.concern && follow && ready(d, docs) && !d.disposition && (
        <details className="panel">
          <summary>Separate disposition decision</summary>
          <p>
            Evidence · approved follow-up {values(docs[follow.target]).Sample}.
            This records workflow closure only.
          </p>
          <input
            aria-label="Disposition reason"
            value={reason}
            onChange={(e) => note(e.target.value)}
          />
          <button
            disabled={!reason.trim()}
            onClick={() =>
              change({ op: "dispose", target: follow.target, reason })
            }
          >
            Record disposition
          </button>
        </details>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
