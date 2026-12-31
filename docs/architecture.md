# Architecture and operational limits

The Pydantic record generates packages/contracts/record.json, checked by pytest against the model. Regenerate with `node scripts/py.mjs -m neertrace.domain` followed by `npx json2ts -i packages/contracts/record.json -o packages/contracts/types.ts`. Ajv validates the JSON Schema. Vite precompiles the validator so the public app never needs JavaScript eval. Conformance vectors drive both languages.

## Evidence

A record binds immutable bytes, run, revision, source pages, original proposals and audit. Token IDs are page-local. Join by record hash, run, zero-based page and token ID. Polygons use normalized top-left coordinates on the oriented visible crop, including the page rotation. PDF.js transforms PDF points to bitmap pixels. PDFium stores the inverse bitmap-to-page affine transform. Decoded images use the upright EXIF orientation. A browser native item remains a span. Tesseract supplies word boxes and the Python ONNX engine supplies detected text regions. A field without token references is page-level manual evidence. Source highlights show what was read, never proof of correctness.

The reader groups by vertical centers, then uses nearest observed column anchors. It supports explicit named headers and repeated headers. Watch for merged columns, wrapping, page rotation, stale native layers, unusual layouts and headers far from data. A mixed image object triggers full-page OCR. This favors recall over speed. Severe noise can erase a comparator. Unsupported units, blanks, ambiguous dates and parse failures require a human. A blank unresolved row blocks approval. Numeric zero is a reading. No conversion is enabled in the UI. The exact-decimal helper has a short mass concentration allowlist only. Stated limits, ranges outside the grammar and complex sampling times must remain in the source for manual interpretation.

The review action approves listed fields only. Verify omissions before relying on the export. Proposed relationships require issuer and collection context. A later collection requires separate review even when the identifier is reused. Replacing an input creates a new record. Correcting a field revokes its approval and affected links. An old linked revision blocks export. The original concern is independent of extraction state. Only an approver can record disposition after an approved follow-up with a separate reason. Public browser roles are simulated.

## Boundaries

Public inputs are memory-only by default. Drafts opt into local IndexedDB storage. The service worker handles only an explicit asset list. Static readiness is verified by digest, including transport-decompressed language packs. Cache removal and document purge are separate. A fresh offline visit may fail. Use HTTPS and current Chromium. An eviction, malicious browser extension or compromised device can break availability or confidentiality.

Run the private process only on 127.0.0.1:8130. It accepts same-origin requests with HTTP-only strict signed cookies, one-hour sessions and a matching CSRF header. Passwords use Argon2. SQLite owns record bytes and rendered views. Writes check actor, owner, expected revision and request identity. The bootstrap approver can review alone. Use a restricted OS account and encrypted disk. Expiry is checked on authenticated requests after NEER_RETENTION days, default 30. Restart invalidates sessions. For network deployment require TLS, independent identity, storage access controls, rate limits, secure backups, retention review and audited operational procedures.

## Risk register

| Risk | Control and residual issue |
| --- | --- |
| Lost sign or wrong row | Select the evidence span. Check missing rows manually. No general table guarantee. |
| Wrong sample | Compare issuer, literal ID, site and collection. Reject a mismatch. A reviewer can still choose a wrong follow-up. |
| Automation bias | No automatic acceptance. A disposition requires independent evidence and reason. Field sign-off remains a human responsibility. |
| Language and scan | Explicit language pack, raw text and retake. Hindi recognition, handwriting and angle robustness are limited. |
| Exposure | Memory-first processing and allowlisted assets. Private originals stay in SQLite. Purge cannot erase downloads, OS artifacts or backups. |
| Stale approval | Source revisions, target revisions and server conflicts. Browser drafts have no multi-user authority. |
| Exhaustion | Five pages, 10 MB, decoded image caps, one OCR worker and cancellation. No hostile-document sandbox or network-grade availability guarantee. |
| Workflow fit | Synthetic tests, proposed receiving contract and pilot worksheets. Real validation pending. |

This prototype provides no regulatory compliance, authentication of source documents, safety verdict or treatment guidance.
