import { useEffect, useRef, useState } from "react";
import { read, type Item } from "./read";
import { download } from "./main";
import { values, keys } from "../../../packages/domain";
type Score = {
  interval: number[];
  supported: number;
  family: Record<string, number[]>;
  mode: Record<string, number[]>;
  n: number;
  exact: number;
  proposed: number;
  regions: number;
  p50: number;
  p95: number;
  failed: number;
  language: Record<string, number[]>;
  confusion: Record<string, Record<string, number>>;
};
type EvidenceFile = {
  origin: string;
  stages: Record<string, Record<string, number>>;
  packages: Record<string, string>;
  run: string;
  source: string;
  metrics: Record<string, Score>;
  scope: string;
  examples: {
    engine: string;
    id: string;
    expected: string;
    predicted: string;
  }[];
};
export function Evidence() {
  const [data, show] = useState<EvidenceFile>(),
    [msg, say] = useState("Loading run…");
  useEffect(() => {
    fetch("/evidence.json")
      .then((r) => r.json())
      .then((d) => (d.run ? show(d) : say("No published run.")))
      .catch(() => say("Evidence unavailable offline."));
  }, []);
  return (
    <>
      <div className="eyebrow">Recorded experiment · synthetic</div>
      <h1>Extraction evidence</h1>
      {!data ? (
        <p>{msg}</p>
      ) : (
        <>
          <p>{data.scope}</p>
          <small>
            {data.origin} · {data.run} · {data.source}
          </small>
          <div className="tiles measures">
            {["one-pass", "rules", "reread"].map((k) => {
              const v = data.metrics[k];
              return (
                <section className="panel" key={k}>
                  <small>{k} · exact tuples</small>
                  <h2>
                    {v.exact} / {v.n}
                  </h2>
                  <progress
                    aria-label={k + " exact rows"}
                    value={v.exact}
                    max={v.n}
                  />
                  <small>
                    Case bootstrap 95% range ·{" "}
                    {v.interval
                      .map((n) => (100 * n).toFixed(1) + "%")
                      .join(" – ")}
                  </small>
                </section>
              );
            })}
          </div>
          <p>
            PDFium + RapidOCR (PP-OCRv4). Rules withhold flagged proposals.
            Reread tries at most two uncertain crops. The intervals describe
            this synthetic sample only.
          </p>
          <div className="panel table">
            <table>
              <thead>
                <tr>
                  {[
                    "Method",
                    "Exact tuples",
                    "Proposed",
                    "Right row",
                    "p50 / p95 ms",
                    "Failed docs",
                  ].map((s) => (
                    <th key={s}>{s}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Object.entries(data.metrics).map(([k, v]) => (
                  <tr key={k}>
                    <td>{k}</td>
                    <td>
                      {v.exact} / {v.n}
                    </td>
                    <td>{v.proposed}</td>
                    <td>{v.regions}</td>
                    <td>{v.p50 == null ? "—" : v.p50 + " / " + v.p95}</td>
                    <td>{v.failed}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <h3>Language slices · correct / eligible</h3>
          {Object.entries(data.metrics).map(([k, v]) => (
            <p key={k}>
              {k} ·{" "}
              {Object.entries(v.language)
                .map(([l, [n, d]]) => l + " " + n + "/" + d)
                .join("  ·  ")}
            </p>
          ))}
          <details className="panel">
            <summary>Qualifier errors · one pass</summary>
            {Object.entries(data.metrics["one-pass"].confusion).map(
              ([q, counts]) => (
                <p key={q}>
                  <code>{q}</code> →{" "}
                  {Object.entries(counts)
                    .map(([name, n]) => name + " × " + n)
                    .join(" · ")}
                </p>
              ),
            )}
          </details>
          <details className="panel">
            <summary>Source types, layouts and model versions</summary>
            {(["mode", "family"] as const).map((k) => (
              <p key={k}>
                {k} ·{" "}
                {Object.entries(data.metrics["one-pass"][k])
                  .map(([name, pair]) => name + " " + pair.join("/"))
                  .join(" · ")}
              </p>
            ))}
            <p>
              {Object.entries(data.packages)
                .map(([k, v]) => k + " " + v)
                .join(" · ")}
            </p>
            <p>
              {["vlm", "gemini"]
                .map(
                  (k) =>
                    k +
                    " " +
                    (data.metrics[k]
                      ? "measured"
                      : data.stages[k]
                        ? "incomplete or unavailable"
                        : "not run"),
                )
                .join(" · ")}
            </p>
          </details>
          <h3>Recorded failures</h3>
          {data.examples.map((v, i) => (
            <div className="panel" key={i}>
              {v.engine} · {v.id} · expected {v.expected} · proposed{" "}
              {v.predicted || "unresolved"}
            </div>
          ))}
        </>
      )}
      <p>
        Exact requires issuer, sample, site, collection, analyte with basis,
        result with qualifier and unit. Row localization is scored separately.
        Small synthetic slices cannot establish language parity. Browser and
        Python engines differ. Hindi OCR remains experimental.
      </p>
      <p>
        Pilot workflow and export package prepared; partner validation pending.
        Human time savings and authority acceptance are unmeasured. No water
        safety verdict.
      </p>
    </>
  );
}
type Trial = {
  id: string;
  condition: string;
  task: string;
  activeMs: number;
  startupMs: number;
  interruptions: number;
  corrections: number;
  correct: boolean;
};
export function Study() {
  const [id] = useState(crypto.randomUUID()),
    [index, step] = useState(0),
    [item, display] = useState<Item>(),
    [results, save] = useState<Trial[]>([]),
    [msg, say] = useState("");
  const time = useRef({ last: 0, active: 0, paused: 0, startup: 0 });
  const assisted = (parseInt(id[0], 16) + index) % 2 === 0;
  const task = (parseInt(id[1], 16) + index) % 2 ? "a" : "b";
  useEffect(() => {
    if (!item) return;
    const tick = () => {
      const n = performance.now(),
        state = time.current;
      if (document.hasFocus() && n - state.last < 30000)
        state.active += n - state.last;
      else state.paused++;
      state.last = n;
    };
    const events = ["keydown", "pointerdown", "focus", "blur"];
    events.forEach((k) => window.addEventListener(k, tick));
    return () => events.forEach((k) => window.removeEventListener(k, tick));
  }, [item]);
  async function start() {
    say("Loading source…");
    const start = performance.now();
    try {
      const f = new File(
        [await (await fetch("/demo/study-" + task + ".pdf")).blob()],
        "study.pdf",
      );
      const i = await read(f, () => {}, new AbortController().signal, "eng");
      time.current = {
        last: performance.now(),
        active: 0,
        paused: 0,
        startup: Math.round(performance.now() - start),
      };
      display(i);
      say("");
    } catch {
      say("Cannot load study source");
    }
  }
  return (
    <section>
      <h1>Timed review study</h1>
      <p>
        Two synthetic sources in randomized order. Enter the nine fields
        exactly. Gaps over 30 seconds and unfocused intervals are excluded. No
        personal details. Download locally or leave to discard.
      </p>
      {index === 2 ? (
        <button
          onClick={() => download("sessions.json", JSON.stringify(results))}
        >
          Download anonymous session
        </button>
      ) : !item ? (
        <button disabled={!!msg} onClick={start}>
          {index ? "Start next task" : "I consent · begin"}
        </button>
      ) : (
        <form
          className="home"
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            const truth = [
              "Reed Group",
              task === "a" ? "F-380" : "G-528",
              "East well",
              task === "a" ? "2026-04-06" : "2026-04-09",
              "2026-04-14",
              "Field screening",
              task === "a" ? "Nitrate" : "Nitrite",
              task === "a" ? "<0.45" : "<0.28",
              "mg/L",
            ];
            save([
              ...results,
              {
                id,
                condition: assisted ? "assisted" : "manual",
                task,
                activeMs: Math.round(time.current.active),
                startupMs: time.current.startup,
                interruptions: time.current.paused,
                corrections: keys.filter(
                  (k) => data.get(k) !== (assisted ? values(item.doc)[k] : ""),
                ).length,
                correct: keys.every((k, i) => data.get(k) === truth[i]),
              },
            ]);
            display(undefined);
            step(index + 1);
          }}
        >
          <img width="100%" alt="Study document" src={item.images[0]} />
          <div className="panel">
            <h3>{assisted ? "Assisted" : "Manual"}</h3>
            {keys.map((k) => (
              <label key={k}>
                {k}
                <input
                  required
                  name={k}
                  defaultValue={assisted ? values(item.doc)[k] : ""}
                />
              </label>
            ))}
            <button>Finish task</button>
          </div>
        </form>
      )}
      <p>{msg}</p>
    </section>
  );
}
