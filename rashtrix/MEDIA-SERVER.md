# Media server — setup (the last piece for live bulletins to reach viewers)

Rashtrix mixes live bulletins in the browser (PCR, studio, cameras, guests). To send that mixed
picture out to the **public** at scale, the operator's OBS pushes it to a small free **media server**
(MediaMTX) on an **Oracle Cloud Always Free** VM, which republishes it as **HLS** that viewers'
browsers play — fronted by a **Cloudflare Tunnel** so there are no inbound ports and it's HTTPS
everywhere. The 24×7 automated channel does not need this; only live bulletins do.

```
 studio / cameras / guests ─▶ PCR (browser mix) ─▶ OBS ──RTMP──▶  MediaMTX (this VM)
                                                                      │ HLS
                                                 Cloudflare Tunnel ◀──┘
                                                        │ https
                                                        ▼
                                              viewers' browsers / the app
```

Everything here is free. You do the parts that need your accounts (create the VM, the Cloudflare
login); the repo's `server/` folder does the rest. Budget ~20 minutes.

---

## 1. Create the VM (Oracle Cloud console — only you can)

1. Sign in at <https://cloud.oracle.com> (free tier is fine; no card charge on Always Free shapes).
2. **Compute → Instances → Create instance.**
   - **Image:** Canonical Ubuntu 24.04 (or 22.04).
   - **Shape:** **Ampere (Arm) VM.Standard.A1.Flex** — Always Free covers up to 4 OCPU / 24 GB. Give
     it **2 OCPU / 12 GB** (plenty for MediaMTX + fan-out). *(If A1 capacity is unavailable in your
     region, the AMD `VM.Standard.E2.1.Micro` works for one or two streams.)*
   - **SSH keys:** upload or generate a key pair — you'll SSH in with it.
3. Create it, and note the instance's **Public IP address**.

## 2. Copy the setup files to the VM and run them

From your machine, in a checkout of this repo (the `server/` folder):

```bash
scp -r server ubuntu@<VM-PUBLIC-IP>:~/rashtrix-server
ssh ubuntu@<VM-PUBLIC-IP>
cd ~/rashtrix-server && chmod +x setup.sh && ./setup.sh
```

`setup.sh` installs MediaMTX + cloudflared, runs MediaMTX as a service, and opens the OS firewall
for ingest. It then prints the two manual steps below.

## 3. Open the ingest ports in the Oracle security list (console — only you can)

The OS firewall alone isn't enough on Oracle; also open the VM's subnet security list:

**Networking → Virtual Cloud Networks → your VCN → Security Lists → default → Add Ingress Rules:**

| Source CIDR | Protocol | Dest port | For |
|-------------|----------|-----------|-----|
| `0.0.0.0/0` | TCP | **1935** | RTMP contribution (OBS → server) |
| `0.0.0.0/0` | UDP | **8890** | SRT contribution (optional) |
| `0.0.0.0/0` | UDP | **8189** | WebRTC/WHEP media (only if you turn WHEP on) |

Public **playout (HLS)** needs **no** ingress rule — it leaves over the Cloudflare Tunnel.
RTMP/SRT are protected by the publish password (step 5), not by being closed.

## 4. Link the Cloudflare Tunnel (on the VM)

Your account already owns `rashtrix.live`, so this just claims `ingest.rashtrix.live`:

```bash
cloudflared tunnel login                     # opens a link; approve rashtrix.live in your browser
cloudflared tunnel create rashtrix-ingest    # prints a TUNNEL UUID — copy it
sudo mkdir -p /etc/cloudflared
sudo cp ~/rashtrix-server/cloudflared-config.yml /etc/cloudflared/config.yml
sudo sed -i "s/<TUNNEL_UUID>/PASTE-THE-UUID/g" /etc/cloudflared/config.yml
cloudflared tunnel route dns rashtrix-ingest ingest.rashtrix.live
sudo cloudflared service install
sudo systemctl enable --now cloudflared
```

Check: `curl -I https://ingest.rashtrix.live/` should answer (404 until a stream is live is fine —
it means the tunnel is up). The `ingest.rashtrix.live` DNS record is created automatically by the
`route dns` command; I verified the zone is active and that name is free.

## 5. Set the publish password

```bash
sudo nano /opt/mediamtx/mediamtx.yml      # change CHANGE_ME_publish_password
sudo systemctl restart mediamtx
```

---

## 6. Push the bulletin from OBS

On the operator's streaming machine, OBS captures the Rashtrix output page
(`https://rashtrix.live/onair.html?ch=h` or the full-frame `tv.html?ch=h&key=…`), then:

**Settings → Stream → Service: Custom**
- **Server:** `rtmp://<VM-PUBLIC-IP>:1935/program`
- **Stream key:** `program?user=rashtrix&pass=<your publish password>`
- Output: 1080p, ~6 Mbps, keyframe interval 2s. **Start Streaming.**

## 7. Bring it into Rashtrix (PCR)

In the PCR → **Live inputs** → add:
- **Kind:** `HLS stream (.m3u8)`
- **URL:** `https://ingest.rashtrix.live/program/index.m3u8`
- **Name:** e.g. `Studio bulletin`

Click it into **PREVIEW**, check it, then **TAKE**. It's now on air and every viewer's player shows
the live bulletin. Add `?...whep` as a WebRTC input instead if you enabled WHEP (lower latency).

---

## Which input, when

| You have… | Push to | Add in Rashtrix as |
|-----------|---------|--------------------|
| OBS mix of the studio | `rtmp://<IP>:1935/program` | HLS `…/program/index.m3u8` |
| A reporter's SRT feed | `srt://<IP>:8890?streamid=publish:field1:rashtrix:<pass>` | HLS `…/field1/index.m3u8` |
| An RTSP/IP camera | add a `cam1:` path in `mediamtx.yml` | HLS `…/cam1/index.m3u8` |

See `INGEST-AND-SIMULCAST.md` for NDI, IP-camera PTZ, and multi-platform simulcast (one push → many
platforms) via the same server.

## Health & cost

- `sudo systemctl status mediamtx cloudflared` — both should be `active (running)`.
- `journalctl -u mediamtx -f` — live logs (publishers connecting, readers watching).
- Always Free A1 has no time limit; watch only the **10 TB/month egress** free allowance — the
  Cloudflare Tunnel serving HLS counts against the VM's egress, so for a big audience consider
  Cloudflare caching in front, or the paid Cloudflare Stream Live shortcut (never required).

## What I could and couldn't do from here

I prepared everything in `server/` and verified `rashtrix.live` is active in your Cloudflare account
with `ingest.rashtrix.live` free. I can't create the Oracle VM, SSH to it, or approve the Cloudflare
tunnel login — those need your Oracle and Cloudflare sign-ins, so they're steps 1, 3 and 4 above.
