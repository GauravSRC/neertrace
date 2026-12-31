# Owner checklist

1. Check the official Stage 4 email for the final deadline. Gaurav Singh is the individual entrant. Use outlier as the project brand.
2. Optional additional model measurement follows [KAGGLE_RUNBOOK.md](KAGGLE_RUNBOOK.md). The current CPU package needs no secret or incoming ZIP. After any new evidence commit, refresh Vercel with `npx vercel deploy --prod --yes --scope gauravsrcs-projects` from this checkout, then `node scripts/journey.mjs https://neertrace.vercel.app`. Existing Vercel CLI sign-in was available. Automatic deployment from GitHub was unavailable. The manual CLI deployment needs no integration change.
3. If pursuing a real pilot, obtain written permission and qualified reviewers before data collection. Follow [the pilot kit](pilot/README.md). Do not label the synthetic study as a partner result.
4. Upload artifacts/NeerTrace_Demo.webm manually to an unlisted or publicly viewable video destination. Use [the timestamped narration](demo.md). Verify signed-out access. Use that video URL only in the optional Demo Link field.
5. Read submission/final_summary.txt and the three PDFs in submission/upload. If evidence changed, use only the newest outputs. Paste the plain text, upload those three PDFs, add the optional video URL and personally confirm the one final submission. The web app link belongs in the summary. Do not upload the manifest, notebook, pilot examples or ZIP as additional final documents.

## Hosting reference

Repository GauravSRC/neertrace · main · project root . · Vite · Node 22.x · npm ci --no-audit --no-fund · npm run build · output apps/web/dist. No client credentials or paid add-ons. Vercel Hobby personal demo usage is subject to plan and resource limits. A minimal Netlify configuration is included as an alternative only. For private use follow the README loopback steps. No Supabase, Render or public model proxy is needed.
