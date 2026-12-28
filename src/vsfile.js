// The Video Studio's film made into a file, in the editor's own browser: MP4 (H.264 and AAC) where the
// browser can, otherwise WebM. No server draws or stores anything while it is made, so it costs nothing
// and works the same for every app that carries the studio.
import { FPS } from "./vsfilm.js";

// What this browser can encode at the film's size: { kind, video, audio }, or null.
export async function fileSupport(W = 1080, H = 1920) {
  if (!window.VideoEncoder || !window.AudioEncoder) return null;
  const ok = async (E, c) => { try { return (await E.isConfigSupported(c)).supported; } catch { return false; } }, a = { sampleRate: 48000, numberOfChannels: 2, bitrate: 192000 };
  for (const [kind, vc, ac] of [["mp4", "avc1.640028", "mp4a.40.2"], ["mp4", "avc1.4d0028", "mp4a.40.2"], ["webm", "vp09.00.40.08", "opus"], ["webm", "vp8", "opus"]]) { const v = { codec: vc, width: W, height: H, bitrate: 7e6, framerate: FPS }; if (await ok(VideoEncoder, v) && await ok(AudioEncoder, { ...a, codec: ac })) return { kind, video: v, audio: { ...a, codec: ac } }; }
  return null;
}
export async function makeFilm(F, sound, { onProgress = () => {}, cancelled = () => false } = {}) {
  const { W, H } = F, sup = await fileSupport(W, H); if (!sup) throw new Error("This browser cannot make video files. Use Chrome or Edge on a computer.");
  const mp4 = sup.kind === "mp4", { Muxer, ArrayBufferTarget } = mp4 ? await import("mp4-muxer") : await import("webm-muxer"), target = new ArrayBufferTarget(), SR = 48000;
  const muxer = new Muxer({ target, ...(mp4 ? { fastStart: "in-memory" } : {}), video: { codec: mp4 ? "avc" : sup.video.codec.startsWith("vp09") ? "V_VP9" : "V_VP8", width: W, height: H, frameRate: FPS }, audio: { codec: mp4 ? "aac" : "A_OPUS", numberOfChannels: 2, sampleRate: SR } });
  let failed = null; const bad = e => { failed = e; };
  const fix = m => (m?.decoderConfig && !m.decoderConfig.colorSpace?.primaries ? { ...m, decoderConfig: { ...m.decoderConfig, colorSpace: { primaries: "bt709", transfer: "bt709", matrix: "bt709", fullRange: false } } } : m);
  const ve = new VideoEncoder({ output: (ch, m) => muxer.addVideoChunk(ch, fix(m)), error: bad }); ve.configure({ ...sup.video, ...(mp4 ? { avc: { format: "avc" } } : {}), latencyMode: "quality" });
  const ae = new AudioEncoder({ output: (ch, m) => muxer.addAudioChunk(ch, m), error: bad }); ae.configure(sup.audio);
  const L = sound.getChannelData(0), R = sound.getChannelData(1), step = SR / 10;
  for (let o = 0; o < L.length; o += step) { const n = Math.min(step, L.length - o), data = new Float32Array(n * 2); data.set(L.subarray(o, o + n)); data.set(R.subarray(o, o + n), n); const a = new AudioData({ format: "f32-planar", sampleRate: SR, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round(o / SR * 1e6), data }); ae.encode(a); a.close(); }
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const c = cv.getContext("2d", { alpha: false }), frames = Math.ceil(F.total * FPS), t0 = performance.now();
  try {
    for (let i = 0; i < frames; i++) {
      if (failed) throw failed; if (cancelled()) throw new Error("Stopped.");
      F.draw(c, i / FPS); const f = new VideoFrame(cv, { timestamp: Math.round(i / FPS * 1e6), duration: Math.round(1e6 / FPS) }); ve.encode(f, { keyFrame: i % (FPS * 2) === 0 }); f.close();
      while (ve.encodeQueueSize > 6) await new Promise(r => setTimeout(r, 4));
      if (i % 10 === 0) { onProgress(i / frames, i > 60 ? (performance.now() - t0) / i * (frames - i) / 1000 : 0); await new Promise(r => setTimeout(r, 0)); }
    }
    await ve.flush(); await ae.flush(); if (failed) throw failed; muxer.finalize();
  } finally { for (const e of [ve, ae]) try { if (e.state !== "closed") e.close(); } catch { /* closed */ } }
  onProgress(1, 0);
  return { blob: new Blob([target.buffer], { type: mp4 ? "video/mp4" : "video/webm" }), ext: mp4 ? "mp4" : "webm" };
}
