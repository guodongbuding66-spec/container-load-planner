"""Original deterministic tileable PBR maps. No imported imagery or external assets."""
from pathlib import Path
from PIL import Image
import numpy as np
import json, sys

N=384
root=Path(sys.argv[1]) if len(sys.argv)>1 else Path(__file__).resolve().parent/'maps'
root.mkdir(parents=True,exist_ok=True)
rng=np.random.default_rng(0xCA260)
def canon(a):
    s=float(a.std())
    return np.tanh((a-a.mean())/max(s,1e-9))
def noise(sx,sy,weight=1):
    a=rng.standard_normal((N,N))
    f=np.fft.fftfreq(N)*N
    passband=np.exp(-.5*((f[None,:]/sx)**2+(f[:,None]/sy)**2))
    return weight*canon(np.fft.ifft2(np.fft.fft2(a)*passband).real)
X,Y=np.meshgrid(np.arange(N)/N,np.arange(N)/N)
fiber=noise(11,156)
paper=.48*fiber+.25*noise(108,168)+.17*noise(9,13)+.10*noise(130,150)
plyPhase=(23*Y+0.34*noise(3,15)+0.19*noise(7,10))*2*np.pi
wood=.43*np.sin(plyPhase) + .12*np.cos(2*plyPhase)+.19*noise(6,120)+.11*noise(18,58)+.15*noise(4,6)
speck=noise(140,140)
steel=.38*noise(13,13)+.43*noise(120,120)+.09*noise(3,3)+.10*noise(45,81)
zinc=.30*noise(31,31)+.40*noise(90,90)+.30*noise(170,45)
rubber=.55*noise(157,157)+.31*noise(66,66)+.14*noise(14,23)
profiles=[
 dict(id='kraft', rgb=(177,123,80), signal=paper, chroma=(19,18,17), r=.80, rv=.10, metal=0, bump=0.19, tileMm=[340,340]),
 dict(id='marine-plywood', rgb=(121,85,52), signal=wood, chroma=(28,23,20), r=.60, rv=.14, metal=0, bump=0.24, tileMm=[420,250]),
 dict(id='painted-steel', rgb=(49,92,100), signal=steel, chroma=(8,10,11), r=.48, rv=.11, metal=.07, bump=.10, tileMm=[380,380]),
 dict(id='galvanized-steel', rgb=(145,153,156), signal=zinc, chroma=(17,17,16), r=.38, rv=.14, metal=.91, bump=.12, tileMm=[160,160]),
 dict(id='rubber-gasket', rgb=(33,40,43), signal=rubber, chroma=(7,8,7), r=.85, rv=.06, metal=0, bump=.13, tileMm=[130,130]),
]
meta=[]
def encode(s): return np.rint(np.clip(s,0,1)*255).astype('uint8')
for p in profiles:
    h=p['signal']
    rgb=np.rint(np.clip(np.asarray(p['rgb'])[None,None,:]+h[:,:,None]*np.asarray(p['chroma'])[None,None,:],0,255)).astype('uint8')
    dx=(np.roll(h,-1,axis=1)-np.roll(h,1,axis=1))*p['bump']
    dy=(np.roll(h,-1,axis=0)-np.roll(h,1,axis=0))*p['bump']
    v=np.stack((-dx,dy,np.ones_like(dx)),axis=-1)
    v/=np.linalg.norm(v,axis=-1,keepdims=True)
    normal=encode(v*.5+.5)
    orm=encode(np.stack((np.ones_like(h),np.clip(p['r']+p['rv']*(.65*h+.35*speck),.10,.98),np.full_like(h,p['metal'])),axis=-1))
    paths={}
    for kind,val in [('basecolor',rgb),('normal-gl',normal),('orm',orm)]:
        name=f"{p['id']}-{kind}.webp"
        path=root/name
        Image.fromarray(val).save(path,'WEBP',lossless=True,method=6)
        assert np.array_equal(np.array(Image.open(path)),val)
        paths[kind]={'file':name,'bytes':path.stat().st_size,'colorSpace':'sRGB' if kind=='basecolor' else 'linear'}
    # Across-repeat transitions must have similar amplitude as adjacent pixels.
    seam_h=float(np.abs(rgb[:,0,:].astype(float)-rgb[:,-1,:]).mean())
    inner_h=float(np.abs(np.diff(rgb.astype(float),axis=1)).mean())
    seam_v=float(np.abs(rgb[0,:,:].astype(float)-rgb[-1,:,:]).mean())
    inner_v=float(np.abs(np.diff(rgb.astype(float),axis=0)).mean())
    assert seam_h<1.6*inner_h+1 and seam_v<1.6*inner_v+1,(p['id'],seam_h,inner_h,seam_v,inner_v)
    meta.append({'material':p['id'],'tileMm':p['tileMm'],'size':[N,N],'files':paths,'checks':{'horizontalSeam':round(seam_h,2),'horizontalAdjacent':round(inner_h,2),'verticalSeam':round(seam_v,2),'verticalAdjacent':round(inner_v,2)}})
(root/'materials.json').write_text(json.dumps({'maps':meta,'rights':'Original generated assets; no acquired content.','channelNotes':'R=AO neutral, G=roughness, B=metalness. Tangent-space normal OpenGL. Only color map is sRGB; all data maps remain linear.'},indent=2))
print(sum(f['bytes'] for p in meta for f in p['files'].values()), 'total bytes')
