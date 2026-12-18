from PIL import Image
from pathlib import Path
import numpy as np,json,sys
root=Path(__file__).resolve().parent
origin=Path(sys.argv[1]) if len(sys.argv)>1 else root/'maps'
dest=Path(sys.argv[2]) if len(sys.argv)>2 else root/'maps-mobile'
dest.mkdir(parents=True,exist_ok=True)
meta=json.loads((origin/'materials.json').read_text())
for item in meta['maps']:
    item['size']=[192,192]
    for k,v in item['files'].items():
        image=Image.open(origin/v['file']).resize((192,192),Image.Resampling.BOX)
        if k=='normal-gl':
            data=np.asarray(image,dtype=float)/127.5-1
            data/=np.linalg.norm(data,axis=2,keepdims=True)
            image=Image.fromarray(np.rint((data*.5+.5)*255).astype('uint8'))
        out=dest/v['file']
        image.save(out, 'WEBP', **({'quality':85,'method':6} if k=='basecolor' else {'lossless':True,'method':6}))
        v['bytes']=out.stat().st_size
    # Only the source set carries the exact source-pixel seam check.
    item.pop('checks',None)
(dest/'materials.json').write_text(json.dumps(meta,indent=2))
print(sum(f['bytes'] for p in meta['maps'] for f in p['files'].values()))
