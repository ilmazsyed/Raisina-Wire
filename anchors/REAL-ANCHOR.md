# A real person as a Raisina TV AI anchor

The four fictional anchors' faces are animated portraits, which is why they don't look fully human.
A real person's anchor is made from **their own recorded footage and voice**, once: from then on
every line the channel needs is made automatically, free, on GitHub's runners.

- **Voice:** Chatterbox (Resemble AI, MIT) speaks each line in the person's voice, from a 12 to 18
  second sample of their clean speech. The sample can copy the voice, so it is never in the site or
  this repository: it lives in the site's private store (table `anchor_refs`, migration 0057), and
  only the voice Actions read it, with the publish token.
- **Face:** MuseTalk 1.5 (Tencent Music; MIT code, weights released "for any purpose, even
  commercially", with a NOTICE asking commercial users to check with the owner of the HDTF dataset
  it was trained on) redraws only the mouth and jaw, on the person's own resting footage. Eyes,
  head movement, shoulders and light are real. Every clip still passes the SyncNet check
  (video/lips/action.py) before it can go on air.
- **On screen:** like every anchor, the lower third says "(AI)" in the role (`src/anchors.js`).

## Consent

Only the person themselves may be made into an anchor, with their **written, signed consent** that
names Raisina Wire (and any other channel that will use it), what is made (voice and face), that it
says words they didn't record, and how they can withdraw it. Keep the signed copy. Withdrawal:
remove the key from `READY`/`STAGING`, delete the voice sample (`DELETE FROM anchor_refs WHERE
anchor='<key>'`), the face files in `public/anchors/` and the clips (`DELETE FROM tts_audio WHERE
voice LIKE 'lipsv3:<key>' OR voice='line:<key>'`).

## What to record (one recording, about 3 minutes)

- **Camera:** fixed on a tripod, at eye level, 1080p or 4K, 25 or 30 fps. Chest-up framing with
  room above the head; the face about a fifth of the picture's width. Don't zoom, pan or cut.
- **Light:** even and soft on the face from the front (a window in daylight or two soft lights at
  45°), no hard shadows across the mouth, no light behind the head. Plain, steady background.
- **The person:** looks straight into the lens throughout, in what they'll wear on air. No hands
  near the face, hair clear of the mouth and chin, no glasses glare, no chewing gum.
- **First minute: silent.** Mouth gently closed, lips together, breathing through the nose. Blink
  and move the head a little as you naturally would while listening. This becomes the resting
  loop that every clip is drawn on, so it decides how real the anchor looks.
- **Next 1 to 2 minutes: talking.** Read news copy aloud at broadcast pace, in the voice you want
  on air, clearly and steadily.
- **Sound:** a quiet room with soft furnishings (no echo, fan, AC or traffic). A lapel or USB mic
  15–30 cm away is best; a phone close to the mouth will do. No music. If the camera's own sound is
  poor, record a separate clean audio file of 30–60 seconds of reading and send it too.

A YouTube link is only usable for the person's own channel, downloaded by them from YouTube Studio
(news clips with music, cuts and changing angles make a poor sample).

## Making the anchor (once)

1. `video/anchor-real/get_models.sh` (MuseTalk and its weights), then
   `MUSETALK=~/rw-musetalk/MuseTalk python video/anchor-real/onboard.py <key> recording.mp4 [--audio clean.wav]`.
   It writes `public/anchors/<key>-idle.mp4` and `<key>.jpg` (the quietest 10 s, cropped chest-up,
   forwards then backwards), the voice sample `anchor-private/<key>-ref.wav` (listen to it), and
   prints the `video/lips/faces.json` entry (`"engine": "musetalk"`). Choose other parts with
   `--idle 3-13 --voice 70-85` (seconds) if the automatic ones aren't the best.
2. Upload the voice sample to the private store: run onboard.py again with `--upload` and
   `RW_PUBLISH_TOKEN` set (or PUT the WAV to `/api/admin/tv/anchor-ref/<key>`). Never commit it.
3. In `src/anchors.js`: give the anchor `privateRef: true`, `voice: "cb:<key>"`, `was: <old voice>`
   (if they had one), `face: true`, and add the key to `STAGING`. Add the faces.json entry. The
   Actions "Raisina TV anchor voices" and "Raisina TV lip sync (real anchor)" then record and
   lip-sync every line; when they are in, move the key from `STAGING` to `READY`.

## A soft or noisy recording

A phone teleprompter app saves a heavily compressed picture, and a room without treatment leaves
hiss. Both can be improved, not undone:
- **Voice:** `--denoise <DeepFilterNet3 folder>` (DeepFilterNet, MIT/Apache-2.0) removes the noise
  before the sample is cut (for Ilmaz Syed's recording it took the background from about 20 dB
  below his speech to about 50 dB below).
- **Face:** `video/anchor-real/enhance.py` rebuilds the resting loop with the face restored by
  GFPGAN (Apache-2.0) at half strength on the full-resolution frames, then lightly denoised and
  sharpened (detail measured about twice as sharp for his loop, with no visible shimmer).
- **Not fixable from the footage:** a head cut off at the top of the frame, and eyes looking
  slightly below the lens.

## Ilmaz Syed (December 2026)

From his teleprompter recording (3 min 25 s, 1080p): the resting loop is 2:04.5 to 2:15 (mouth
closed, hands together), crop 982x1078 at 122,0, restored with enhance.py; the voice sample is
1:21 to 1:36 after DeepFilterNet. The recording and the voice sample are kept outside the
repository. He is in `STAGING`: once the voice sample is in the private store, the Actions make his
29 fixed lines and their lip sync; he goes on air (`READY`) when he says.

## Speed and where it runs

MuseTalk runs on GitHub's free runner (CPU) in "Raisina TV lip sync (real anchor)"; the slow part,
preparing the resting loop, is done once and cached. The workflow "Real anchor lip sync speed test"
measures it: on the 4-core runner (AMD EPYC) in float32, a 12-second line took 21 minutes (about
105 times its length; preparing the loop, 5 s a frame, once, and only for the first half of a forwards-then-backwards loop). Running the networks in bfloat16 (RW_MT_BF16=1) was slower on that runner, so it stays off. That is enough for the channel's
fixed lines (about 2 minutes of speech per anchor, made once) and new explainer intros, not for
minutes of on-camera reading every day. On a free GPU (Kaggle: about 30 GPU hours a week) the same script,
`video/anchor-real/musetalk_anchor.py`, runs near real time.
