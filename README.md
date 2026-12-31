# NeerTrace

**Evidence-linked water-test document review and accountable follow-up.**

[**Live Demo**](https://neertrace.vercel.app) · [**Evaluation & Evidence**](https://neertrace.vercel.app/evidence) · [**GitHub Repository**](https://github.com/GauravSRC/neertrace) · [**CI Workflow**](https://github.com/GauravSRC/neertrace/actions/workflows/check.yml)

[![Review gates on main](https://github.com/GauravSRC/neertrace/actions/workflows/check.yml/badge.svg?branch=main)](https://github.com/GauravSRC/neertrace/actions/workflows/check.yml)

NeerTrace helps reviewers trace a water-test result back to its source, check which laboratory report belongs with a field record and track a request for follow-up.

**Gaurav Singh** of IIT (BHU) Varanasi built NeerTrace as an individual project under **outlier** for the NeuraViz AI Challenge 2026–27. Its focus is applied AI for environmental documentation and responsible human-in-the-loop review.

## The problem

A field-kit form and a laboratory report can name the same well and date while referring to different samples. A reviewer needs the literal sample ID, the collection date and the issuer to distinguish a second observation from a second copy of the same record. The report date alone can be misleading.

In a scanned table, a shifted column can attach a unit to the wrong analyte. Losing the `<` in `<0.05 mg/L` changes the reported result even when every digit is correct. NeerTrace helps reviewers check these associations against the source. It makes no drinking-water safety assessment.

## What NeerTrace does

- **Read the source.** The reader uses native PDF text where possible and optical character recognition (OCR) for scans, photos and mixed pages. Select a proposed field to highlight its source region when token coordinates are available.
- **Review the record.** Check ambiguous dates, qualifiers and units, record a reason for each correction or request a clearer copy. Approval covers the listed fields only.
- **Reconcile samples.** Compare identifiers, issuer, site and collection details. Reviewers can reject a conflicting match or approve a later collection as follow-up. The original concern remains on the record.
- **Export reviewed revisions.** CSV provides a worksheet. JSON includes source references, original proposals and review history. A correction revokes the affected approval, and a stale linked revision blocks export.

| Execution mode | Processing and storage | Review access |
| --- | --- | --- |
| Public browser demo | Reads files in memory by default. Offline OCR works after the app and language assets are cached. | Simulated reviewer roles. Optional drafts stay in the browser. |
| Private local service | Python processes documents on the local machine. SQLite stores originals, rendered views and revisions. | Authenticated reviewer and approver accounts with ownership and revision checks. |

## Quick demonstration

Open the [live demo](https://neertrace.vercel.app) and select **Start guided review**. All three example records are fictional.

1. On **W-017** at East well, select **Result 2**. Check the highlighted fluoride reading against the source, including the less-than sign in `<0.05 mg/L`.
2. Select **Collected**. The form shows `03/04/2026` and prints `DD/MM/YYYY`. Enter `2026-04-03`, give `Date order DD/MM/YYYY printed on source` as the reason, then select **Save correction** and **Approve listed fields**.
3. Open **Related samples**. **W-071** shares the site and date, but the sample IDs differ. Choose **Reject same sample**. The request for laboratory follow-up stays open.
4. Select **Review L-208**. Verify this later collection and **Approve listed fields**. Use your browser’s **Back** button, then select **Approve follow-up** on W-017.
5. Open **Export** and choose **CSV** or **JSON**. The two approved records remain distinct. Closing the concern requires a separate decision and reason from an approver.

<details>
<summary>See the source highlight for W-017</summary>

![The W-017 field form with the less-than sign and fluoride reading highlighted beside Result 2](evidence/screens/qualifier.png)

</details>

> **Privacy** — A saved draft includes the original document, readings and review history in unencrypted IndexedDB. Use synthetic files on a trusted device and purge drafts after use. Clearing cached OCR assets leaves drafts in place.

## System architecture

```mermaid
flowchart TD
    I[PDF or image] --> R{Usable native text?}
    R -->|Yes| N[Read PDF text]
    R -->|Scan, image or mixed page| O[Run OCR]
    N --> F[Propose structured fields]
    O --> F
    F --> E[Map fields to source pages and regions]
    E --> V[Validate fields and compare sample context]
    V --> H[Human review]
    H -->|Uncertain or conflicting| U[Correct a field or reject a link]
    U --> V
    H -->|Unresolved| T[Hold for review or request a retake]
    H -->|Approved revisions| X[CSV or JSON export]
```

The browser uses PDF.js and a Tesseract.js worker. The local Python reader uses PDFium and optional RapidOCR. Both preserve the source page and token references so a reviewer can inspect the evidence behind a proposal. Manually entered fields without token references have page-level evidence only.

See [architecture and operational limits](docs/architecture.md) for coordinate mapping, the shared record schema and revision checks.

## Measured evaluation

**Synthetic benchmark results** · 48 cases across 84 single-page documents. The held-out split contains 21 documents from three layout families, with 38 eligible result tuples.

| Method | Exact held-out tuples |
| --- | ---: |
| Native text only | 2/38 |
| Browser Tesseract | 15/38 |
| Python RapidOCR one-pass | 9/38 |
| Bounded rereading | 9/38 |

For an exact match, the issuer, sample ID, site and collection date must agree, along with the analyte and its reporting basis, qualifier, exact numeric value or range, and original unit. A missed row loses the entire match. The primary score excludes known blank and hidden values.

The browser and Python readers use native text first. The one-pass Python reader runs RapidOCR on pages that need OCR. Bounded rereading allows up to two targeted crops for a second look at uncertain text.

**Where the system failed**

- The browser reader matched **0/12** tuples on Hindi-labelled forms. The browser’s sample matcher made one incorrect same-sample proposal among nine evaluated pairs.
- Bounded rereading left the Python result at **9/38**. The extra OCR attempts produced no gain in exact matches.
- Even the highest count was **15/38**. Human verification remains essential. These figures measure synthetic extraction only. Review time savings and accuracy on real laboratory reports remain unmeasured.

[Evaluation & evidence](https://neertrace.vercel.app/evidence) · [Benchmark methodology](docs/benchmark.md) · [Committed evidence manifest](evidence/claims.json)

<details>
<summary>Recorded run and source revision</summary>

<!-- results -->
**Measured on synthetic documents** · 48 synthetic cases · 84 single-page documents · 21 held-out documents · 3 held-out layouts. local CPU run `16342ab64f79-4fb3ab51` at `6faaac065f`. One pass achieved 9 / 38 exact tuples (23.7%). Matched comparison · browser 15 / 38, native 2 / 38, one-pass 9 / 38, reread 9 / 38, rules 9 / 38. VLM not run · GEMINI not run. See [claims](evidence/claims.json). Pilot workflow and export package prepared; partner validation pending.

[Open the verified application](https://neertrace.vercel.app)
<!-- /results -->

</details>

## Engineering decisions

- **Read native text first.** A usable text layer preserves printed characters and positions without a second recognition pass. A stale text layer can still be wrong, so the page stays visible.
- **Leave uncertainty visible.** A recognizer can read a number confidently from the wrong row. Ambiguous dates and unresolved values need a reviewer. OCR confidence never authorizes a decision.
- **Keep observations separate.** A follow-up adds evidence to a case without overwriting an earlier reading. Source references, revisions and reasons let another reviewer reconstruct the decision.
- **Support intermittent connectivity.** Cached OCR lets a reviewer read documents offline on a prepared device. The core workflow runs locally without external AI APIs or cloud credentials.

## Technology stack

| Component | Implementation |
| --- | --- |
| Web application | React, TypeScript and Vite, deployed as a static site on Vercel |
| Browser reader | PDF.js, Tesseract.js, a web worker and optional IndexedDB drafts |
| Local service | Python, FastAPI, SQLite, PDFium via pypdfium2, optional RapidOCR with ONNX Runtime on CPU |
| Record validation | Pydantic, JSON Schema and Ajv with shared conformance cases |
| Automated checks | TypeScript tests, pytest, Playwright and [GitHub Actions](.github/workflows/check.yml) |
| Optional experiments | [Kaggle notebook](notebooks/neertrace_kaggle.ipynb) for separate model comparisons |

## Local setup

Use Node.js **22.x** (22.14 or later) and **npm 10.9.2**. Run commands from the repository root. On Windows, `npm.cmd` also works when PowerShell restricts npm scripts.

### Browser app

```sh
npm run setup -- --web
npm run dev
```

Open the local URL printed by Vite. To build the production site, run the following in a separate terminal.

```sh
npm run build
```

For offline use, open the production build over HTTPS or loopback while online. Under **Settings → Offline preparation**, choose **Prepare English**. For experimental Hindi OCR, also choose **Include Hindi** and select the bilingual OCR language. Check readiness before disconnecting. Browser storage eviction can remove cached assets.

### Private service with CPU OCR

Install **Python 3.12** as well. For the local service, use the full setup below. Plain `npm run setup` omits the optional OCR engine and supports native text and manual review.

```sh
npm run setup -- --ocr
npm run build
npm run local -- create
npm run local
```

Choose `approver` at the account prompt for a single operator. Sign in at `http://127.0.0.1:8130`. Keep the service on loopback and protect its local database with a restricted OS account and disk encryption.

## Reproducibility

The [standard protocol](configs/protocol.json) fixes seed `41709` and selects four cases from each of 12 layout families. Six families are used for development, three for calibration and three for testing. Related pages stay together. The reader receives only document bytes, with [reference labels](data/benchmark/standard.json) kept separate.

The [measurement protocol](docs/benchmark.md) describes the matched inputs, scoring and exclusions. The [evidence manifest](evidence/claims.json) records the evaluated revision and aggregate results. The guided example is separate from the benchmark.

The [Kaggle runbook](docs/KAGGLE_RUNBOOK.md) covers optional experiments. No GPU model comparison has been completed. The live demo requires neither Kaggle nor a GPU.

## Responsible AI and limitations

**NeerTrace is a research prototype for document review. It is not a certified water-safety tool.** It makes no autonomous safety decisions and provides no treatment advice.

- Check every field and look for omitted rows. OCR can lose a comparator, shift a result into another column or confuse sample IDs. A highlighted region shows what the reader used.
- Keep a missing value, a measured zero, “not detected” and “below detection limit” distinct. Preserve the printed qualifier and any stated limit. Never infer a detection limit from a blank.
- Keep real patient, household and precise location data out of the public demo. Any private study requires permission, informed consent where applicable, data minimization and an agreed retention policy.
- Field validation is pending. No NGO pilot has taken place. There is no deployed authority integration or government endorsement.

## Planned next steps

1. Arrange a permission-cleared [shadow pilot](docs/pilot/README.md) with an NGO or campus laboratory.
2. Review correction, escalation and handoff decisions with laboratory staff.
3. Evaluate unseen templates using independently annotated documents.
4. Map fields with a receiving team and assess authorization requirements for integration.
5. Improve OCR on difficult forms and reduce incorrect links across documents.

## Author and acknowledgements

**Gaurav Singh** · IIT (BHU) Varanasi · Solo developer under **outlier**

[Portfolio](https://gauravsrc.netlify.app/) · [GitHub](https://github.com/GauravSRC)

NeerTrace uses open-source document readers and OCR engines. See [research, dependencies and licenses](docs/research-and-positioning.md) for attribution.

[Demo narration](docs/demo.md) · [Build ledger](docs/STATUS.md) · [Owner checklist](docs/MANUAL_STEPS.md)
