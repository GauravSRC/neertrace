import Decimal from "decimal.js";
import Ajv from "ajv/dist/2020";
import schema from "../contracts/record.json";
import type { Record as Doc, Proposal, Link } from "../contracts/types";
export type { Doc, Proposal, Link };
export type Docs = Record<string, Doc>;
export const valid = new Ajv({ strict: false }).compile<Doc>(schema);
export const keys = [
  "Issuer",
  "Sample",
  "Site",
  "Collected",
  "Reported",
  "Kind",
  "Analyte",
  "Result",
  "Unit",
];
export function result(raw: string): string[] {
  const s = raw.trim(),
    names: Record<string, string> = {
      "": "blank",
      "?": "unreadable",
      unreadable: "unreadable",
      nd: "not_detected",
      "not detected": "not_detected",
      nt: "not_tested",
      "not tested": "not_tested",
      bdl: "bdl",
      blq: "blq",
      "<loq": "blq",
      "below quantification": "blq",
    };
  if (Object.hasOwn(names, s.toLowerCase())) return [names[s.toLowerCase()]];
  const n = "([+-]?(?:\\d+(?:\\.\\d*)?|\\.\\d+)(?:[Ee][+-]?\\d{1,3})?)";
  const m = s.match(
    new RegExp(
      "^(<=|>=|<|>|≤|≥|=)?\\s*" + n + "(?:\\s*(?:-|–|to)\\s*" + n + ")?$",
    ),
  );
  if (!m) return ["unknown"];
  const [, c, a, b] = m;
  if (b) return c || new Decimal(a).gt(b) ? ["unknown"] : ["range", a, b];
  return [c === "≤" ? "<=" : c === "≥" ? ">=" : c || "=", a];
}
export const basis = (s: string) =>
  s.toLowerCase().trim().replace(/\s+/g, " ").replaceAll(" as ", "-as-");
export function convert(s: string, u: string, a: string) {
  if (
    ![
      "nitrate",
      "nitrite",
      "nitrate-as-n",
      "phosphate-as-p",
      "fluoride",
    ].includes(basis(a)) ||
    !["mg/L", "µg/L", "ug/L"].includes(u)
  )
    return null;
  const D = Decimal.clone({ precision: Math.max(30, s.length + 4) });
  return new D(s).div(u === "mg/L" ? 1 : 1000).toString();
}
export const iso = (v: string) =>
  /^(?!0000)\d{4}-\d\d-\d\d$/.test(v) &&
  !isNaN(Date.parse(v)) &&
  new Date(v).toISOString().slice(0, 10) === v;
export function problem(k: string, v: string) {
  if (["Collected", "Reported"].includes(k) && !iso(v))
    return "Resolve date as YYYY-MM-DD";
  if (
    k.startsWith("Result") &&
    ["unknown", "unreadable", "blank"].includes(result(v)[0])
  )
    return "Check result or request retake";
  if (
    k.startsWith("Unit") &&
    ![
      "mg/L",
      "µg/L",
      "ug/L",
      "MPN/100 mL",
      "CFU/100 mL",
      "NTU",
      "pH",
      "-",
    ].includes(v)
  )
    return "Unit missing or unknown";
  return v.trim() ? "" : "Missing source value";
}
export const values = (d: Doc) =>
  Object.fromEntries(d.fields.map((f) => [f.key, f.value])) as Record<
    string,
    string
  >;
export function relation(a: Doc, b: Doc): Link["kind"] {
  const x = values(a),
    y = values(b);
  if (
    !keys.slice(0, 4).every((k) => x[k] && y[k]) ||
    !iso(x.Collected) ||
    !iso(y.Collected) ||
    x.Site !== y.Site
  )
    return "unresolved_candidate";
  if (y.Collected > x.Collected) return "followup_sample_for";
  return keys.slice(0, 4).every((k) => x[k] === y[k])
    ? "same_sample_record"
    : "unresolved_candidate";
}
export const complete = (d: Doc) =>
  keys.every((k) => k in values(d)) &&
  d.fields.every((f) => f.status !== "unresolved" && !problem(f.key, f.value));
export const approved = (d: Doc) =>
  d.approved === d.rev &&
  complete(d) &&
  d.fields.every((f) => f.status === "human_confirmed");
export const ready = (d: Doc, docs: Docs) =>
  approved(d) &&
  d.links.every(
    (l) =>
      l.decision === "rejected" ||
      (docs[l.target]?.rev === l.revision && approved(docs[l.target])),
  );
export type Change = {
  op: "edit" | "retake" | "approve" | "link" | "reject" | "dispose";
  reason: string;
  key?: string;
  value?: string;
  target?: string;
  kind?: Link["kind"];
  page?: number;
};
function requireOK(ok: unknown) {
  if (!ok) throw Error("Review the current source and both revisions first.");
}
export function act(
  doc: Doc,
  {
    op,
    reason,
    key = "",
    value = "",
    target = "",
    kind = "unresolved_candidate",
    page = 0,
  }: Change,
  docs: Docs,
  role = "approver",
) {
  const d = structuredClone(doc),
    actor = "Browser reviewer (simulation)";
  requireOK(
    ["reviewer", "approver"].includes(role) &&
      reason.trim() &&
      reason.length <= 500 &&
      value.length <= 500 &&
      doc.rev === docs[d.id]?.rev,
  );
  let old = "";
  if (op === "edit" || op === "retake") {
    const f = d.fields.find((f) => f.key === key)!;
    requireOK(f && d.pages[page]);
    old = f.value;
    if (op === "edit") {
      requireOK(!problem(key, value));
      f.value = value;
      if (f.page !== page) {
        f.page = page;
        f.refs = [];
      }
    }
    f.status = op === "retake" ? "unresolved" : "human_confirmed";
    f.reason = reason;
    d.approved = null;
    d.disposition = "";
    d.links = d.links.filter((l) => l.decision === "rejected");
  } else if (op === "approve") {
    requireOK(role === "approver" && complete(d));
    d.fields.forEach((f) => (f.status = "human_confirmed"));
    d.approved = d.rev + 1;
  } else if (op === "link" || op === "reject") {
    const b = docs[target];
    requireOK(b && b.hash !== d.hash);
    const expected = relation(d, b);
    if (op === "link")
      requireOK(
        role === "approver" &&
          approved(d) &&
          approved(b) &&
          expected !== "unresolved_candidate" &&
          (kind === expected ||
            (kind === "corrected_report_for" &&
              expected === "same_sample_record")),
      );
    d.links = d.links
      .filter((l) => l.target !== target)
      .concat({
        target,
        revision: b.rev,
        kind,
        decision: op === "reject" ? "rejected" : "approved",
        evidence: reason,
        reviewer: actor,
        atRevision: d.rev + 1,
      });
    key = target;
    value = kind;
    d.disposition = "";
    if (approved(d)) d.approved = d.rev + 1;
  } else if (op === "dispose") {
    requireOK(
      role === "approver" &&
        d.concern &&
        ready(d, docs) &&
        d.links.some(
          (l) =>
            l.kind === "followup_sample_for" &&
            l.decision === "approved" &&
            l.target === target,
        ),
    );
    key = target;
    d.disposition = reason;
    d.approved = d.rev + 1;
  } else throw Error("Unknown operation");
  d.audit.push({
    actor,
    role,
    at: new Date().toISOString(),
    op,
    before: d.rev,
    after: d.rev + 1,
    reason,
    key,
    value,
    old,
  });
  d.rev++;
  requireOK(valid(d));
  return d;
}
export function manifest(d: Doc, docs: Docs) {
  requireOK(ready(d, docs));
  return {
    schema: "neertrace/1",
    id: crypto.randomUUID(),
    scope: "Approved records only",
    records: [
      d,
      ...d.links
        .filter((l) => l.decision === "approved")
        .map((l) => docs[l.target]),
    ].map((r) => ({ ...r, observations: rows(r) })),
  };
}
export function rows(d: Doc) {
  const v = values(d);
  return d.fields
    .filter((f) => f.key.startsWith("Analyte"))
    .map((f) => {
      const n = f.key.slice(7),
        unit = v["Unit" + n] || "",
        raw = v["Result" + n] || "";
      return {
        issuer: v.Issuer,
        site: v.Site,
        sample: v.Sample,
        collected: v.Collected,
        reported: v.Reported,
        kind: v.Kind,
        analyte: f.value,
        basis: basis(f.value),
        result: raw,
        qualifier: result(raw)[0],
        unit,
        method: unit.match(/MPN|CFU/)?.[0] || "",
        volume: unit.split("/").find((t) => t.includes("mL")) || "",
        concern: d.concern,
        disposition: d.disposition || "no disposition",
        source: d.hash,
        revision: d.rev,
        reviewer: d.audit.at(-1)?.actor || "",
        action: d.audit.at(-1)?.op || "",
        status: approved(d) ? "reviewed" : "pending",
        refs: d.fields
          .filter((t) => t.key === "Result" + n)
          .map((t) => [t.page + 1, ...t.refs].join("/"))
          .join("|"),
      };
    });
}
export const cell = (s: unknown) =>
  '"' +
  String(s)
    .replace(/^(?=[\s\u0000-\u001f]*[=+\-@]|[\t\r\n])/, "'")
    .replaceAll('"', '""') +
  '"';
export function csv(data: object[]) {
  return [Object.keys(data[0]), ...data.map(Object.values)]
    .map((r) => r.map(cell).join(","))
    .join("\r\n");
}
