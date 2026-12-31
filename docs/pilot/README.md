# Pilot and receiving protocol

Pilot workflow and export package prepared; partner validation pending.

## Permission draft for the owner

Hello, I’m Gaurav Singh, an Industrial Chemistry student at IIT (BHU). I’m evaluating a document-review prototype for linking field tests and laboratory follow-ups. Would you be willing to walk through a fictional case and describe your current review process? If useful, I’d like to discuss a small historical shadow exercise under written permission. Please do not send any reports or personal information with your reply. The exercise would have no effect on operational decisions. We can agree on access, retention, withdrawal and publication restrictions first.

## Discovery and evidence levels

1. Interview. Which forms, issuer namespaces, site IDs and collection dates matter? Who enters, checks, disputes and closes records? How does a field flag reach the laboratory?
2. Synthetic walkthrough. Establish what counts as a correction, retest or different sample. Ask about unit conventions, deadlines, expected columns and rejection procedures.
3. Historical shadow review. Complete inventory.csv and document purpose, lawful permission, consent, de-identification, retention and deletion. Keep real files outside Git. No public or cloud transfer. Agree on an escalation contact for unexpected findings.
4. Incoming supervised use. Proceed only after local governance approval, training and failure review. Maintain the existing operational system of record.
5. Authority acceptance. Obtain a published schema, authorized mapping and explicit acceptance test. Record each reject, reconcile revision conflicts and obtain receiving sign-off before any API integration.

## Annotation and study

Two qualified human annotators work independently on the same unmodified sources. Capture issuer, raw site and ID, collection precision and date order, report date, kind, analyte basis, raw unit, method, results, qualifier, explicit detection limit if stated, volume and concern text. Cite document hash plus page, original span or row, and mark missing, clipped or ambiguous evidence unresolved. Record link type and evidence for each pair. Adjudicate without showing model predictions. Keep related sources in one split and hold out an issuer.

Explain voluntary participation and deletion rights before /study. Use anonymous IDs and the two different matched tasks. Assignment randomizes the first task and mode. Do not coach or run automation as participants. Save the paired result locally. Validate JSON or equivalent headed CSV with `node scripts/py.mjs scripts/study.py private_data/sessions.json`. Record active minutes, correctness, changed fields, interruptions and startup delay separately. Count only correct completions for time per correct case and report unsuccessful cases too. The small transcription exercise does not measure an entire shift.

## Proposed handoff dictionary

Use examples/reviewed.json as the canonical audit record and examples/reviewed.csv for one UTF-8 row per observation. The companion audit PDF illustrates a synthetic review. Map by source SHA-256, revision and observation order. Reject duplicate keys with conflicting bytes, newer revisions without review and unknown units. Empty CSV is missing, never zero. Quote fields and prefix potential spreadsheet formulas with an apostrophe. Use JSON for original strings.

| Group | Meaning |
| --- | --- |
| issuer, site, sample | Literal namespace, location label and sample identifier |
| collected, reported, kind | Reviewed date-only ISO values and stated test context |
| analyte, basis, method, volume | Reported label, basis-preserving normalized label and stated microbiology method or volume |
| result, qualifier, unit | Text as reviewed, operator or distinct missing state, original unit convention |
| status, reviewer, action | Approval and last human action on the revision |
| concern, disposition | Reported issue and separately authorized decision |
| source, revision, refs | Original digest, version, page and token IDs. JSON fields carry zero-based page and raw text. CSV uses one-based pages |
| links, audit | Relationship kinds, source and target revisions, reviewer, timestamps and reasons in JSON |

Keep the canonical JSON alongside CSV. This is a proposed offline contract. It has no WQMIS approval.
