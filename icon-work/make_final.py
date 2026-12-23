from PIL import Image
import numpy as np, json, os
from scipy import ndimage
SRC='/home/box/agent-data/agents/b9ea66de-f200-49d5-a62a-f1220426bffb/attachments/3f3abdcc4caefc7ed18c8b514bf76896e4ea7b5859a026a74acbe3baaf6b058b.webp'
BG=(245,230,209)
OUT='/workspace/housekeeping-netlify/public'
a=np.array(Image.open(SRC).convert('RGBA')).astype(float)
al=a[...,3]
solid=al>=250
filled=ndimage.binary_fill_holes(solid)
d=ndimage.distance_transform_edt(~filled)
keep=filled | ((d<=1.2) & (al>20))
out=a.copy()
out[...,3]=np.where(keep, al, 0)
out[...,3]=np.where(filled, 255, out[...,3])
img=Image.fromarray(out.clip(0,255).astype(np.uint8),'RGBA')
ys,xs=np.nonzero(out[...,3]>20)
sprite=img.crop((xs.min(), ys.min(), xs.max()+1, ys.max()+1))
print('sprite', sprite.size)

def compose(size, margin):
    canvas=Image.new('RGBA',(size,size),BG+(255,))
    target=size*(1-2*margin)
    w,h=sprite.size
    s=min(target/w, target/h)
    nw,nh=max(1,round(w*s)),max(1,round(h*s))
    big=sprite.resize((nw*4,nh*4), Image.LANCZOS)
    sp=big.resize((nw,nh), Image.LANCZOS)
    canvas.alpha_composite(sp, ((size-nw)//2, (size-nh)//2))
    return canvas.convert('RGB'), (nw,nh)

for name,size,m in [('apple-touch-icon.png',180,0.13),('icon-192.png',192,0.13),('icon-512.png',512,0.13),('favicon.png',64,0.08)]:
    im,(nw,nh)=compose(size,m)
    im.save(os.path.join(OUT,name), optimize=True)
    arr=np.array(im)
    content=np.any(np.abs(arr.astype(int)-np.array(BG))>12, axis=2)
    ys,xs=np.nonzero(content)
    print(name, im.size, im.mode, 'sprite px', (nw,nh), 'content bbox', (xs.min(),ys.min(),xs.max(),ys.max()), 'margins L/R/T/B %', round(xs.min()/size*100,1), round((size-1-xs.max())/size*100,1), round(ys.min()/size*100,1), round((size-1-ys.max())/size*100,1), 'corner', tuple(arr[0,0]))
