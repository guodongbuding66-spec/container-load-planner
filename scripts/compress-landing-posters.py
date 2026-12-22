#!/usr/bin/env python3
"""Downsample native Cycles RGB renders, do not inject new art or synthetic motion.
  python scripts/compress-landing-posters.py render/refined public/landing-studio
"""
from pathlib import Path
from PIL import Image
import sys,json,hashlib
src,dst=map(Path,sys.argv[1:3]);dst.mkdir(parents=True,exist_ok=True)
proof=[]
names=['compact-grid','shed-kit','pallet-crate','mixed-loose']
night=['night-wide','night-door','night-layer']
present=[name for name in night if (src/f'{name}.png').is_file()]
if present and present!=night:
 raise ValueError("Expected all three native night camera shots")
for name in names+present:
 with Image.open(src/f'{name}.png') as im:
  if im.mode!="RGB":raise ValueError("Author raster is not RGB")
  # The responsive compact-grid and first night camera carry the stricter
  # initial-load cache budget (less than 16,000 bytes). Use the original
  # render and preserve dimensions; full-size PBR renders are unchanged.
  small_q,small_limit={'compact-grid':(84,15_999),'night-wide':(80,15_999)}.get(name,(86,125_000))
  for width,suffix,q,limit in [(im.width,'',86,420_000),(720,'-small',small_q,small_limit)]:
   height=round(im.height*width/im.width)
   pic=im.resize((width,height),Image.Resampling.LANCZOS)
   rel=(Path("night") if name.startswith("night-") else Path("."))/f"{name}{suffix}.webp"
   path=dst/rel;path.parent.mkdir(parents=True,exist_ok=True)
   pic.save(path,"WEBP",quality=q,method=6)
   data=path.read_bytes()
   with Image.open(path) as readback:
    if readback.size!=(width,height):raise ValueError("Unexpected responsive raster dimensions")
   if len(data)>limit:raise ValueError(f"Poster {path} exceeds {limit} bytes")
   proof.append(dict(asset=rel.as_posix(),width=width,height=height,bytes=len(data),sha256=hashlib.sha256(data).hexdigest()))
(dst/'poster-manifest.json').write_text(json.dumps({'source':'Original CargoFit Cycles synthetic-geometry cutaway, supplied fixture coordinates verbatim. Camera, texture creation and rendering source are under scripts/.','assets':proof},indent=2)+'\n')
print(json.dumps(proof,indent=2))
