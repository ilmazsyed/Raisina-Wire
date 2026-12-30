# Draws the paths of light through the jacket: public/img/ilmaz-light.png
# red: brightness of the line, green: distance from the core, blue: soft light on his outline.
from PIL import Image, ImageFilter
import numpy as np
from scipy.spatial import cKDTree
P='/'.join(__file__.split('/')[:-2]) or '.'; I=P+'/public/img/'
m=Image.open(I+'ilmaz.webp').convert('RGBA');W,H=m.size;C=(375,632)  # traced on the 808-wide photo, scaled below
L=[[C,(388,585),(385,540),(358,500),(300,488),(240,490),(215,468),(213,440),(224,385),(246,335)],
[C,(393,585),(412,528),(442,490),(500,467),(566,470),(588,442),(556,402),(520,352)],
[C,(335,575),(270,553),(210,540),(186,556),(145,570),(82,563),(52,612),(36,700),(32,790),(58,868),(98,930)],
[C,(430,592),(470,592),(560,588),(620,574),(648,528),(700,515),(738,575),(768,655),(782,755),(762,845),(690,888)],
[C,(374,680),(362,704),(450,710),(530,714),(610,709),(690,738),(762,800)],
[C,(362,690),(335,725),(322,760),(322,796)],
[(322,836),(262,832),(200,834),(145,876),(106,938),(170,985),(290,1012),(420,1024),(528,1018),(545,960),(540,898)],
[(400,1036),(384,1100),(384,1200),(390,1330)],[(300,1036),(305,1090),(230,1100),(120,1075)],[(520,1035),(518,1090),(545,1130),(655,1075)]]
L=[[(x*747/808,y) for x,y in l] for l in L]
off=[0,0,0,0,0,0,215,420,440,440]
def curve(p):
    p=[np.array(x,float) for x in p];p=[2*p[0]-p[1]]+p+[2*p[-1]-p[-2]];o=[]
    for i in range(1,len(p)-2):
        for t in np.linspace(0,1,40,endpoint=False):o.append(.5*((2*p[i])+(-p[i-1]+p[i+1])*t+(2*p[i-1]-5*p[i]+4*p[i+1]-p[i+2])*t*t+(-p[i-1]+3*p[i]-3*p[i+1]+p[i+2])*t**3))
    return np.array(o+[p[-2]])
pts,al=[],[]
for l,o in zip(L,off):
    q=curve(l);d=np.r_[0,np.cumsum(np.hypot(*np.diff(q,axis=0).T))]+o;pts.append(q);al.append(d)
pts=np.vstack(pts);al=np.hstack(al);T=cKDTree(pts);y,x=np.mgrid[0:H,0:W];d,i=T.query(np.c_[x.ravel(),y.ravel()],distance_upper_bound=60)
ok=np.isfinite(d);g=np.zeros(W*H);g[ok]=al[i[ok]];r=np.zeros(W*H);r[ok]=.8*np.exp(-(d[ok]/1.7)**2)+.2*np.exp(-(d[ok]/8)**2)
A=np.asarray(m.getchannel('A')).astype(float)/255;inn=np.asarray(m.getchannel('A').filter(ImageFilter.GaussianBlur(11))).astype(float)/255
b=np.clip((1-inn)*2,0,1)*A
Image.fromarray((np.dstack([r.reshape(H,W)*A,(g/1150).clip(0,1).reshape(H,W),b])*255).astype('uint8')).save(I+'ilmaz-light.png',optimize=True)
