"""Indian English newsreader voices for Tara and Kabir: AI4Bharat's Indic-TTS English model
(FastPitch + HiFi-GAN, trained on Indian English speakers; MIT, github.com/AI4Bharat/Indic-TTS).
Tara reads as its "female" speaker and Kabir as its "male" one (src/anchors.js, "it:" voices).
It is downloaded from AI4Bharat's GitHub release, so it needs no account, token or key, and runs on
GitHub's free runners. Used by the Actions "Raisina TV anchor voices", "Raisina TV live reads" and
"DefNet anchor voices".

The model reads letters as it sees them, so the text is made ready first (say()): numbers in
Indian words (lakh, crore), abbreviations read letter by letter unless they are said as a word
(ISRO, NATO), and the names and words in pronounce.json written the way they are said."""
import json, os, re, subprocess, zipfile, urllib.request
import numpy as np

URL = "https://github.com/AI4Bharat/Indic-TTS/releases/download/v1-checkpoints-release/en.zip"
HOME = os.path.expanduser(os.environ.get("RW_INDICTTS_DIR", "~/.cache/rw-video/indictts"))
HERE = os.path.dirname(os.path.abspath(__file__))
_syn = None

LETTER = dict(A="ay", B="bee", C="see", D="dee", E="ee", F="ef", G="jee", H="aitch", I="eye", J="jay", K="kay", L="el",
              M="em", N="en", O="oh", P="pee", Q="queue", R="aar", S="es", T="tee", U="you", V="vee", W="double you",
              X="ex", Y="why", Z="zed")


def _list():
    p = os.path.join(HERE, "pronounce.json")
    d = json.load(open(p, encoding="utf-8")) if os.path.exists(p) else {}
    return {k: v for k, v in d.get("say", {}).items()}, set(d.get("words", []))


def _number(n):
    from num2words import num2words
    return num2words(n, lang="en_IN").replace(",", "")


def say(text):
    """The text as the model should read it."""
    say_as, words = _list()
    t = " " + str(text).replace("’", "'").replace("“", '"').replace("”", '"').replace("–", ", ").replace("—", ", ") + " "
    for k in sorted(say_as, key=len, reverse=True):            # names and words, as they are said
        t = re.sub(rf"(?<![\w]){re.escape(k)}(?![\w])", say_as[k], t)
    t = re.sub(r"(₹|Rs\.?|INR)\s*([\d,.]+)\s*(lakh|crore)?", lambda m: f"{m.group(2)} {m.group(3) or ''} rupees", t)
    t = re.sub(r"\$\s*([\d,.]+)\s*(million|billion)?", lambda m: f"{m.group(1)} {m.group(2) or ''} dollars", t)
    t = re.sub(r"(\d)\s*%", r"\1 per cent", t)
    t = re.sub(r"(\d)\s*km\b", r"\1 kilometres", t)
    t = re.sub(r"\b(\d{1,2}):(\d{2})\s*(am|pm|a\.m\.|p\.m\.)", lambda m: f"{_number(int(m.group(1)))} {'' if m.group(2) == '00' else _number(int(m.group(2)))} {m.group(3)[0]} m", t, flags=re.I)
    t = re.sub(r"\b(19|20)(\d{2})\b", lambda m: f"{_number(int(m.group(1)))} {_number(int(m.group(2))) if m.group(2) != '00' else 'hundred'}" if m.group(1) == "19" or m.group(2) != "00" else "two thousand", t)
    t = re.sub(r"\d[\d,]*(\.\d+)?", lambda m: _number(float(m.group(0).replace(",", "")) if m.group(1) else int(m.group(0).replace(",", ""))), t)
    def acro(m):
        w = m.group(0)
        return w.capitalize() if w in words else " ".join(LETTER[c] for c in w)
    t = re.sub(r"\b[A-Z]{2,6}\b", acro, t)
    t = re.sub(r"\s+", " ", t).strip()
    return t


def _model():
    global _syn
    if _syn is None:
        fp = os.path.join(HOME, "en", "fastpitch")
        if not os.path.exists(os.path.join(fp, "best_model.pth")):
            os.makedirs(HOME, exist_ok=True); z = os.path.join(HOME, "en.zip")
            urllib.request.urlretrieve(URL, z)
            zipfile.ZipFile(z).extractall(HOME); os.remove(z)
        c = json.load(open(os.path.join(fp, "config.json")))
        c["speakers_file"] = os.path.join(fp, "speakers.pth")
        if isinstance(c.get("model_args"), dict): c["model_args"]["speakers_file"] = c["speakers_file"]
        json.dump(c, open(os.path.join(fp, "config.local.json"), "w"))
        from TTS.utils.synthesizer import Synthesizer
        hg = os.path.join(HOME, "en", "hifigan")
        _syn = Synthesizer(tts_checkpoint=os.path.join(fp, "best_model.pth"), tts_config_path=os.path.join(fp, "config.local.json"),
                           tts_speakers_file=c["speakers_file"], vocoder_checkpoint=os.path.join(hg, "best_model.pth"),
                           vocoder_config=os.path.join(hg, "config.json"), use_cuda=False)
    return _syn


def speak(text, speaker="female", rate=1.0):
    """MP3 bytes of `text` read by the Indic-TTS English speaker ("female": Tara, "male": Kabir)."""
    s = _model(); sr = s.output_sample_rate
    parts = [p for p in re.split(r"(?<=[.!?])\s+", say(text)) if p]
    gap, out = np.zeros(int(0.3 * sr), np.float32), []
    for i, p in enumerate(parts):
        out.append(np.asarray(s.tts(p, speaker_name=speaker), np.float32))
        if i < len(parts) - 1: out.append(gap)
    a = np.concatenate([np.zeros(int(0.12 * sr), np.float32), *out, np.zeros(int(0.25 * sr), np.float32)])
    af = "loudnorm=I=-17:TP=-1.5" + (f",atempo={rate}" if rate != 1.0 else "")
    return subprocess.run(["ffmpeg", "-v", "error", "-f", "f32le", "-ar", str(sr), "-ac", "1", "-i", "-", "-af", af,
                           "-ar", "24000", "-c:a", "libmp3lame", "-b:a", "80k", "-f", "mp3", "-"], input=a.tobytes(), capture_output=True, check=True).stdout


if __name__ == "__main__":   # a sample: python video/voices/indic_voice.py female "text" out.mp3
    import sys
    sp = sys.argv[1] if len(sys.argv) > 1 else "female"; tx = sys.argv[2] if len(sys.argv) > 2 else "Good evening."
    print(say(tx))
    open(sys.argv[3] if len(sys.argv) > 3 else "sample.mp3", "wb").write(speak(tx, sp))
