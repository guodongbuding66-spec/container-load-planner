"""Build the offline CargoFit kraft tile from ambientCG CardboardSet001 CC0.
Usage: python3 scripts/prepare-scanned-carton.py /path/to/CardboardSet001_1K-JPG.zip
"""
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile
import sys
import numpy as np
from PIL import Image

out=Path(__file__).absolute().parents[1]/"public/workbench-pbr"
out.mkdir(parents=True,exist_ok=True)
crop=(830,572,974,716) # intact, unprinted liner of the lower-right specimen
with ZipFile(sys.argv[1]) as z:
    def channel(name):
        file=next(n for n in z.namelist() if n.endswith('_'+name+'.jpg'))
        return np.array(Image.open(BytesIO(z.read(file))).convert("RGB").crop(crop)).astype(float)
    color=channel("Color")
    normal=channel("NormalGL")/127.5-1
    rough=channel("Roughness")[:,:,0]/255.

def mirror(a,flip_x=1,flip_y=1):
    a=np.concatenate((a,a[:,::-1]*flip_x),axis=1)
    return np.concatenate((a,a[::-1]*flip_y),axis=0)
def save(name,a):
    Image.fromarray(np.clip(np.rint(a),0,255).astype(np.uint8)).save(out/name,lossless=True,method=6)
# Keep actual photographed fiber/color variation; remove broad lighting bias of the scan.
target=np.array([178,135,87])
color=target+(color-color.mean(axis=(0,1)))*1.15
color=mirror(color)
win=np.minimum(1,np.minimum(np.arange(normal.shape[0]),np.arange(normal.shape[0])[::-1])/7)
normal[:,:,0]*=win[None,:];normal[:,:,1]*=win[:,None]
normal[:,:,:2]*=1.15
normal=mirror(normal,np.array([-1,1,1]),np.array([1,-1,1]))
normal=normal/np.maximum(np.linalg.norm(normal,axis=2,keepdims=True),1e-5)
rough=mirror(np.clip(.83+(rough-rough.mean())*.60,.7,.94))
orm=np.stack((np.ones_like(rough),rough,np.zeros_like(rough)),axis=-1)
save('kraft-basecolor.webp',color)
save('kraft-normal-gl.webp',(normal+1)*127.5)
save('kraft-orm.webp',orm*255)
