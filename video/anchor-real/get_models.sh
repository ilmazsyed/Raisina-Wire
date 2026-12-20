#!/bin/bash
# MuseTalk 1.5 code (pinned) and its weights, into $1 (default ~/rw-musetalk/MuseTalk).
set -e
D=${1:-$HOME/rw-musetalk/MuseTalk}
if [ ! -d "$D/.git" ]; then git clone -q https://github.com/TMElyralab/MuseTalk.git "$D" && git -C "$D" checkout -q 69963839c0cdb66f63a6530c98a329dc3015138b; fi
cd "$D"; mkdir -p models/musetalkV15 models/sd-vae models/whisper models/face-parse-bisent
python - <<'PY'
from huggingface_hub import hf_hub_download as d
for f in ["musetalkV15/musetalk.json", "musetalkV15/unet.pth"]: d("TMElyralab/MuseTalk", f, local_dir="models")
for f in ["config.json", "diffusion_pytorch_model.bin"]: d("stabilityai/sd-vae-ft-mse", f, local_dir="models/sd-vae")
for f in ["config.json", "pytorch_model.bin", "preprocessor_config.json"]: d("openai/whisper-tiny", f, local_dir="models/whisper")
PY
# Face parsing (face-parsing.PyTorch, MIT), as MuseTalk's own download script fetches it.
[ -s models/face-parse-bisent/79999_iter.pth ] || gdown -q --id 154JgKpzCPW82qINcVieuPH3fZ2e0P812 -O models/face-parse-bisent/79999_iter.pth
[ -s models/face-parse-bisent/resnet18-5c106cde.pth ] || curl -sSfL -o models/face-parse-bisent/resnet18-5c106cde.pth https://download.pytorch.org/models/resnet18-5c106cde.pth
ls -la models/*/
