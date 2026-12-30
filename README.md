# ilmazsyed.calibrex.org

The personal site of Ilmaz Syed. This branch (`portfolio`) is separate from `main` and `rashtrix`: a push here deploys only the `ilmazsyed-portfolio` Worker.

- `public/`: the page, the presentation (`deck.html`) and the PDF made from it
- `src/facts.js`: everything the AI guide may say. Edit it when a fact changes, along with `index.html` and `deck.html`
- `src/worker.js`: live answers (Workers AI), limited per visitor and per day (`DAILY_ANSWERS` in `wrangler.jsonc`). Questions are not stored
- `voice/`: what the recorded answers say. A change here records them again (GitHub Action) onto the branch `portfolio-voice`; check them, then copy the MP3s and `lines.json` to `public/voice/`. The voice is an AI version of Ilmaz Syed's, made from his sample with his consent, and the site says so
- `tools/`: `node tools/serve.mjs` previews on port 8787; `python3 tools/pdf.py` then rebuilds the PDF and share image

Do not add photos with soldiers' faces or name tags visible.
