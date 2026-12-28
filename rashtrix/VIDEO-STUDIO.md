# The Video Studio

`/vstudio.html` in the control room. An editor uploads a voiceover, its script and photographs; the
desk builds a cut-paper film (explainer or interview), in 9:16, 16:9 or both, with captions, music and the full logo.
Everything is made in the editor's browser, so there is no render server and no cost.

## How it works

| File | Does |
| --- | --- |
| `src/vsalign.js` | Matches each word of the script to the voice by pauses and syllables (no speech recognition). Says at which line a voiceover stops early |
| `src/vsboard.js` | The storyboard: `autoBoard` by rule, `cleanBoard` makes any storyboard safe |
| `src/vsfilm.js` | Draws the film; every frame depends only on the time. All scene kinds are in `SCENES`; `R` holds the 9:16 layouts, `RW` the 16:9 ones (a new kind needs both) |
| `src/vssound.js` | Levels the voice, adds synthesised music (lowered under speech) and effects |
| `src/vsfile.js` | Encodes the file in the browser: MP4 where H.264 and AAC exist, else WebM |
| `src/vstudio.js` | `/api/admin/vstudio`: projects, the free model's storyboard and subtitles, approval |
| `src/vstudiodesk.js` | The desk |

`vsalign`, `vsboard`, `vsfilm`, `vssound` and `vsfile` know no brand: name, logo and closing line are
passed in (`BRAND` in the desk). They can be copied unchanged to Raisina Wire and Calibrex OnAir.

## Rules

- Nothing is made before an editor ticks that the facts and the photographs' rights are checked, and
  every photograph has a credit. Any change to words or pictures takes the approval back.
- Labels come only from the script. The engine never adds a claim of its own ("exclusive", say).
- Free tiers only: Gemini (`GEMINI_API_KEY`) for the storyboard and subtitles, Workers AI for a draft
  script. The desk works without either.

## Next

1. Try a real job on the newsroom's computers (Chrome or Edge) and check the MP4 on Facebook and YouTube.
2. Raisina Wire: the same files, its own `BRAND`, the migration under its own number.
3. Calibrex OnAir: brand from `src/site/`, a `videoStudio` switch in `site.features`, interface text in
   `bn.js` and `hi.js`.
