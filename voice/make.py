"""Records voice/lines.json in Ilmaz Syed's own AI voice (Chatterbox, MIT, which also watermarks its audio), from
the sample he provided with his consent. Every sentence is transcribed and compared with his sample; weak takes are redone."""
import json, re, subprocess, sys, os, difflib
import numpy as np, torch, librosa
from chatterbox.tts import ChatterboxTTS
from faster_whisper import WhisperModel
part, parts, sample = int(sys.argv[1]), int(sys.argv[2]), sys.argv[3]
torch.set_num_threads(os.cpu_count() or 4)
REF = "/tmp/ref.wav"
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", sample, "-t", "15.4", "-af", "highpass=f=70,afftdn=nr=10:nf=-40,loudnorm=I=-20:TP=-2", "-ar", "24000", "-ac", "1", REF], check=True)
SAY = [("Ilmaz Syed", "Ilmaz Sayed"), ("Rashtrix", "Rashtricks"), ("CalibrexHR", "Calibrex H R"), ("Calibrex", "Cali-brex"), ("OnAir", "On Air"), ("NRCS", "N R C S"), ("NKTV", "N K T V"), ("OSINT", "oh-sint"), ("News18", "News Eighteen"), ("112.9 million", "one hundred and twelve point nine million"), ("0.97", "zero point nine seven"), ("0.03 ", "zero point zero three "), ("2026", "twenty twenty-six"), ("2023", "twenty twenty-three"), ("2022", "twenty twenty-two"), ("2009", "two thousand and nine"), ("2014 to 2016", "twenty fourteen to twenty sixteen"), ("53 courses", "fifty-three courses"), ("2025", "twenty twenty-five"), ("2019", "twenty nineteen"), ("2011", "twenty eleven"), ("2006", "two thousand and six"), ("2005", "two thousand and five"), ("2010 to 2012", "twenty ten to twenty twelve"), ("Zee Akash", "Zee Aakaash"), ("ETV", "E T V"), ("NewsX", "News X"), ("St. Xavier", "Saint Xavier"), ("DefNet", "Def Net"), ("Raisina", "Rye-seena"), ("Jai Jawan", "Jay Jawaan"), ("LinkedIn", "Linked In"), ("TV18", "T V Eighteen"), ("Best Army", "Best Army"), ("50 live", "fifty live"), ("’", "'"), ("–", " "), ("e-paper", "e paper"), ("the LAC", "the L A C"), ("BSF", "B S F"), ("ITBP", "I T B P"), ("NSG", "N S G"), ("NDA", "N D A"), ("CDS", "C D S"), ("S-400", "S four hundred"), ("INS ", "I N S "), ("BOS", "B O S"), ("ESI", "E S I"), ("TDS", "T D S"), ("QR", "Q R"), ("MiG-21", "Mig twenty-one"), ("Dainik", "Doinik"), ("Safed Sagar", "Safaid Saagar"), ("calibrex.org", "Cali-brex dot org"), ("rashtrix.live", "Rashtricks dot live"), ("20 Bengal", "Twenty Bengal"), ("Kamptee", "Kaamptee"), ("2008", "two thousand and eight"), ("Srinagar", "Shree-nuggar"), ("MARCOS", "Markos"), ("Para Special", "Parra Special"), ("BrahMos", "Brahmoss"), ("Rafale", "Rafaal"), ("Tejas", "Tay-jus"), ("1914", "nineteen fourteen"), ("1972", "nineteen seventy-two"), ("long CV", "long C V"), ("NCC", "N C C")]
def say(t):
    for a, b in SAY: t = t.replace(a, b)
    return t
m = ChatterboxTTS.from_pretrained(device="cpu"); m.prepare_conditionals(REF, exaggeration=0.5)
w = WhisperModel("small.en", device="cpu", compute_type="int8")
emb = lambda a: (lambda e: e / np.linalg.norm(e))(np.asarray(m.ve.embeds_from_wavs([a], sample_rate=16000)).mean(0))
me = emb(librosa.load(REF, sr=16000)[0])
norm = lambda t: re.sub(r"[^a-z ]", "", re.sub(r"[-–]", " ", t.lower())).split()
os.makedirs("out", exist_ok=True); report = {}
todo = [l for l in json.load(open("voice/lines.json")) if not os.path.exists(f"public/voice/{l['id']}.mp3") and l["id"] != "typed"]  # delete an MP3 to have it recorded again
for n, line in enumerate(todo):
    if n % parts != part: continue
    chunks, scores = [np.zeros(int(.1 * m.sr), np.float32)], []
    for s in [x for x in re.split(r"(?<=[.!?:])\s+", line["text"]) if x]:
        best = None
        for seed in (7, 21, 42):
            torch.manual_seed(seed); a = m.generate(say(s), exaggeration=0.5, cfg_weight=0.4, temperature=0.7).squeeze(0).numpy().astype(np.float32)
            a16 = librosa.resample(a, orig_sr=m.sr, target_sr=16000); heard = " ".join(x.text for x in w.transcribe(a16, language="en", beam_size=3)[0]).strip()
            A = "".join(norm(say(s))); B = "".join(norm(say(heard))); words = difflib.SequenceMatcher(None, A, B, autojunk=False).ratio(); like = float(emb(a16) @ me)
            k = words * 2 + like
            if best is None or k > best[0]: best = (k, a, words, like, heard)
            if words > .93 and like > .82: break
        a = librosa.effects.trim(best[1], top_db=38)[0]; chunks += [a, np.zeros(int(.3 * m.sr), np.float32)]
        scores.append({"want": s, "heard": best[4], "words": round(best[2], 2), "like": round(best[3], 2), "secs": round(len(a) / m.sr, 1)}); print(line["id"], scores[-1], flush=True)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(m.sr), "-ac", "1", "-i", "-", "-af", "loudnorm=I=-17:TP=-1.5", "-ar", "44100", "-c:a", "libmp3lame", "-b:a", "96k", f"out/{line['id']}.mp3"], input=np.concatenate(chunks).tobytes(), check=True)
    report[line["id"]] = scores
json.dump(report, open(f"out/report-{part}.json", "w"), indent=1, ensure_ascii=False)
