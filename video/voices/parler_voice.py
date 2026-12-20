"""Indian English newsreader voices for the AI anchors: AI4Bharat's Indic Parler-TTS (Apache-2.0),
on CPU. Tara speaks as the model's "Mary" and Kabir as "Thoma" (src/anchors.js, "pt:" voices),
sentence by sentence with a short breath between, levelled for broadcast. Used by the GitHub Actions
"Raisina TV anchor voices", "Raisina TV live reads" and "DefNet anchor voices".

The model's page on Hugging Face asks users to accept its terms, so the Actions need HF_TOKEN: a
read token of a Hugging Face account that has accepted them."""
import os, re, subprocess
import numpy as np, torch

MODEL = os.environ.get("RW_PARLER_MODEL", "ai4bharat/indic-parler-tts")
# How the voice should sound: Parler voices follow a written description.
STYLE = ("{who} speaks like a professional television news reader, at a moderate pace, clearly and "
         "confidently, with a slightly expressive tone. The recording is very clear and close-sounding, "
         "with no background noise.")
torch.set_num_threads(os.cpu_count() or 4)
_m = None


def _model():
    global _m
    if _m is None:
        from parler_tts import ParlerTTSForConditionalGeneration
        from transformers import AutoTokenizer
        m = ParlerTTSForConditionalGeneration.from_pretrained(MODEL).eval()
        _m = (m, AutoTokenizer.from_pretrained(MODEL), AutoTokenizer.from_pretrained(m.config.text_encoder._name_or_path))
    return _m


def speak(text, speaker="Mary"):
    """MP3 bytes of `text` read by the Indic Parler speaker (e.g. "Mary", "Thoma")."""
    m, tok, dtok = _model(); sr = m.config.sampling_rate
    d = dtok(STYLE.format(who=speaker), return_tensors="pt")
    parts = [p for p in re.split(r"(?<=[.!?।])\s+", str(text).strip()) if p]
    gap, out = np.zeros(int(0.28 * sr), np.float32), []
    with torch.no_grad():
        for i, p in enumerate(parts):
            torch.manual_seed(7)   # the same line always comes out the same
            t = tok(p, return_tensors="pt")
            a = m.generate(input_ids=d.input_ids, attention_mask=d.attention_mask, prompt_input_ids=t.input_ids, prompt_attention_mask=t.attention_mask)
            out.append(a.cpu().numpy().squeeze().astype(np.float32))
            if i < len(parts) - 1: out.append(gap)
    a = np.concatenate([np.zeros(int(0.12 * sr), np.float32), *out, np.zeros(int(0.25 * sr), np.float32)])
    return subprocess.run(["ffmpeg", "-v", "error", "-f", "f32le", "-ar", str(sr), "-ac", "1", "-i", "-", "-af", "loudnorm=I=-17:TP=-1.5",
                           "-ar", "24000", "-c:a", "libmp3lame", "-b:a", "80k", "-f", "mp3", "-"], input=a.tobytes(), capture_output=True, check=True).stdout


if __name__ == "__main__":   # a sample: python video/voices/parler_voice.py Mary "text" out.mp3
    import sys
    open(sys.argv[3] if len(sys.argv) > 3 else "sample.mp3", "wb").write(speak(sys.argv[2] if len(sys.argv) > 2 else "Good evening.", sys.argv[1] if len(sys.argv) > 1 else "Mary"))
