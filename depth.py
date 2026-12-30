import os,numpy as np
from PIL import Image
from transformers import pipeline
p=pipeline("depth-estimation",model="depth-anything/Depth-Anything-V2-Base-hf",device=-1);os.makedirs("depth",exist_ok=True)
for n in("kameng","troops","crew","mountain"):
    i=Image.open(f"site/public/img/field-{n}-full.webp").convert("RGB");d=p(i)["predicted_depth"];d=np.asarray(d,dtype=np.float32).squeeze()
    lo,hi=np.percentile(d,1),np.percentile(d,99.5);d=np.clip((d-lo)/(hi-lo),0,1);Image.fromarray((d*255).astype(np.uint8)).resize(i.size,Image.LANCZOS).save(f"depth/{n}.png");print(n,i.size,lo,hi)
