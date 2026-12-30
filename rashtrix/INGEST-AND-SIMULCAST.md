# Hardware / IP / SRT ingest, and multi‑platform simulcast

Rashtrix runs in the browser, so every live source is played by a browser and every output is a
browser page. That covers most of what a newsroom needs with nothing to install. A few things —
NDI, RTSP/IP cameras, SRT contribution feeds, and pushing one output to several platforms at once —
need a small free helper on one machine on the newsroom's side. This note is that recipe. All of
it is free and open‑source; the only paid option is noted at the end and is never required.

## 1. What is already native (nothing to install)

Added in the control‑room build, usable today:

- **Phones, laptops, USB webcams, and pro cameras through a USB capture dongle** — the PCR's
  **📷 Add camera** button makes a link; open it on the device's browser and it joins as a source.
  See `CAMERA.md` / the camera route (`camera.html`).
- **Browser PTZ** — pan/tilt/zoom for any camera whose driver exposes it (most USB PTZ cams), from
  the PCR gallery, no extra software.
- **YouTube, Facebook Live, HLS, and WebRTC (WHEP)** feeds — add them as **Live inputs** in the PCR
  (`KIND_LABEL`: YouTube, Facebook live, HLS, WebRTC). Anything that can be turned into an **HLS URL**
  or a **WHEP URL** becomes a source.

So the bridge's whole job below is: take NDI / RTSP / SRT, and hand Rashtrix an **HLS or WHEP URL**.

## 2. The bridge: MediaMTX (free, one small binary)

[MediaMTX](https://github.com/bluenviron/mediamtx) ingests RTSP, RTMP, SRT and WebRTC and
**re‑publishes the same stream as HLS and as WebRTC/WHEP** — exactly the two kinds Rashtrix ingests.
Run it on any always‑on machine on the newsroom side (a mini‑PC, a NUC, a spare laptop).

> **Reachability.** Rashtrix plays inputs *in the browser*, so an HLS/WHEP URL must be reachable by
> every browser that shows it — the PCR, the broadcast output, and, once a source is on air, the
> public. On a studio LAN that means exposing the bridge with a free **Cloudflare Tunnel**
> (`cloudflared`), since the account is already on Cloudflare: point a hostname such as
> `ingest.rashtrix.live` at the MediaMTX HLS port. Do **not** put a bare LAN IP into a Live input.

### 2a. IP camera / RTSP → HLS input

`mediamtx.yml`:

```yaml
paths:
  cam1:
    source: rtsp://admin:PASSWORD@192.168.1.50:554/Streaming/Channels/101
    sourceOnDemand: yes
```

Run `./mediamtx`. The camera is now at:

- HLS:  `https://ingest.rashtrix.live/cam1/index.m3u8`  → add as a **Live input, kind HLS**
- WHEP: `https://ingest.rashtrix.live/cam1/whep`        → add as a **Live input, kind WebRTC** (lower latency)

Prefer **WHEP** for anything interactive (interviews) — it is sub‑second; HLS adds a few seconds but
is rock‑solid for playout.

### 2b. SRT contribution feed (a reporter in the field) → input

MediaMTX ingests SRT natively. The field encoder (OBS, vMix, a hardware SRT encoder, or
`ffmpeg`) pushes to:

```
srt://ingest.rashtrix.live:8890?streamid=publish:field1
```

and Rashtrix reads `https://ingest.rashtrix.live/field1/index.m3u8` (HLS) or `.../field1/whep`.

### 2c. NDI → input

MediaMTX does not read NDI directly. Convert NDI to SRT/RTMP once, then let MediaMTX republish it.
Either use **OBS** with the free **DistroAV / obs‑ndi** plugin (add the NDI source, then *Start
Streaming* to `rtmp://ingest.rashtrix.live:1935/ndi1`), or `ffmpeg` with the NDI input. MediaMTX then
serves `https://ingest.rashtrix.live/ndi1/index.m3u8` as a Live input.

### 2d. IP‑camera PTZ (ONVIF / VISCA)

Browser PTZ (native, already built) drives **USB** PTZ cameras. **IP** PTZ cameras move over ONVIF or
VISCA‑over‑IP, which a browser cannot speak directly. Options, cheapest first: use the camera
vendor's own web panel in a second tab; or run a tiny ONVIF relay on the bridge machine (e.g.
`node-onvif`) exposing simple HTTP move calls — a candidate for a future native "IP PTZ" panel if
the newsroom standardises on one camera. Not required for the camera to appear as a source; only for
remote movement.

## 3. Multi‑platform simulcast (YouTube + Facebook + X + …)

The broadcast output is a browser page (`onair.html`, or `multiview.html` for the multiview feed).
OBS on the streaming machine captures that page and pushes it out. To reach several platforms at once,
pick one:

### 3a. OBS, multiple outputs (simplest)

Install the free **obs‑multi‑rtmp** plugin. Add one target per platform (each platform gives an RTMP
URL + stream key). One capture of the Rashtrix output → YouTube, Facebook, X, etc., in parallel. Keep
the bitrate within the weakest platform's limit (≈6 Mbps for 1080p is safe everywhere).

### 3b. MediaMTX fan‑out (no second machine; good for 24×7)

Push the output **once** into MediaMTX and let it copy the stream to every platform. In `mediamtx.yml`:

```yaml
paths:
  program:
    # OBS/streaming machine pushes the Rashtrix output here once:
    #   rtmp://ingest.rashtrix.live:1935/program
    runOnReady: >
      ffmpeg -re -i rtmp://localhost:1935/program
        -c copy -f flv rtmp://a.rtmp.youtube.com/live2/YT_KEY
        -c copy -f flv rtmps://live-api-s.facebook.com:443/rtmp/FB_KEY
        -c copy -f flv rtmp://ingest.x.com/live/X_KEY
    runOnReadyRestart: yes
```

`-c copy` means no re‑encoding, so one modest machine fans out to many platforms. Stream keys are
secrets: keep `mediamtx.yml` readable only by the operator; never commit keys.

### 3c. Paid alternative (optional, never required)

**Cloudflare Stream Live** can take one RTMP push and restream to multiple RTMP targets as a managed
service (no bridge machine to babysit). It is a paid add‑on; only reach for it if running the free
bridge becomes a chore. Everything above stays free.

## 4. Quick chooser

| You have…                                   | Do this                                                  | Appears in Rashtrix as |
|---------------------------------------------|----------------------------------------------------------|------------------------|
| A phone / laptop / USB webcam / USB capture | **📷 Add camera** (native)                                | Camera source          |
| A YouTube / Facebook live URL               | Add a **Live input** (native)                            | YouTube / Facebook     |
| An RTSP / IP camera                         | MediaMTX path → HLS/WHEP (§2a)                            | Live input (HLS/WebRTC)|
| An SRT field feed                           | Push to MediaMTX SRT → HLS/WHEP (§2b)                     | Live input (HLS/WebRTC)|
| An NDI source                               | OBS/ffmpeg NDI→RTMP→MediaMTX → HLS/WHEP (§2c)             | Live input (HLS/WebRTC)|
| A need to simulcast to many platforms       | obs‑multi‑rtmp (§3a) or MediaMTX fan‑out (§3b)            | — (output side)        |

Everything here is free and open‑source. The bridge machine and OBS live on the newsroom side; the
Rashtrix Worker and D1 are untouched.
