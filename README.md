# ilmazsyed.calibrex.org

The personal site of Ilmaz Syed. This branch (`portfolio`) is separate from `main` and `rashtrix`: a push here deploys only the `ilmazsyed-portfolio` Worker.

- `public/`: the page, the presentation (`deck.html`) and the PDF made from it
- `public/world.js`: the 3D world behind the page (WebGL)
- `src/fit.js`: every sentence the role match may use. The AI only chooses from it
- `src/facts.js`: everything the AI guide may say. Edit it when a fact changes, along with `index.html` and `deck.html`
- `src/worker.js`: live answers (Workers AI), limited per visitor and per day (`DAILY_ANSWERS` in `wrangler.jsonc`). Questions are not stored
- `voice/`: what the recorded answers say. A change here records them again (GitHub Action) onto the branch `portfolio-voice`; check them, then copy the MP3s and `lines.json` to `public/voice/`. The voice is an AI version of Ilmaz Syed's, made from his sample with his consent, and the site says so
- "Talk to me" (`public/call.js`, `public/core.js`, `public/voice.js`, `src/call.js`): a five-minute voice conversation. The visitor's speech becomes text (Workers AI), the AI picks one or two of the recorded lines, and the light inside the portrait speaks them (no lip movement, by the owner's choice). `voice.js` is the only sound path on the site, so volume stays constant; keep the browser's own echo and gain processing off, because it ducks the voice on phones. If the portrait changes size, update `tools/light.py` and `core.js`. It can only say recorded lines, and refuses any talk of money before the AI is asked. After changing lines: record, copy the MP3s to `public/voice/`, then `node tools/lines.mjs`. Limits: `DAILY_CALLS`, twelve an hour per visitor
- `tools/`: `node tools/serve.mjs` previews on port 8787; `python3 tools/pdf.py` then rebuilds the PDF and share image

Do not add photos with soldiers' faces or name tags visible.
- His own recorded words: "Hello", "Ilmaz Syed", "Rashtrix" and "Calibrex" in the lines `hello`, `hi`, `call-hello`, `intro`, `summary`, `products` and `achievement` are cut from a recording he keeps private. Do not re-record those lines with `voice/make.py`, and never add that recording to this public repository.
- The illusions are in `public/scenes.js`: the portrait of glass, the endless zoom, the impossible staircase, the 1,129 lights (one per 100,000 views: change `N` if the number changes) and the ring. Each has a plain version for visitors who ask for less motion.
- Pictures carry `?v=4`; raise it in `index.html`, `style.css` and `core.js` when a picture changes, or phones keep the old one.
- The endless zoom is `public/portal.js`; each photo needs a depth map, `public/img/depth-*.webp`. Browsers that cannot draw it get a simpler version from `scenes.js`.
- Search and AI discovery: `node tools/pages.mjs` builds the profile, hiring, answers, Bengali and Hindi pages, the head of the home page, `sitemap.xml`, `robots.txt`, `llms.txt` and `llms-full.txt`. Run it after changing `src/facts.js` or `voice/lines.json`. A changed sitemap pings IndexNow.
- Conversations: every one starts with a fresh sound engine (`renew()` in `voice.js`), because an iPhone can freeze the old one once the microphone closes. The microphone is always closed before the engine is replaced. If sound or listening stops mid-call, both are rebuilt and the sentence carries on.
- **Before every commit: `node tools/stamp.mjs`.** It gives scripts and styles a new address for each release. The domain keeps them in browsers for 4 hours, so skipping this can mix old and new files and break the page.
