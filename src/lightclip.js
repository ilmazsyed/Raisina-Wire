// A video made light for the channel before it is stored: phones film at full HD and 15–20 Mbit/s,
// more than a phone's mobile data can stream, so a byte stood black or froze on air. Each upload
// is re-encoded in this browser to at most 1280×720 at about 2.5 Mbit/s (H.264 and AAC in MP4),
// from the video playing at double speed (so an 8-second byte takes about 4 seconds). A video that
// is already light keeps the original. Where the browser cannot encode this way (an iPhone's Safari has
// no audio encoder), the video is recorded instead: played once at normal speed, drawn at 720p, its
// sound taken through Web Audio, and the two recorded as a light MP4 (WebM where MP4 cannot be
// recorded). opts.onWhy hears why a video could not be made light.
import { Muxer, ArrayBufferTarget } from "mp4-muxer";

// (some browsers give the first chunk no colour space; the MP4 needs one: the usual HD one)
const fixMeta = m => { if (m?.decoderConfig && !m.decoderConfig.colorSpace?.primaries) m = { ...m, decoderConfig: { ...m.decoderConfig, colorSpace: { primaries: "bt709", transfer: "bt709", matrix: "bt709", fullRange: false } } }; return m; };
const SR = 48000;
// Already light: at most 720 lines and 3.5 Mbit/s.
export const isLight = (bytes, secs, h = 0) => secs > 0 && bytes * 8 / secs <= 3.5e6 && (!h || h <= 720);
// Ready to stream as it is: an MP4 (not a QuickTime .mov) whose index (moov) comes before the
// picture (mdat), in H.264 (never HEVC, which most browsers cannot play) with AAC or no sound.
// A light file that fails this (a phone's .mov, HEVC, the index at the end, so a player must
// fetch the whole file before the first frame) stalled or stood black on air: it is re-encoded.
export async function streamReady(file) {
  if (!/mp4$/i.test(file.type || "") && !/\.mp4$/i.test(file.name || "")) return false;
  return mp4Ready(async (a, n) => new Uint8Array(await file.slice(a, a + n).arrayBuffer()), file.size);
}
const fileCheck = file => /mp4$/i.test(file.type || "") || /\.mp4$/i.test(file.name || "") ? mp4Check(async (a, n) => new Uint8Array(await file.slice(a, a + n).arrayBuffer()), file.size) : Promise.resolve(false);
// The same check for a clip already stored, read over byte ranges (a few small requests).
export async function urlReady(url) {
  try {
    const get = async (a, n) => { const r = await fetch(url, { headers: { range: `bytes=${a}-${a + n - 1}` }, cache: "no-store" }); if (!r.ok) throw new Error(String(r.status)); return r; };
    const first = await get(0, 16), size = Number((first.headers.get("content-range") || "").split("/")[1]) || 0;
    if (first.status !== 206 || !size) return false;
    if (/quicktime/i.test(first.headers.get("content-type") || "")) return false;
    return mp4Ready(async (a, n) => new Uint8Array(await (await get(a, Math.min(n, size - a))).arrayBuffer()), size);
  } catch { return null; }   // (could not be read: unknown, not "bad")
}
async function mp4Ready(read, total) { return await mp4Check(read, total) === "ok"; }
// "ok": ready to stream. "late": all fine but the index (moov) is after the picture: moving it
// to the front (fastStart) is enough. false: needs re-encoding.
async function mp4Check(read, total) {
  try {
    const u32 = (b, i) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
    const str = (b, i) => String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3]);
    let at = 0, moov = null, n = 0, late = false;
    while (at < total && n++ < 64) {
      const h = await read(at, Math.min(16, total - at)); if (h.length < 8) break;
      let size = u32(h, 0); const type = str(h, 4);
      if (size === 1) size = u32(h, 8) * 2 ** 32 + u32(h, 12); else if (size === 0) size = total - at;
      if (size < 8) return false;
      if (type === "ftyp") { const b = await read(at + 8, 4); if (str(b, 0) === "qt  ") return false; }
      if (type === "mdat" && !moov) late = true;              // the index comes after the picture
      if (type === "moov") { if (size > 32e6) return false; moov = await read(at, size); break; }
      at += size;
    }
    if (!moov) return false;
    const txt = new TextDecoder("latin1").decode(moov);
    const codecs = txt.includes("avc1") && !/hvc1|hev1|dvh1|av01|vp09/.test(txt) && (!/soun/.test(txt) || txt.includes("mp4a"));
    return !codecs ? false : late ? "late" : "ok";
  } catch { return false; }
}

// The index moved to the front of an MP4 ("fast start"), the picture and sound untouched: the
// boxes are put in the order ftyp, moov, the rest; every chunk offset in the index (stco, co64)
// moves on by the index's size. Instant, lossless, and works in every browser. null if the
// file is not one this can do.
export async function fastStart(file) {
  if (file.size > 400e6) return null;
  const buf = new Uint8Array(await file.arrayBuffer()), dv = new DataView(buf.buffer);
  const boxes = []; let at = 0;
  while (at + 8 <= buf.length) {
    let size = dv.getUint32(at), hdr = 8; const type = String.fromCharCode(...buf.subarray(at + 4, at + 8));
    if (size === 1) { size = Number(dv.getBigUint64(at + 8)); hdr = 16; } else if (size === 0) size = buf.length - at;
    if (size < hdr || at + size > buf.length) return null;
    boxes.push({ type, at, size }); at += size;
  }
  const moovI = boxes.findIndex(b => b.type === "moov"), mdatI = boxes.findIndex(b => b.type === "mdat");
  if (moovI < 0 || mdatI < 0 || moovI < mdatI) return null;
  const moovBox = boxes[moovI], moov = buf.slice(moovBox.at, moovBox.at + moovBox.size), mv = new DataView(moov.buffer), shift = moovBox.size;
  // (the chunk offsets, in every track)
  const CONT = new Set(["moov", "trak", "mdia", "minf", "stbl", "edts", "dinf"]);
  let ok = true;
  const walk = (from, to) => {
    let p = from;
    while (p + 8 <= to) {
      const size = mv.getUint32(p), type = String.fromCharCode(...moov.subarray(p + 4, p + 8));
      if (size < 8 || p + size > to) { ok = false; return; }
      if (CONT.has(type)) walk(p + 8, p + size);
      else if (type === "stco") { const n = mv.getUint32(p + 12); for (let i = 0; i < n; i++) { const o = p + 16 + i * 4, v = mv.getUint32(o) + shift; if (v > 0xffffffff) { ok = false; return; } mv.setUint32(o, v); } }
      else if (type === "co64") { const n = mv.getUint32(p + 12); for (let i = 0; i < n; i++) { const o = p + 16 + i * 8; mv.setBigUint64(o, mv.getBigUint64(o) + BigInt(shift)); } }
      p += size;
    }
  };
  walk(8, moov.length);
  if (!ok) return null;
  // ftyp (and anything before the picture), then the index, then the picture and the rest
  const parts = [];
  boxes.forEach((b, i) => { if (i === mdatI) parts.push(moov); if (i !== moovI) parts.push(buf.subarray(b.at, b.at + b.size)); });
  return new File(parts, (file.name || "clip").replace(/\.\w+$/, "") + ".mp4", { type: "video/mp4" });
}

export async function lightenVideo(file, opts = {}) {
  // (a light H.264 MP4 whose only fault is the index at the end: the index is moved to the
  //  front, nothing re-encoded; a heavy one is then made light as usual)
  if (await fileCheck(file) === "late") {
    const fixed = await fastStart(file).catch(() => null);
    if (fixed) { const r = await lightenVideo(fixed, opts); return r || fixed; }
  }
  const r = await encodeLight(file, opts);
  if (r !== FALLBACK) return r;
  return recordLight(file, opts);
}
const FALLBACK = Symbol("record instead");
async function encodeLight(file, { onProgress = () => {} } = {}) {
  if (!window.VideoEncoder || !window.AudioEncoder || !window.VideoFrame) return FALLBACK;
  const url = URL.createObjectURL(file);
  const v = document.createElement("video"); v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = url;
  try {
    await new Promise((res, rej) => { v.onloadedmetadata = res; v.onerror = () => rej(new Error("This video cannot be read.")); });
    const secs = v.duration || 0, iw = v.videoWidth, ih = v.videoHeight;
    if (!secs || !iw) return null;
    if (isLight(file.size, secs, Math.min(iw, ih)) && await streamReady(file)) return null;
    const sc = Math.min(1, 1280 / Math.max(iw, ih), 720 / Math.min(iw, ih)), W = Math.round(iw * sc / 2) * 2, H = Math.round(ih * sc / 2) * 2;
    const vcfg = { codec: "avc1.4d401f", width: W, height: H, bitrate: 2.5e6, framerate: 30 };
    const acfg = { codec: "mp4a.40.2", sampleRate: SR, numberOfChannels: 2, bitrate: 128000 };
    const ok = async (E, c) => { try { return (await E.isConfigSupported(c)).supported; } catch { return false; } };
    if (!(await ok(VideoEncoder, vcfg))) { vcfg.codec = "avc1.42001f"; if (!(await ok(VideoEncoder, vcfg))) return FALLBACK; }
    // the sound (decoded whole; a video with no sound track is made silent)
    let audio = null;
    try { const ac = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: SR }); audio = await ac.decodeAudioData(await file.arrayBuffer()); ac.close(); } catch { audio = null; }
    if (audio && !(await ok(AudioEncoder, acfg))) return FALLBACK;
    const target = new ArrayBufferTarget();
    const muxer = new Muxer({ target, fastStart: "in-memory", firstTimestampBehavior: "offset", video: { codec: "avc", width: W, height: H, frameRate: 30 }, ...(audio ? { audio: { codec: "aac", numberOfChannels: 2, sampleRate: SR } } : {}) });
    let failed = null;
    const venc = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, fixMeta(m)), error: e => { failed = e; } });
    venc.configure({ ...vcfg, avc: { format: "avc" } });
    if (audio) {
      const aenc = new AudioEncoder({ output: (c, m) => muxer.addAudioChunk(c, m), error: e => { failed = e; } });
      aenc.configure(acfg);
      const L = audio.getChannelData(0), R = audio.numberOfChannels > 1 ? audio.getChannelData(1) : L, step = SR / 10;
      for (let o = 0; o < L.length; o += step) { const n = Math.min(step, L.length - o), data = new Float32Array(n * 2); data.set(L.subarray(o, o + n), 0); data.set(R.subarray(o, o + n), n);
        const ad = new AudioData({ format: "f32-planar", sampleRate: SR, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round(o / SR * 1e6), data }); aenc.encode(ad); ad.close(); }
      await aenc.flush(); aenc.close();
    }
    // the picture: each frame as it is shown, the video playing at double speed
    const canvas = document.createElement("canvas"); canvas.width = W; canvas.height = H; const c = canvas.getContext("2d", { alpha: false });
    let n = 0, lastT = -1;
    await new Promise((res, rej) => {
      const each = (now, meta) => {
        if (failed) return rej(failed);
        const t = meta.mediaTime;
        if (t > lastT + 0.02) { c.drawImage(v, 0, 0, W, H); const f = new VideoFrame(canvas, { timestamp: Math.round(t * 1e6) }); venc.encode(f, { keyFrame: n % 60 === 0 }); f.close(); n++; lastT = t; onProgress(Math.min(0.99, t / secs)); }
        if (!v.ended) v.requestVideoFrameCallback(each);
      };
      v.onended = () => setTimeout(res, 50); v.onerror = () => rej(new Error("This video cannot be read."));
      v.requestVideoFrameCallback(each); v.playbackRate = 2; v.play().catch(rej);
    });
    await venc.flush(); if (failed) throw failed; venc.close(); muxer.finalize();
    if (n < secs * 8) return FALLBACK;   // too few frames came through: recorded instead
    onProgress(1);
    const name = file.name.replace(/\.\w+$/, "") + ".mp4";
    return new File([target.buffer], name, { type: "video/mp4" });
  } catch { return FALLBACK; }
  finally { v.removeAttribute("src"); try { v.load(); } catch { /* none */ } URL.revokeObjectURL(url); }
}

// The recording way: works in Safari (iPhone, iPad, Mac) and Chrome. Real time: an 80-second byte takes
// 80 seconds; the screen must stay on. opts.audio is an AudioContext made in the tap that started it
// (Safari lets sound play only from a tap); opts.ask(text) shows a button and resolves when it is
// tapped, for when Safari still wants a tap before a video plays.
// (H.264 and AAC only: what every phone plays, iPhones included)
// (Safari's plain MP4 is always H.264 and AAC; elsewhere both are asked for by name)
const apple = () => { const u = navigator.userAgent; return (/AppleWebKit/.test(u) && !/Chrome|Chromium|Edg|OPR|Android/.test(u)) || /CriOS|FxiOS|EdgiOS/.test(u); };
const REC_TYPES = ["video/mp4;codecs=avc1.4d401f,mp4a.40.2", "video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4;codecs=avc1,mp4a.40.2", "video/mp4;codecs=avc1,mp4a"];
export async function recordLight(file, { onProgress = () => {}, onWhy = () => {}, audio = null, ask = null } = {}) {
  const why = t => { onWhy(t); return null; };
  if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) return why("This browser cannot make video files. Use Chrome on a computer, or Safari on an up-to-date iPhone.");
  const mime = [...REC_TYPES, ...(apple() ? ["video/mp4"] : [])].find(t => { try { return MediaRecorder.isTypeSupported(t); } catch { return false; } });
  if (!mime) return why("This browser cannot make H.264 video. Use Chrome on a Windows or Mac computer, or Safari on an iPhone or iPad.");
  const url = URL.createObjectURL(file);
  const v = document.createElement("video"); v.playsInline = true; v.setAttribute("playsinline", ""); v.preload = "auto"; v.src = url;
  v.style.cssText = "position:fixed;left:0;bottom:0;width:2px;height:2px;opacity:.01;pointer-events:none";
  document.body.appendChild(v);
  let ac = audio, own = false, rec = null;
  try {
    await new Promise((res, rej) => { v.onloadedmetadata = res; v.onerror = () => rej(new Error("This video cannot be read.")); });
    const secs = v.duration || 0, iw = v.videoWidth, ih = v.videoHeight;
    if (!secs || !iw) return why("This video cannot be read.");
    const ready = await streamReady(file);
    if (isLight(file.size, secs, Math.min(iw, ih)) && ready) return null;
    const sc = Math.min(1, 1280 / Math.max(iw, ih), 720 / Math.min(iw, ih)), W = Math.round(iw * sc / 2) * 2, H = Math.round(ih * sc / 2) * 2;
    const canvas = document.createElement("canvas"); canvas.width = W; canvas.height = H; const c = canvas.getContext("2d", { alpha: false });
    c.fillStyle = "#000"; c.fillRect(0, 0, W, H);
    const stream = canvas.captureStream(30);
    // the sound: the video's own, through Web Audio, into the recording (not out of the speaker)
    if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); own = true; }
    try { await ac.resume(); } catch { /* none */ }
    const dest = ac.createMediaStreamDestination(); ac.createMediaElementSource(v).connect(dest);
    dest.stream.getAudioTracks().forEach(t => stream.addTrack(t));
    rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 2_500_000, audioBitsPerSecond: 128_000 });
    const chunks = []; rec.ondataavailable = e => { if (e.data?.size) chunks.push(e.data); };
    const stopped = new Promise(res => { rec.onstop = res; });
    // each frame drawn as it is shown
    let last = -1, alive = Date.now();
    const draw = () => { if (v.ended || rec.state === "inactive") return; if (v.currentTime !== last) { c.drawImage(v, 0, 0, W, H); last = v.currentTime; alive = Date.now(); onProgress(Math.min(.99, v.currentTime / secs)); }
      if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(draw); else requestAnimationFrame(draw); };
    v.currentTime = 0;
    try { await v.play(); } catch (e) {
      if (!ask) throw e;
      await ask("Tap to make the next video light");
      try { await ac.resume(); } catch { /* none */ }
      await v.play();
    }
    rec.start(1000); draw();
    await new Promise((res, rej) => {
      v.onended = res; v.onerror = () => rej(new Error("This video stopped playing."));
      const wd = setInterval(() => { if (v.ended) { clearInterval(wd); return; } if (Date.now() - alive > 20000) { clearInterval(wd); rej(new Error("This video stalled while it was being made light. Keep the screen on and try again.")); } }, 1000);
    });
    c.drawImage(v, 0, 0, W, H);
    rec.stop(); await stopped;
    const type = mime.split(";")[0], blob = new Blob(chunks, { type });
    // (a heavy video: the copy must come out smaller. A video that was light but not ready to
    //  stream (a .mov, HEVC, the index at the end) is made for its format, not its size: the copy
    //  is kept when it is light itself, even if it is a little bigger than the original.)
    if (!blob.size) return why("The recording came out empty. Keep the screen on and try again.");
    if (blob.size > file.size && (ready || !isLight(blob.size, secs, H))) return why("The light copy came out no smaller; the original is kept.");
    onProgress(1);
    return new File([blob], file.name.replace(/\.\w+$/, "") + (type === "video/mp4" ? ".mp4" : ".webm"), { type });
  } catch (e) {
    try { if (rec && rec.state !== "inactive") rec.stop(); } catch { /* none */ }
    return why(e?.message || "This video could not be made light.");
  } finally {
    v.pause(); v.removeAttribute("src"); try { v.load(); } catch { /* none */ } v.remove(); URL.revokeObjectURL(url);
    if (own) ac.close().catch(() => {});
  }
}
