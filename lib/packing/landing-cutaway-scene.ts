/**
 * Studio cutaway, metres, not an engineering container drawing.
 * Positions of cartons still come from the solve snapshot, not from this shell.
 * Basis: Three X length, Y height, +Z toward the cut side; Blender (X, -Z, Y).
 */
export const CUTAWAY_CAMERA=[.40,.35,1] as const;
export const CUTAWAY_FRAME_ASPECT=2.18;
export const CUTAWAY_DEFAULT_DOOR=.85;
const DEFAULT_TILT=Math.PI*.62;
type V=[number,number,number];
type Mat="steel"|"frame"|"trim"|"bare"|"rubber"|"timber"|"deck";
export type Primitive = {kind:"box"|"cyl";size:V;pos:V;mat:Mat;axis?: "x"|"y"|"z"};
export type Rib = {kind:"rib";span:number;y0:number;y1:number;at:number;direction:"x"|"z";depth:number;count:number;mat:Mat};
export type Door = {hinge:V;side:1|-1;parts:(Primitive|Rib)[]};
export const CUTAWAY_MATERIALS:Record<Mat,{rgb:string;metalness:number;roughness:number;map:"steel"|"wood"|null}>={
 steel:{rgb:"#637c78",metalness:.2,roughness:.48,map:"steel"},
 frame:{rgb:"#4e6967",metalness:.3,roughness:.42,map:"steel"},
 trim:{rgb:"#849995",metalness:.22,roughness:.44,map:"steel"},
 bare:{rgb:"#7f8d88",metalness:.7,roughness:.32,map:"steel"},
 rubber:{rgb:"#202927",metalness:.02,roughness:.79,map:null},
 timber:{rgb:"#76543a",metalness:0,roughness:.64,map:"wood"},
 deck:{rgb:"#8b684b",metalness:0,roughness:.62,map:"wood"},
};
const box=(pos:V,size:V,mat:Mat):Primitive=>({kind:"box",pos,size,mat});
// Extend each face into its visible rails, rather than leaving an open
// clearance between a corrugation and a beam in the cutaway.
const seatedRib = (rib: Omit<Rib, "y0" | "y1">, lower: Primitive, upper: Primitive): Rib => {
 const seat=.004;
 return {...rib,y0:lower.pos[1]+lower.size[1]/2-seat,y1:upper.pos[1]-upper.size[1]/2+seat};
};
const cyl=(pos:V,size:V,mat:Mat,axis:"x"|"y"|"z"="y"):Primitive=>({kind:"cyl",pos,size,mat,axis});
export const doorAngle=(side:number,amount:number) => -side * DEFAULT_TILT * amount;
export function makeCutaway(d:[number,number,number]) {
 const [l,w,h]=d.map(x=>x/1000);
 const rearSill=box([0,-.034,-(w/2+.042)],[l+.11,.09,.09],"frame");
 const rearHeader=box([0,h+.052,-(w/2+.042)],[l+.13,.09,.116],"frame");
 const endSill=box([-l/2-.038,-.04,0],[.09,.101,w+.13],"frame");
 const endHeader=box([-l/2-.033,h+.049,0],[.09,.105,w+.116],"frame");
 const shell:(Primitive|Rib)[]=[
  box([0,-.027,0],[l,.054,w],"deck"),
  box([0,-.094,0],[l+.13,.08,w+.173],"frame"),
  rearSill,
  box([0,-.035, w/2+.045],[l+.11,.09,.095],"frame"),
  // Over the visible cut side only the bottom chassis remains; the roof and the near wall are optically absent.
  rearHeader,
  endHeader,
  // Painted inner lap flanges cover the corrugation pockets at the beam
  // seam. They stay entirely outside the solved cargo envelope.
  box([0,h+.001,-(w/2+.041)],[l+.044,.040,.074],"frame"),
  box([-(l/2+.043),h+.001,0],[.078,.038,w+.035],"frame"),
  seatedRib({kind:"rib",span:l,at:-(w/2+.036),direction:"x",depth:.035,count:Math.max(10,Math.round(l/.269)),mat:"steel"},rearSill,rearHeader),
  seatedRib({kind:"rib",span:w,at:-(l/2+.042),direction:"z",depth:.024,count:Math.round(w/.25),mat:"steel"},endSill,endHeader),
  box([l/2+.04,h+.057,0],[.108,.114,w+.17],"frame"),
  box([l/2+.049,-.044,0],[.108,.100,w+.17],"frame"),
  box([l/2+.042,h-.001,0],[.053,.020,w],"rubber"),
  endSill,
 ];
 for(const side of [-1,1] as const){
  shell.push(box([l/2+.048,h/2,side*(w/2+.052)],[.108,h+.085,.104],"frame"),box([l/2+.094,h/2,side*(w/2+.012)],[.015,h,.019],"rubber"));
  if(side<0)shell.push(box([-l/2-.045,h/2,side*(w/2+.04)],[.111,h+.08,.118],"frame"));
  for(const xx of [-1,1]){
   // Face, foot and cast recess overlay: visual decoration only, not an ISO die.
   shell.push(box([xx*(l/2+.044),-.099,side*(w/2+.047)],[.165,.164,.148],"bare"));
   shell.push(box([xx*(l/2+.128),-.091,side*(w/2+.047)],[.006,.058,.065],"rubber"));
   if(xx===1||side===-1){shell.push(box([xx*(l/2+.045),h+.049,side*(w/2+.047)],[.16,.134,.156],"frame"));
    shell.push(box([xx*(l/2+.126),h+.05,side*(w/2+.047)],[.006,.054,.063],"rubber"));}
  }
 }
 for(let u=.15;u<l;u+=.41)shell.push(box([u-l/2,-.141,0],[.053,.049,w+.108],"frame"));
 // Deck joints have sub-millimetre height and never change the cargo height or the solved contact plane.
 for(let k=1;k<5;k++)shell.push(box([0,.0001,-w/2+w*k/5],[l,.0002,.003],"rubber"));
 for(let k=1;k<5;k+=2)shell.push(box([(k%3===1?-.24:.22)*l,.0001,-w/2+w*(k-.5)/5],[.002,.0002,w/5],"rubber"));
 const doors:Door[]=[];
 for(const side of [-1,1] as const){
  const parts:(Primitive|Rib)[]=[];
  const leaf=w/2, from=-side*leaf;const middle=from/2;const clear=h-.116;
  parts.push(box([0,clear/2+.055,middle],[.046,clear,leaf-.022],"steel"));
  // Door panels face outward along local +X; shared roll-formed profile geometry.
  parts.push({kind:"rib",span:leaf-.128,y0:.116,y1:h-.112,at:.025,direction:"z",depth:.013,count:Math.max(3,Math.round(leaf/.22)),mat:"steel"});
  // Off-centre rib panel positions are applied by the consumer using the hinge-side middle.
  for(const z of [-.036*side,from+.029*side]){parts.push(box([.027,h/2,z],[.050,clear,.048],"frame"),box([-.019,h/2,z],[.015,clear,.018],"rubber"));}
  for(const y of [.059,h-.064])parts.push(box([.027,y,middle],[.063,.054,leaf-.012],"frame"),box([-.017,y,middle],[.017,.014,leaf],"rubber"));
  // Flexible visual perimeter returns bridge the clearances at the header,
  // threshold, hinge stile and meeting stile. The hard door panels, hinges
  // and solved container aperture are intentionally unchanged.
  parts.push(
   box([-.001,.0225,middle],[.067,.035,leaf-.010],"rubber"),
   box([-.001,h-.025,middle],[.067,.034,leaf-.010],"rubber"),
   box([.004,h/2,-side*.007],[.027,h-.016,.018],"rubber"),
   box([.004,h/2,from+side*.005],[.027,h-.016,.010],"rubber"),
  );
  for(const fraction of [.28,.71]){
   const z=from*fraction;
   parts.push(cyl([.084,h/2,z],[.018,h-.074,.018],"bare"));
   for(const y of [.17,h*.36,h*.71,h-.16])parts.push(box([.055,y,z],[.057,.050,.073],"trim"),cyl([.084,y,z],[.027,.044,.027],"bare"));
   for(const yy of [.036,h-.037])parts.push(box([.076,yy,z],[.061,.035,.06],"trim"));
   const y=h*.42;
   parts.push(box([.105,y,z+side*.081],[.040,.028,.194],"bare"));
   parts.push(box([.10,y,z+side*.173],[.058,.046,.030],"frame"));
  }
  for(const y of [.24,h*.49,h-.25]){
   parts.push(box([.069,y,-side*.064],[.058,.087,.134],"frame"));
   parts.push(cyl([.065,y,side*.008],[.031,.105,.031],"bare"));
   for(const dz of [-.023,.023])parts.push(cyl([.098,y,-side*.093+dz],[.014,.009,.014],"bare","x"));
  }
  doors.push({hinge:[l/2+.10,0,side*w/2],side,parts});
 }
 return {l,w,h,shell,doors};
}
const dot=(a:V,b:V)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const norm=(v:V):V=>{const s=Math.hypot(...v);return [v[0]/s,v[1]/s,v[2]/s];};
const cross=(a:V,b:V):V=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export function cutawayFrame(dims:[number,number,number],view:V=[...CUTAWAY_CAMERA]) {
 const [l,w,h]=dims.map(n=>n/1000);
 const direction=norm(view),right=norm(cross([0,1,0],direction)),up=cross(direction,right);
 const vertices:V[]=[];
 for(const x of [-l/2-.18,l/2+w*.53+.18])for(const y of [-.46,h+.16])for(const z of [-w/2-.13,w/2+.13])vertices.push([x,y,z]);
 const X=vertices.map(v=>dot(v,right)),Y=vertices.map(v=>dot(v,up));
 const minX=Math.min(...X),maxX=Math.max(...X),minY=Math.min(...Y),maxY=Math.max(...Y);
 const x=(minX+maxX)*.5,y=(minY+maxY)*.5;
 const target:V=[right[0]*x+up[0]*y,right[1]*x+up[1]*y,right[2]*x+up[2]*y];
 const width=(maxX-minX)*1.055,height=(maxY-minY)*1.025;
 const camera:V=[target[0]+direction[0]*25,target[1]+direction[1]*25,target[2]+direction[2]*25];
 return {target,width,height,camera,direction};
}
/** Physically positioned contact-preserving outer geometry, shared by raster and interactive preview. */
export function cartonPose(b:{x:number;y:number;z:number;dx:number;dy:number;dz:number},l:number,w:number){
 const size:V=[b.dx/1000,b.dz/1000,b.dy/1000];
 const center:V=[(b.x+b.dx/2)/1000-l/2,(b.z+b.dz/2)/1000,(b.y+b.dy/2)/1000-w/2];
 return {size,center};
}
/** Open corrugated face, quads + coordinates. Offset is along length/width, not thickness. */
export function ribSurface(r:Rib,offset=0){
 const verts:V[]=[];const triangles:number[]=[];
 const step=r.span/r.count;
 for(let i=0;i<=r.count;i++){
  const coords=i===r.count?[[0,0]]:[[0,0],[.18,0],[.29,1],[.68,1],[.82,0]];
  for(const [u,depth] of coords){
   const along=-r.span/2+(i+u)*step+offset,back=r.at+(r.at<0?-1:1)*r.depth*depth;
   if(r.direction==="x")verts.push([along,r.y0,back],[along,r.y1,back]);
   else verts.push([back,r.y0,along],[back,r.y1,along]);
  }
 }
 for(let i=0;i<verts.length-2;i+=2)triangles.push(i,i+2,i+3,i,i+3,i+1);
 return {verts,triangles};
}
export const CARTON_ATLAS_VARIANTS=["#e8d0a4","#cebc9b","#a9c0b0","#e9be9a","#bbc9af","#ddd0b0"] as const;

/**
 * Closed demo crate: visually recessed plywood panels plus flush wood edging.
 * All cladding is inside the same W/L/H box. This is not packaging engineering
 * evidence, no skids are added, and the fit/weight comes from the original solve.
 */
export function crateCladding(b:{center:V;size:V}){
 const skin=.011;
 const railWidth=.055;
 const core:V=b.size.map(n=>Math.max(n-2*skin,n*.8)) as V;
 const edging:{pos:V;size:V}[]=[];
 for(const axis of [0,1,2] as const){
   const pair=([0,1,2] as const).filter(x=>x!==axis);
   const [u,v]=pair;
   const width=Math.min(railWidth,b.size[u]*.14,b.size[v]*.14);
   for(const side of [-1,1]){
     const panelOrigin=[...b.center] as V;
     panelOrigin[axis]+=side*(b.size[axis]/2-skin/2);
     for(const edge of [-1,1]){
       const a=[...panelOrigin] as V,sa=[skin,skin,skin] as V;
       a[v]+=edge*(b.size[v]/2-width/2);sa[u]=b.size[u];sa[v]=width;
       edging.push({pos:a,size:sa});
       const p=[...panelOrigin] as V,t=[skin,skin,skin] as V;
       p[u]+=edge*(b.size[u]/2-width/2);t[u]=width;t[v]=b.size[v]-2*width;
       edging.push({pos:p,size:t});
     }
   }
 }
 return {core,edging};
}
