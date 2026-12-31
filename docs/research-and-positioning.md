# What NeerTrace contributes

31 December 2026 · implementation review, Asia/Kolkata. The entrant supplied the competition form limits and Stage 3 history. The earlier 4/5 Stage 2 response and Stage 3 selection do not score this prototype. The public January registration date does not set the final deadline.

| Existing approach | Strength | Remaining job addressed here |
| --- | --- | --- |
| Spreadsheet and OCR | Low setup cost, flexible columns, searchable text | Preserve the raw comparison sign, date ambiguity, analyte basis and link back to the reading |
| General document parsers | Recognize layout and propose structure | Check water-specific identity and preserve a human decision when a later sample appears |
| WQMIS, mWater and Akvo | Testing and remedial reports, structured field forms, approvals and workflow tasks | Reconcile pre-existing reports before a reviewed offline handoff |
| NeerTrace | A bounded evidence viewer, revision checks and an original synthetic reconciliation benchmark | Unknown issuer formats, real-world labels, partner acceptance and measured effort still need a pilot |

The contribution is the combination of these checks and the evaluation. Earlier systems demonstrate both human review and water workflows. The project makes no priority or endorsement claim.

## Source ledger

All checks below are dated 31 December 2026. Web references inform design only, with no redistribution of site content. No prior project code was copied. The owner-supplied CWC SOP, historical Saaf Water award and Akvo example were background only. No chemical limits were imported.

| Publisher and primary source | Terms or license | Finding and consequence |
| --- | --- | --- |
| [JJM WQMIS](https://ejalshakti.gov.in/WQMIS/Main/report), [mWater](https://portal.mwater.co/resource_center/workflows.html) | Reference only | Testing reports and follow-up workflows exist. Use proposed export and explicit acceptance logs. |
| [Mozilla PDF.js](https://mozilla.github.io/pdf.js/api/draft/api.js.html) | Apache-2.0 | Native items retain transforms. Render the viewport and highlight whole spans. Version in package-lock. |
| [Tesseract.js API](https://github.com/naptha/tesseract.js/blob/master/docs/api.md) and [local install](https://github.com/naptha/tesseract.js/blob/master/docs/local-installation.md) | Apache-2.0, language npm wrappers MIT and traineddata Apache-2.0 | Request blocks explicitly. Self-host LSTM, SIMD and relaxed SIMD builds and English/Hindi data. Hash every production asset. |
| [pypdfium2](https://pypdfium2.readthedocs.io/en/stable/python_api.html) | Apache-2.0 or BSD-3-Clause wrapper. PDFium BSD with bundled third-party notices | Use the bitmap position converter. Install the official wheel with its PDFium notices intact. No bundled PDFium redistribution here. |
| [RapidOCR](https://github.com/RapidAI/RapidOCR) and [PaddleOCR](https://www.paddleocr.ai/main/en/version3.x/module_usage/table_structure_recognition.html) | Apache-2.0 upstream. See installed wheel and model notices | Local PP-OCRv4 ONNX detector and recognizer as shipped. Learned rotation off. Do not cite SLANeXt structure outputs as cells. |
| [IBM Granite Docling v2](https://huggingface.co/ibm-granite/granite-docling-v2-500m) | Apache-2.0 | Public revision 5c755096c2bda47ca448794fb842f758dd959a58 resolved via Hub API. Keep DocLang tags for supported deserialization. GPU experiment pending smoke. |
| [Google model listing](https://aistudio.google.com/docs/models), [outputs](https://aistudio.google.com/docs/structured-output), [terms](https://aistudio.google.com/docs/terms) | Provider terms | Explicit stable ID. Optional synthetic token selection only. No private data, production keys or automatic decisions. |
| [Vercel Vite](https://vercel.com/docs/frameworks/frontend/vite), [Hobby](https://vercel.com/docs/plans/hobby) | Service terms | Static personal demo, limited free usage, explicit SPA paths, no billing changes. |
| [Kaggle notebook docs](https://www.kaggle.com/docs/notebooks), [CLI](https://github.com/Kaggle/kaggle-cli/blob/main/docs/kernels.md) | Service terms | No fixed GPU entitlement assumed. Interactive UI labels could not be inspected from the documentation response. |
| [Fontsource](https://fontsource.org/) | SIL OFL, see installed LICENSE files | IBM Plex Sans and Mono, Source Serif 4 and Noto Sans Devanagari self-hosted. Raster labels produced by scripts/labels.mjs from pinned font files. |

The checked-in package locks and public run record take precedence over drifting repository defaults. Original synthetic output is offered under CC0-1.0, excluding third-party fonts and software. The generated PDFs embed font subsets. ReportLab uses its permissive BSD-style license. React, Vite, FastAPI, Pydantic, Ajv and decimal.js are MIT licensed. Consult distributed packages for transitive notices before redistribution.

## Entrant fit recheck

The public users/GauravSRC/repos endpoint returned 46 repositories including the new empty NeerTrace repository. I selectively rechecked three files via the GitHub integration. This was not a complete repository audit. The following are Git blob IDs. No reuse rights were assumed.

- [LekhaGuard policy](https://github.com/GauravSRC/lekhaguard-patram/blob/main/python/lekhaguard/policy.py) · 4595657bc35689da8989d414523ca0d4675a1b25. Contradictions and insufficient calibration justify holding for review.
- [Alumnx source profile](https://github.com/GauravSRC/Alumnx-Compass/blob/main/lib/resumes/profile.ts) · 7b788860dc591b5d8d0c85d675c5b5452d2bb53a. Pair a digest with source text and retain geometry.
- [Portfolio evidence](https://github.com/GauravSRC/portfolio/blob/main/docs/content-sources.md) · 9e3eb2fca9a42ffeda1f9cb8279b80a81faae25f. Keep institutional access, model speed, accuracy and chemical claims distinct.

Industrial Chemistry, SLCR monitoring, document review and inference profiling are implementation background. No partner agreement or water chemistry prediction follows from them.
