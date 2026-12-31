# NeerTrace

Evidence-linked water-test follow-up for a coordinator reconciling field forms and laboratory reports. Built by Gaurav Singh, IIT (BHU) Varanasi, as a solo project under outlier.

[Owner checklist](docs/MANUAL_STEPS.md) · [Build ledger](docs/STATUS.md) · [Kaggle](docs/KAGGLE_RUNBOOK.md) · [Architecture and limitations](docs/architecture.md) · [Study and handoff](docs/pilot/README.md)

<!-- results -->
**Measured on synthetic documents** · 48 synthetic cases · 84 single-page documents · 21 held-out documents · 3 held-out layouts. local CPU run `16342ab64f79-4fb3ab51` at `6faaac065f`. One pass achieved 9 / 38 exact tuples (23.7%). Matched comparison · browser 15 / 38, native 2 / 38, one-pass 9 / 38, reread 9 / 38, rules 9 / 38. VLM not run · GEMINI not run. See [claims](evidence/claims.json). Pilot workflow and export package prepared; partner validation pending.

[Open the verified application](https://neertrace.vercel.app)
<!-- /results -->

## Try one record

Open the guided review. Inspect Result 2, then select Collected. The source says DD/MM/YYYY. Enter 2026-04-03 and record that reason. Approve the listed fields. Open Related samples, reject W-071, inspect and approve L-208, then use Back and approve the follow-up. Export the reviewed manifest. The concern remains open.

The public workspace has a simulated reviewer. It reads originals in your browser. A saved draft contains the source, readings and history unencrypted. Use a trusted device, avoid sensitive material and purge after use. Never rely on this prototype for a drinking-water decision.

## Local development

Use Node 22.14 or newer in 22.x, npm 10.9.2 and Python 3.12. Commands run from the repository root in PowerShell or a POSIX terminal. The Windows npm.cmd form also works with restrictive PowerShell execution settings.

```
npm run setup -- --web
npm run dev
npm run build
```

Production offline preparation requires HTTPS or loopback and a production build. For a full developer checkout with the CPU OCR profile, including submission validation, run

```
npm run setup -- --ocr
npm run demo:seed
npm run check
npm run local -- create
npm run local
```

The account prompt accepts reviewer or approver. Choose approver for a single operator. Visit http://127.0.0.1:8130 and sign in. The unauthenticated static site cannot reach this mode. Omit --ocr to install just the native/manual service and tests. Model unavailability keeps the page view. No cloud key is required.

## Reproduce

The synthetic labels are separated from page inputs. npm run benchmark:smoke generates three bundles per family. The standard cohort command is `node scripts/py.mjs -m neertrace.bench standard`. The extended `npm run benchmark:local` generates 288 bundles. Both write to artifacts/neertrace_artifacts.zip. Keep separate copies for comparison. To publish a new local standard or extended result run `npm run finalize -- --bundle ./artifacts/neertrace_artifacts.zip --local`. Publication from Kaggle is described in the runbook. `npm run submission:build` renders from verified evidence and reuses identical files. `npm run demo:record` creates the silent walkthrough.

See [research and licenses](docs/research-and-positioning.md), [the protocol](docs/benchmark.md) and [the demo narration](docs/demo.md). The application does not call an authority API.
