import cv2,numpy as np,torch,urllib.request,os
from spandrel import ModelLoader
torch.set_num_threads(os.cpu_count());U={"plus":"https://github.com/xinntao/Real-ESRGAN/releases/download/v0.1.0/RealESRGAN_x4plus.pth","gen":"https://github.com/xinntao/Real-ESRGAN/releases/download/v0.2.5.0/realesr-general-x4v3.pth","x2":"https://github.com/xinntao/Real-ESRGAN/releases/download/v0.2.1/RealESRGAN_x2plus.pth","face":"https://github.com/TencentARC/GFPGAN/releases/download/v1.3.0/GFPGANv1.4.pth"}
def net(k):
    p=k+".pth"; os.path.exists(p) or urllib.request.urlretrieve(U[k],p); return ModelLoader().load_from_file(p).eval()
def run(m,im,T=192,P=16):
    s=m.scale;h,w=im.shape[:2];o=np.zeros((h*s,w*s,3),np.float32);x=cv2.copyMakeBorder(im,P,P,P,P,cv2.BORDER_REFLECT)[...,::-1].copy().astype(np.float32)/255
    for y in range(0,h,T):
        for z in range(0,w,T):
            b=x[y:min(y+T,h)+2*P,z:min(z+T,w)+2*P];H,W=b.shape[:2];ph,pw=H%2,W%2;b=np.pad(b,((0,ph),(0,pw),(0,0)),'edge')
            with torch.no_grad():r=m(torch.from_numpy(b.transpose(2,0,1))[None])[0].numpy().transpose(1,2,0)
            r=r[P*s:(H-P)*s,P*s:(W-P)*s];o[y*s:y*s+r.shape[0],z*s:z*s+r.shape[1]]=r
    return (o[...,::-1]*255).clip(0,255).astype(np.uint8)
im=cv2.imread("in.png");os.makedirs("out",exist_ok=True)
A=run(net("plus"),im);G=run(net("gen"),im);cv2.imwrite("out/plus.png",A);cv2.imwrite("out/gen.png",G)
try:
    f=net("face");src=np.float32([[207,138.5],[271.5,139.5],[212,186],[264,186.5]]);dst=np.float32([[192.98,239.95],[318.90,240.19],[201.26,371.41],[313.09,371.15]])
    M,_=cv2.estimateAffinePartial2D(src*4,dst,method=cv2.LMEDS)
    for n,B in(("plus",A),("raw",cv2.resize(im,None,fx=4,fy=4,interpolation=cv2.INTER_CUBIC))):
        c=cv2.warpAffine(B,M,(512,512),flags=cv2.INTER_AREA,borderMode=cv2.BORDER_REFLECT);t=torch.from_numpy(c[...,::-1].copy().astype(np.float32).transpose(2,0,1)/255)[None]
        with torch.no_grad():r=f(t)[0].numpy().transpose(1,2,0)
        cv2.imwrite(f"out/face-{n}.png",(r[...,::-1]*255).clip(0,255).astype(np.uint8))
    np.save("out/M.npy",M)
except Exception as e:open("out/err.txt","w").write(repr(e))
cv2.imwrite("out/plus8.png",run(net("x2"),A,256))
