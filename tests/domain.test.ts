import { test } from "node:test";
import assert from "node:assert/strict";
import vectors from "../packages/contracts/vectors.json";
import {
  type Doc,
  act,
  valid,
  approved,
  ready,
  manifest,
  relation,
  keys,
  convert,
  iso,
  result,
  basis,
  cell,
} from "../packages/domain";
import { imageSize } from "../apps/web/src/read";
function record(id: string, sample: string, date: string): Doc {
  const raw = [
    "Vale",
    sample,
    "East",
    date,
    "2026-02-28",
    "Field",
    "Nitrate as N",
    "<0.05",
    "mg/L",
  ];
  return {
    id,
    hash: id.repeat(64),
    schemaVersion: "1.0",
    name: "a",
    mime: "image/png",
    bytes: 21,
    classification: "synthetic",
    storage: "memory",
    engine: "test",
    config: "1",
    language: "en",
    started: "",
    run: "r",
    status: "ok",
    pages: [
      {
        tokens: [],
        method: "test",
        size: [1, 1],
        rendered: [1, 1],
        crop: [],
        rotation: 0,
        transform: [],
      },
    ],
    fields: keys.map((key, i) => ({
      key,
      raw: raw[i],
      value: raw[i],
      status: "proposed",
      reason: "",
      refs: [],
      page: 0,
    })),
    concern: "reported",
    disposition: "",
    rev: 1,
    audit: [],
    approved: null,
    links: [],
  };
}
test("conformance and precise units", () => {
  for (const [s, r] of vectors.results) assert.deepEqual(result(String(s)), r);
  for (const [s, r] of vectors.dates) assert.equal(iso(String(s)), r);
  for (const [s, r] of vectors.basis) assert.equal(basis(s), r);
  assert.equal(
    convert("12345678901234567890123.41", "µg/L", "Nitrate"),
    "12345678901234567890.12341",
  );
  assert.equal(convert("1", "MPN/100 mL", "E. coli"), null);
  assert.equal(cell(" =SUM(1)")[1], "'");
  assert.throws(() => imageSize(new Uint8Array(32)));
});
test("no ID repair, no automatic closure, no stale approval", () => {
  const a = record("a", "W-017", "2026-02-01");
  assert(valid(a));
  for (const [s, date, r] of vectors.links)
    assert.equal(relation(a, record("b", s, date)), r);
  const docs = {
    a,
    b: record("b", "L-20", "2026-02-07"),
    c: record("c", "W-071", "2026-02-01"),
  };
  const reason = "verified against source";
  assert.throws(() => manifest(a, docs));
  for (const k of ["a", "b", "c"] as const)
    docs[k] = act(docs[k], { op: "approve", reason }, docs);
  assert.throws(() =>
    act(
      docs.a,
      { op: "link", target: "c", kind: "same_sample_record", reason },
      docs,
    ),
  );
  docs.a = act(
    docs.a,
    { op: "link", target: "b", kind: "followup_sample_for", reason },
    docs,
  );
  assert.equal(docs.a.disposition, "");
  assert.throws(() =>
    act(docs.a, { op: "dispose", reason, target: "b" }, docs, "reviewer"),
  );
  assert.equal(manifest(docs.a, docs).records.length, 2);
  docs.b = act(docs.b, { op: "retake", key: "Result", reason }, docs);
  assert(!approved(docs.b));
  assert(!ready(docs.a, docs));
  assert.equal(docs.a.concern, "reported");
  assert.throws(() => manifest(docs.a, docs));
});
