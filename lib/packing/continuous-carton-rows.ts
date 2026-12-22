import { TRANSPORT_WALL_VOID_REVIEW_MM } from "./transport-gaps";
import type { PlacedBox, ProductInput } from "./types";

type Face = { dx: number; dy: number; dz: number; label: string };
type Option = { product: ProductInput; face: Face; cols: number; rows: number; layers: number;
  tallRows: number; width: number; length: number; firstHeight: number; lastHeight: number; mass: number; moment: number };
type Options = { space: { length: number; width: number; height: number; doorWidth: number; doorHeight: number };
  products: ProductInput[]; clearance: number; doorLeft: number; faces: (p: ProductInput) => Face[];
  layers: (p: ProductInput, f: Face, count: number) => number;
  make: (p: ProductInput, i: number, pt: {x:number;y:number;z:number}, face: Face, layer:number) => PlacedBox };
const EPS = 1e-4;

/** Complete, homogeneous full-width rows. Width and height never increase toward the rear:
 * each occupied horizontal ray meets one uninterrupted cargo interval. Search only for small,
 * complete loose orders; if the bounded search finds nothing it changes nothing. */
export function continuousCartonRows({space:s, products, clearance, doorLeft, faces, layers, make}:Options,
  accept: (boxes:PlacedBox[]) => PlacedBox[] | undefined): PlacedBox[] | undefined {
  if (products.length < 2 || products.length > 4) return;
  const choices = products.map(p => {
    const options:Option[] = [];
    for (const f of faces(p)) {
      if (f.dz!==p.height || f.dy<=0 || f.dx<=0 || f.dz<=0) continue;
      const maxCols = Math.min(p.quantity,Math.floor((s.doorWidth+EPS)/f.dy));
      const maxLayers = layers(p,f,Math.floor((Math.min(s.height,s.doorHeight)+EPS)/f.dz));
      for(let cols=1; cols<=maxCols; cols++) {
        if(p.quantity%cols)continue;
        const width=cols*f.dy,y=(s.width-width)/2,stacks=p.quantity/cols;
        if(y<doorLeft-EPS || y+width>doorLeft+s.doorWidth+EPS || y+clearance>=TRANSPORT_WALL_VOID_REVIEW_MM-EPS)continue;
        const maxRows=Math.min(24,stacks,Math.floor((s.length+EPS)/f.dx));
        for(let rows=1; rows<=maxRows; rows++) {
          const levels=Math.floor(stacks/rows), tallRows=stacks%rows, top=levels+Number(tallRows>0);
          if(top>maxLayers)continue;
          // Row centers (i+.5) sum to n²/2. Any extra layer is on the contiguous front rows.
          options.push({product:p,face:f,cols,rows,layers:levels,tallRows,width,length:rows*f.dx,
            firstHeight:top*f.dz,lastHeight:levels*f.dz,mass:p.quantity*p.weight,
            moment:p.weight*cols*f.dx*(levels*rows*rows+tallRows*tallRows)/2});
        }
      }
    }
    return options;
  });
  if (choices.some(c=>!c.length)) return;
  const mass=products.reduce((a,p)=>a+p.quantity*p.weight,0);
  if(!mass)return;
  // A fixed iteration budget, independent of machine speed. Prune in compressed row space
  // and only send up to four full proposals through the normal physical acceptance gates.
  let work=0;
  const ranked:{groups:Option[];score:number}[]=[];
  function visit(selected:Option[], mask:number, length:number, moment:number) {
    if(selected.length===products.length){
      const cg=moment/mass/s.length, minWidth=selected.at(-1)!.width;
      if(cg<.4 || cg>.6)return;
      const score=(s.width-minWidth)/2 + Math.abs(cg-.5)*s.width;
      if(ranked.length===4 && score>=ranked[3].score)return;
      ranked.push({groups:[...selected],score}); ranked.sort((a,b)=>a.score-b.score); ranked.splice(4);
      return;
    }
    const prev=selected.at(-1);
    for(let i=0;i<choices.length;i++)if(!(mask&(1<<i)))for(const o of choices[i]){
      if(++work>20000)return;
      if(length+o.length>s.length+EPS || (prev && (prev.width+EPS<o.width || prev.lastHeight+EPS<o.firstHeight)))continue;
      selected.push(o);visit(selected,mask|(1<<i),length+o.length,moment+length*o.mass+o.moment);selected.pop();
    }
  }
  visit([],0,0,0);
  for(const {groups} of ranked){
    let x=0;const boxes:PlacedBox[]=[];
    for(const o of groups)for(let r=0;r<o.rows;r++,x+=o.face.dx)for(let j=0;j<o.cols;j++)
      for(let k=0;k<o.layers+Number(r<o.tallRows);k++) boxes.push(make(o.product,boxes.length,
        {x,y:(s.width-o.width)/2+j*o.face.dy,z:k*o.face.dz},o.face,k+1));
    const result=accept(boxes);
    if(result)return result;
  }
}
