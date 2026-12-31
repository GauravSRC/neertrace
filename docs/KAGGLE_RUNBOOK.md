# Optional Kaggle comparison

The local CPU submission can stand alone. This experiment adds a bounded GPU challenger when compatible. Use your own verified output. No default secrets, dataset uploads, billing or external accounts beyond Kaggle and public GitHub access.

1. From the clean published checkout run `npm run kaggle:prepare`. The command writes the full HEAD SHA to artifacts/kaggle_config.py and a ready-to-import copy at artifacts/neertrace_kaggle.ipynb. The editable template is notebooks/neertrace_kaggle.ipynb. Check that HEAD has been pushed first.
2. In Kaggle Code choose New Notebook. Use File → Import Notebook or Upload Notebook and select the ready copy. Confirm REPO_REF contains the printed 40-character commit. With the template paste that SHA inside the empty quotes. Do not use main. The notebook checks out that exact revision.
3. In session options or settings choose an available GPU accelerator and enable Internet. If GPU is unavailable, the CPU comparison can still run. The 120-minute budget is chosen by the notebook and does not imply a free quota. UI wording varies. The public docs did not expose the authenticated editor for direct verification.
4. Leave RUN_PROFILE as standard, RUN_DOCUMENT_VLM true, RUN_GEMINI false and RESUME empty. For the optional provider only, review its terms, add GEMINI_API_KEY in Add-ons → Secrets and allow access for this notebook. Only enable with confirmed eligible quota and explicitly permitted synthetic data. No notebooks or logs should print the key.
5. Save Version → Save & Run All. Check the log for the exact source hash, dependency smoke, engine list and final counts. Optional incompatibilities are reported. A skipped GPU produces no GPU measurement. Standard selects 48 whole bundles before inference. Only 12 are held out. A small result is descriptive.
6. Under the completed version's Output, download /kaggle/working/neertrace_artifacts.zip directly. Avoid a wrapper ZIP containing the whole working directory. Keep the original archive. Put a copy in incoming/neertrace_artifacts.zip in this checkout. If the baseline was interrupted, RESUME may point to an earlier trusted bundle mounted as a private notebook input with the same source, plan and engine configuration. Only completed predictions are reused. An abrupt kernel shutdown can lose local checkpoints. A partial baseline cannot be promoted.
7. In the repository run the command below. It validates the ZIP, recomputes metrics, selects that specific run and regenerates the app evidence, summary, README and PDFs.

```
npm run finalize -- --bundle "./incoming/neertrace_artifacts.zip" --demo-url "https://neertrace.vercel.app" --commit --push
```

Without --commit it only generates files. Without --push the commit stays local. Use --dry-run for validation alone. Add --video-url with a direct public short-video link after manual upload. A re-import with identical options reuses verified outputs. The raw archive remains ignored. A changed measurement source requires a compatible rerun. The original source SHA stays separate from the later publication commit. The command prints both. Publication to GitHub does not automatically redeploy this Vercel project. Use the deployment step in MANUAL_STEPS.md after a changed evidence commit.

The notebook uses the existing Python interpreter. It does not aggregate multiple GPU memories or install a replacement PyTorch stack intentionally. The installed stack, package resolver, Internet and model access still determine compatibility. There is no claim of a tested Kaggle GPU session.
