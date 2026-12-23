from PIL import Image
import numpy as np
from scipy import ndimage
SRC='/home/box/agent-data/agents/b9ea66de-f200-49d5-a62a-f1220426bffb/attachments/3f3abdcc4caefc7ed18c8b514bf76896e4ea7b5859a026a74acbe3baaf6b058b.webp'
BG=(245,230,209)
a=np.array(Image.open(SRC).convert('RGBA')).astype(float)
al=a[...,3]
solid=al>=250
filled=ndimage.binary_fill_holes(solid)
d=ndimage.distance_transform_edt(~filled)

def build(edge_keep):
    keep = filled | ((d<=edge_keep) & (al>20))
    out=a.copy()
    out[...,3]=np.where(keep, np.maximum(al, np.where(filled,255,0)), 0)
    # ensure solid interior fully opaque
    out[...,3]=np.where(filled,255,out[...,3])
    img=Image.fromarray(out.clip(0,255).astype(np.uint8),'RGBA')
    ys,xs=np.nonzero(out[...,3]>20)
    return img.crop((xs.min(), ys.min(), xs.max()+1, ys.max()+1))

def compose(sprite, size, margin=0.13):
    canvas=Image.new('RGB',(size,size),BG)
    target=size*(1-2*margin)
    w,h=sprite.size
    s=min(target/w, target/h)
    # supersample: resize in steps for crispness
    nw,nh=max(1,round(w*s)),max(1,round(h*s))
    sp=sprite.resize((nw*4, nh*4), Image.LANCZOS).resize((nw,nh), Image.LANCZOS) if s<1 else sprite.resize((nw,nh), Image.LANCZOS)
    canvas.paste(sp, ((size-nw)//2, (size-nh)//2), sp)
    return canvas

for ek in [0.0, 1.0, 1.5]:
    sp=build(ek)
    print('edge_keep',ek,'sprite',sp.size)
    compose(sp,512).save(f'variant-{ek}.png')
