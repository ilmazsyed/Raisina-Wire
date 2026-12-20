# Raisina TV AI anchors (live channel only)

**Voice only since December 2026** (the editor's call). Tara and Kabir speak in AI4Bharat's Indic Parler-TTS
Indian English voices (Apache-2.0): Tara as "Mary", Kabir as "Thoma" (`pt:` voices in `src/anchors.js`,
`video/voices/parler_voice.py`), recorded on GitHub's free runners; the Actions need the repository
secret `HF_TOKEN` (a Hugging Face read token whose account accepted the model's terms). Workflow
"Anchor voice sample" makes a sample. `ON_CAMERA` in `src/anchors.js` is false, so the
anchors are heard over the voice card and never seen; no face, resting loop or lip sync is shown or made.
Everything below about faces applies again only if it is set back to true.

Sources for the AI anchors who present on Raisina TV live (never inside explainer videos).
Not served by the site: nothing here is under `public/`.

| Name | Role | Portrait | Look |
|---|---|---|---|
| Tara | AI Live Anchor | `sources/tara.png` | long wavy hair, black blazer, blush top |
| Kabir | AI Live Anchor | `sources/kabir.png` | slicked hair, navy suit, maroon tie |
| Bharti | AI Live Anchor | `sources/bharti.png` | maroon and gold silk saree, pearl earrings |
| Vikram | AI Live Anchor | `sources/vikram.png` | glasses, navy suit, red tie |
| Ilmaz Syed | Editor (real person, consented) | `sources/ilmaz-studio.png`, `sources/ilmaz-photo.png` | grey suit, studio set |

Names of the four AI anchors are working names. Voices: Kokoro (as in the explainers), Indian-British
blends — women `hf_beta:0.6+bf_isabella:0.4`, men and Ilmaz `hm_omega:0.55+bm_george:0.45` (each
anchor to get a distinct blend).

The four AI anchors are fictional; Ilmaz Syed gave his consent to the use of his photo and voice. Every
anchor carries an on-screen "AI" label.

## On the channel

- **Who is on:** two AI anchors are on air, Tara and Kabir (one woman, one man). They take 3-hour
  shifts in turn (`ROTA` in `src/anchors.js`). Bharti and Vikram are off air: their faces and old
  recordings are kept, but nothing new is recorded for them until the editor adds them back. Explainers made from a story Ilmaz Syed wrote are his Editor's
  Pick, and he introduces them.
- **Intros:** each explainer's 25–30 second intro (65–80 words: `cam` hook, `vo` voice-over, `out`
  hand-off) lives in `src/tv-intros.js`, keyed by the video file. Add one there whenever a new
  explainer is made; an explainer without one simply plays.
- **Short lines** (News Update, an hourly bulletin line, Breaking Headlines, break-ins, live cuts)
  are fixed in `src/anchors.js`.
- **Voices:** Kokoro, the voice engine the explainers use, recorded offline (no Google voice). Tara
  has the explainers' Indian-British narrator voice, `hf_beta:0.6+bf_isabella:0.4`. The other
  anchors have their own blends, set in `src/anchors.js`. Every line an anchor can say is fixed
  text, recorded to `public/anchors/voice/` by `node video/anchor-voices.mjs` (run it after
  adding or editing an intro, or adding an anchor; it also updates `src/anchor-voices.js`). A
  line without a recording shows as a caption. Lines whose words change are said in a fixed form,
  with the words on screen: "Breaking news. Here is what we know." over the breaking story, and
  "We're bringing you live visuals now." over the live input's caption.
- **Live reads:** the breaking story and the live caption are also read in full, in the same voice
  ("Breaking news. {line}", "We're bringing you live visuals of {caption}"). Kokoro can't run on the
  live site, so these are recorded in the editor's browser: whenever the control room's Raisina TV
  page is open, it records any line the channel is waiting for (breaking lines on air, the last
  break-in headline, every live input) and uploads it to D1 (`src/anchorrecord.js`). The first
  time, the browser downloads the voice model, about 90 MB, from Hugging Face. Until a read is
  recorded, Tara says the fixed line above. The blended voice the browser uses is
  `public/anchors/<key>-voice.bin` (the same blend as the recordings).
- **Who is ready:** only anchors listed in `READY` in `src/anchors.js` go on air. For now that is
  Tara and Kabir. Live reads run in 3-hour shifts (`ROTA` and `onDuty` in `src/anchors.js`); a shift
  whose anchor isn't ready yet falls to the next ready anchor. Tara introduces Ilmaz's Editor's Picks
  as "Today's Editor's Pick". To add an anchor, render their faces (below), put the files in `public/anchors/`, and add
  their key to `READY`.
- **Off switch:** control room → Raisina TV → Between videos → AI anchors.

## Faces (`public/anchors/`)

`<key>.jpg` (still), `<key>-talk.mp4` (talking loop) and `<key>-idle.mp4` (blinks, mouth closed)
for `tara`, `kabir`, `bharti`, `vikram`, `ilmaz`. Made offline with SadTalker (CPU, `--still
--preprocess full --enhancer gfpgan`) from the portraits in `sources/`: the talking loop is driven by a
few seconds of speech, the idle loop by near-silence. Each render becomes a silent loop that plays
forwards then backwards, 720 px tall. The talking loop's lips are approximate.

**Lip sync that can't drift.** The anchor says a line on camera (full screen or in the side window)
only with a lip-synced clip that carries the line's own recording as its sound and passed a SyncNet
check. The browser plays that one file, so her mouth and her voice run on one clock. A line without
such a clip is heard over a **voice card** (sound bars over the studio, her name strap, the words on
screen), never over her face; the same happens if a clip fails to start, or if a phone stops drawing
its pictures while the sound runs on (`src/tvanchor.js`). The talking loop (`<key>-talk.mp4`) is no
longer used. The older silent clips (`public/anchors/lips/`, and "lip:<id>" rows in D1) are not used
either: their mouth ran about 80 ms ahead of the voice and stopped 0.1-0.2 s before it.

## On screen
- **Aston:** when the anchor is on camera, a broadcast lower third wipes in, holds and wipes out:
  "Tara, Raisina Wire" over "News Anchor (AI)" (roles in `src/anchors.js`).
- **Voice-over pictures:** four per explainer, one after another with a Raisina Wire wipe (crimson
  then navy). They are the explainer script's own photos, made up to four with stills from the film
  (above its captions), in `public/anchors/vo/`. Run `python3 video/anchor_vo_pics.py` after adding
  an intro for a new explainer; it also writes `src/tv-intro-pics.js`.

## Intros: chosen anchor, on camera or voice only
Each explainer's intro in `src/tv-intros.js` names its `anchor` and its `intro` type, chosen by the
editor for that explainer (nothing is made for the other anchors):
- `"voice"`: all three parts are read over the explainer's pictures; no anchor on screen, no
  self-introduction, no narrator card.
- `"cam"`: on camera (hook, voice-over, hand-off) once the anchor's face is ready (READY) and both
  on-camera lines have lip-synced clips. Until then it plays as `"voice"`, so a new explainer can go
  on air straight away.

**Lip sync, automatic.** The GitHub Action "Raisina TV lip sync" (`.github/workflows/anchor-lips.yml`,
every 15 minutes and on demand) asks the site which lines need a clip
(`GET /api/admin/tv/lips-todo`: `lipLines()` in `src/anchors.js`, less those already made or failed),
and for each one (`video/lips/action.py`):
1. Wav2Lip on the anchor's resting loop (face position in `video/lips/faces.json`) with the line's
   recording, given two frames of silence in front (Wav2Lip's audio window otherwise puts the mouth
   80 ms ahead of the sound) and 0.6 s after (so the picture runs past the last word, mouth closed);
2. the lower face sharpened by `video/lips/sharpen.py` (full-screen lines only);
3. only the mouth and jaw taken from Wav2Lip and laid on the resting loop's own frames
   (`video/lips/compose.py`, colour-matched to the skin around them): Wav2Lip redraws the whole face
   softer and darker, which made her eyes and eyebrows jump when she began and stopped speaking.
   Above the mouth every pixel is the resting loop's;
4. the line's recording put into the clip as its sound, the clip ending 0.2 s after the last word;
5. SyncNet (`video/lips/synccheck.py`, the authors' model) measures the offset between mouth and
   voice; whole frames off are corrected by moving the sound, then it is measured again, and then
   the sound is tried 20 and 10 ms either side and the closest match kept (within 10 ms).
A clip is uploaded (`PUT /api/admin/tv/lip/<id>` with its check, kept in D1 as "lipv3:<id>"; a line's older "lipv2" clip plays until its new one is in) only at
offset 0 with a SyncNet confidence of 4 or more (the clips score 9 to 11) and a picture as long as its sound; the Worker refuses any
other. A line that can't pass is reported and waits in the control room (Raisina TV → Anchor lip
sync: every line's check, Play, Try again). Clips are served at `/api/tv/lip/<id>` with byte ranges
for iPhones. Needs the repository secret `RW_PUBLISH_TOKEN`. A new anchor's face goes in
`faces.json` when their face is made.

**Starting the Actions.** GitHub runs scheduled Actions only now and then on a quiet repository, so the
Worker's cron starts them when there is work: "Raisina TV live reads" when reads are waiting (checked
every 10 minutes) and "Raisina TV lip sync" when clips are (every 15). Needs the Worker secret
`GITHUB_DISPATCH_TOKEN`: a fine-grained GitHub token for this repository with "Actions: read and write".

## Live reads (headlines, breaking lines, live captions)
Tara reads every headline the channel shows (News Update sets, Breaking Headlines), the editor's
breaking lines and live-input captions, in her Kokoro voice. These change all the time, so the
GitHub Action **Raisina TV live reads** (`.github/workflows/live-reads.yml`, every 10 minutes and on
demand) asks the site what's waiting (`/api/admin/tv/voice-todo`), records it with
`video/live_reads.py` and uploads it (kept in D1 for four days). It needs the repository secret
`RW_PUBLISH_TOKEN`, the same value as the Worker's `PUBLISH_TOKEN`. The control room records too
while its Raisina TV page is open. A headline not yet recorded is shown on its usual timer.

## Self-introduction
"Hello and welcome to today's news updates. My name is Tara, and you're watching Raisina Wire Live."
The anchor says it before her first line when TV starts, when a new anchor takes over, and when
she's back on screen after half an hour (`hello` in `src/tv.js`, `FIXED.hello` in `src/anchors.js`).
Names are recorded as they're said ("Raisina" as "Rayseena"): `SAY` in `src/anchors.js`.

**The resting loop has no seam.** `tara-idle.mp4` and `kabir-idle.mp4` play their 5.6 seconds forward
and then backward (11.1 s), so the loop never jumps back to its first frame. Clips are made on that
same loop frame for frame, so when a clip ends the player carries the resting face on from the frame
the clip stopped at (`src/tvanchor.js`); when she starts speaking the clip blends in over 0.12 s.

DefNet uses the same two voices: the Action "DefNet anchor voices" (`.github/workflows/defnet-voices.yml`,
every 20 minutes) asks DefNet which lines it is waiting for, records them as Mary (Tara) and Thoma
(Kabir) and sends them there, signed in with GitHub's own token, so DefNet keeps no key for it. DefNet
takes them once its OnAir site has "Newsreader voices recorded by the newsroom's own GitHub Actions"
ticked with this repository named.
