"""Voice test: Indic Parler-TTS (AI4Bharat, Apache-2.0) Indian English speakers on a news script full
of Indian names. Prints each MP3 as base64 between markers (so the result can be read from the log)."""
import base64, subprocess, sys, time
import numpy as np, torch
from parler_tts import ParlerTTSForConditionalGeneration
from transformers import AutoTokenizer
torch.set_num_threads(4)
TEXT = ("Good evening, this is Raisina Wire. Prime Minister Narendra Modi met External Affairs Minister S. Jaishankar in New Delhi today. "
        "In Kolkata, Chief Minister Mamata Banerjee spoke about Durga Puja and the panchayat polls. "
        "Army chief General Upendra Dwivedi visited Ladakh and Arunachal Pradesh, while ISRO's Chandrayaan team briefed reporters in Bengaluru.")
SPEAKERS = sys.argv[1:] or ["Thoma", "Mary"]
m = ParlerTTSForConditionalGeneration.from_pretrained("ai4bharat/indic-parler-tts")
tok = AutoTokenizer.from_pretrained("ai4bharat/indic-parler-tts"); dtok = AutoTokenizer.from_pretrained(m.config.text_encoder._name_or_path)
sents = [s for s in __import__("re").split(r"(?<=[.!?])\s+", TEXT) if s]
for sp in SPEAKERS:
    desc = f"{sp} speaks like a professional news reader, at a moderate pace with a clear, confident and slightly expressive tone. The recording is very clear and close-sounding, with no background noise."
    t, parts = time.time(), []
    for s in sents:
        torch.manual_seed(7)
        d = dtok(desc, return_tensors="pt"); p = tok(s, return_tensors="pt")
        a = m.generate(input_ids=d.input_ids, attention_mask=d.attention_mask, prompt_input_ids=p.input_ids, prompt_attention_mask=p.attention_mask).cpu().numpy().squeeze().astype(np.float32)
        parts += [a, np.zeros(int(0.25 * m.config.sampling_rate), np.float32)]
    a = np.concatenate(parts); sr = m.config.sampling_rate
    mp3 = subprocess.run(["ffmpeg", "-v", "error", "-f", "f32le", "-ar", str(sr), "-ac", "1", "-i", "-", "-af", "loudnorm=I=-17:TP=-1.5", "-c:a", "libmp3lame", "-b:a", "64k", "-f", "mp3", "-"], input=a.tobytes(), capture_output=True, check=True).stdout
    print(f"{sp}: {len(a) / sr:.1f} s of speech in {time.time() - t:.0f} s", flush=True)
    b = base64.b64encode(mp3).decode()
    print(f"=====BEGIN {sp}=====")
    for i in range(0, len(b), 4000): print(b[i:i + 4000])
    print(f"=====END {sp}=====", flush=True)
