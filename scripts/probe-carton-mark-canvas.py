"""Actual Chromium Canvas2D tests of the source physical-transform helper. No Three/React rendering."""
from pathlib import Path
import json, subprocess, os
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent.parent
out=Path(os.getenv('QA_CANVAS_OUTPUT',root/'docs/qa-v4.1.17/canvas'));out.mkdir(parents=True,exist_ok=True)
# Import the actual TypeScript module in Node, not a reimplementation.
js='''import {cartonMarkPlacement,cartonMarkFace,CARTON_FACE_BASES} from './lib/packing/carton-mark-placement.ts';
const cases=[]; const dimensions={L:1200,W:800,H:600};
for(const code of ['LWH','LHW','WLH','WHL','HLW','HWL']){
 const a=[...code].map(c=>'LWH'.indexOf(c)),sign=((a[0]>a[1])+(a[0]>a[2])+(a[1]>a[2]))%2?-1:1;
 for(const x of [-1,1])for(const y of [-1,1])for(const z of [-1,1]){
  if(x*y*z!==sign)continue;const signs=[x,y,z],dims=[0,2,1].map(i=>dimensions[code[i]]);
  for(const [i,b] of CARTON_FACE_BASES.entries()){
   const map=cartonMarkFace(code,signs,i);if(!map.face)continue;
   for(const kind of ['normal','oversize','thin']){
    const [fw,fh,pw,ph,mw,mh]=kind==='normal'?[dims[b.horizontal],dims[b.vertical],321,173,250,80]:kind==='oversize'?[100,60,99,57,250,80]:[1500,20,320,16,90,15];
    const p=cartonMarkPlacement(fw,fh,pw,ph,mw,mh,map.rotation);cases.push({id:[code,signs.join(','),i,kind].join('/'),rotation:map.rotation,pw,ph,fw,fh,mw,mh,p});
   }
  }
 }
}console.log(JSON.stringify(cases));'''
cases=json.loads(subprocess.check_output(['node','--experimental-strip-types','--input-type=module','-e',js],cwd=root,text=True,stderr=subprocess.DEVNULL))
with sync_playwright() as playwright:
 browser=playwright.chromium.launch(executable_path=os.environ.get('CHROMIUM_EXECUTABLE','/usr/lib/chromium/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'],timeout=15000)
 page=browser.new_page(viewport={'width':1120,'height':800})
 page.set_content('''<!DOCTYPE html><html lang="en"><head><style>body{font:15px system-ui;background:#f3f5f7;color:#152b36;margin:32px}h1{font-size:24px}main{display:grid;grid-template-columns:1fr 1fr;gap:18px}.sample{border:1px solid #c7d0d5;background:white;padding:16px;border-radius:6px}canvas{display:block;margin:12px auto;max-width:100%;border:1px solid #b8c3c8}small{color:#586674}</style></head><body><h1>Carton artwork — signed physical mapping</h1><p>Chromium Canvas2D fixture · source placement matrix · not WebGL or full app</p><main></main></body></html>''')
 result=page.evaluate('''cases=>{
  const issues=[],shown=new Set(),colors=[[230,40,40],[30,180,70],[30,80,230],[230,170,20]];
  const stamp=document.createElement('canvas');stamp.width=200;stamp.height=100;const sc=stamp.getContext('2d');colors.forEach((c,i)=>{sc.fillStyle=`rgb(${c.join(',')})`;sc.fillRect(i%2*100,Math.floor(i/2)*50,100,50)});
  for(const test of cases){const {p,pw,ph,rotation}=test,c=document.createElement('canvas');c.width=pw;c.height=ph;const ctx=c.getContext('2d');ctx.fillStyle='#b49b74';ctx.fillRect(0,0,pw,ph);ctx.save();ctx.transform(...p.matrix);ctx.imageSmoothingEnabled=false;ctx.drawImage(stamp,-p.width/2,-p.height/2,p.width,p.height);ctx.restore();
   // Quarter sample points are derived independently by rotating the physical point then converting mm into px.
   const rot=(x,y)=>rotation===0?[x,y]:rotation===90?[-y,x]:rotation===180?[-x,-y]:[y,-x];
   const turn=rotation%180!==0,fit=Math.min(1,test.fw/(turn?test.mh:test.mw),test.fh/(turn?test.mw:test.mh));
   const xs=pw/test.fw,ys=ph/test.fh;
   // Some extremely thin faces are subpixel. Test only corners of quadrants at least 0.75px from a color boundary.
   let checked=0;for(let i=0;i<4;i++){const [rx,ry]=rot((i%2===0?-1:1)*test.mw*fit/4,(i<2?-1:1)*test.mh*fit/4);const x=Math.floor(pw/2+rx*xs),y=Math.floor(ph/2+ry*ys);const wpx=(turn?test.mh: test.mw)*fit*xs,hpx=(turn?test.mw:test.mh)*fit*ys;if(Math.min(wpx,hpx)<6)continue;const a=ctx.getImageData(x,y,1,1).data;if(colors[i].some((v,j)=>Math.abs(v-a[j])>20))issues.push({id:test.id,quadrant:i,expected:colors[i],actual:Array.from(a)});checked++}
   if(test.id.endsWith('/normal')&&!shown.has(rotation)){shown.add(rotation);const d=document.createElement('div');d.className='sample';d.innerHTML=`<strong>${rotation}° · ${test.id.split('/')[0]}</strong><br><small>250 × 80 mm label · 4 orientation reference colors</small>`;d.append(c);document.querySelector('main').append(d)}
   test.checked=checked;
  }return {scope:'Source placement helper + Chromium Canvas2D; not Three.js, actual labels, or full app',total:cases.length,pixelChecked:cases.filter(c=>c.checked===4).length,quadrants:cases.reduce((s,c)=>s+c.checked,0),issues};
 }''',cases)
 page.screenshot(path=str(out/'rotation-canvas.png'))
 browser.close()
(out/'results.json').write_text(json.dumps(result,indent=2))
print(json.dumps(result,indent=2));raise SystemExit(bool(result['issues']) or result['pixelChecked']==0)
