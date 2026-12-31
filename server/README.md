# Rashtrix media server

This folder stands up the free **media server** that lets *live* bulletins reach viewers. It's the
relay in the middle: your OBS pushes the mixed bulletin to it once, and it hands HLS copies out to
every viewer.

```
studio / guests / cameras ─▶ PCR (browser mix) ─▶ OBS ──▶ [this media server] ──HLS──▶ viewers
```

**Only live bulletins need this.** The 24×7 automated channel (YouTube segments, clips, graphics,
e‑paper) already reaches viewers without it. Nothing breaks if it isn't set up — you just can't
broadcast a live bulletin to the public until it is. You can set it up anytime; nothing here expires.

## Set it up

Follow **[`../rashtrix/MEDIA-SERVER.md`](../rashtrix/MEDIA-SERVER.md)** — a ~20‑minute, copy‑paste
walkthrough. Do it on a laptop (one step needs a terminal to SSH into the VM, which is awkward on a
phone). If a step errors, paste the error to Claude and it'll work it through with you.

## What's in this folder

| File | What it is |
|------|------------|
| `setup.sh` | Idempotent installer — run it **on the VM**. Installs MediaMTX + cloudflared as services, opens the OS firewall. Auto‑detects Arm/AMD. |
| `mediamtx.yml` | The media server config: HLS playout, RTMP/SRT ingest, a publish password (**change it**), the `program` stream the PCR reads. WHEP is included but off. |
| `mediamtx.service` | systemd unit so MediaMTX runs on boot and restarts on failure. |
| `cloudflared-config.yml` | Cloudflare Tunnel ingress — fronts HLS on `ingest.rashtrix.live` over HTTPS, no inbound port. Replace `<TUNNEL_UUID>` during setup. |

## The short version of the flow

1. Create a free Oracle Cloud **Always Free Arm (A1)** Ubuntu VM.
2. Copy this folder to it, run `./setup.sh`.
3. Open ingest ports in the Oracle security list; link the Cloudflare Tunnel; set the publish password.
4. OBS pushes to `rtmp://<VM-IP>:1935/program`.
5. In the PCR, add `https://ingest.rashtrix.live/program/index.m3u8` as a **Live input (HLS)** and TAKE.

Secrets (the publish password, any stream keys) live only on the VM — never commit them here.
