import type {PlacedBox} from "./types";

type CourseTrial={
  lead:PlacedBox[];
  middle:PlacedBox[];
  deck:PlacedBox[];
  tail:PlacedBox[];
  cross:PlacedBox[];
  side:PlacedBox[];
  upper:PlacedBox[];
  x:number;
  rearX:number;
  inset:number;
  copies:number;
  levels:number;
  headLayers:number;
  upperLayers:number;
  ceiling:number;
  clearance:number;
  room:number;
};

/** Two consecutive rows sometimes each have one long, tall outside
 * column. Pair those columns in the centre of the first row. This
 * closes the deep lateral slit above the shorter columns, and lets
 * the whole following deck start flush against a uniform second row.
 * Only translate intact columns, retaining the order within each. */
function pairTallColumns(boxes:PlacedBox[],row:CourseTrial,baseStart:number,rearStart:number){
  const middleStart=baseStart-row.middle.length;
  const columns=new Map<string,PlacedBox[]>();
  for(const b of boxes.slice(middleStart,baseStart)){
    const key=b.x+"/"+b.y;
    if(!columns.has(key))columns.set(key,[]);
    columns.get(key)!.push(b);
  }
  const ordered=[...columns.values()].sort((a,b)=>b[0].dx-a[0].dx);
  const lanes=ordered.length/2;
  if(lanes<4||lanes%2||lanes>10)return;
  const long=ordered[0][0],short=ordered[2][0];
  if(long.dx<=short.dx||long.dy>=short.dy||!ordered.every((col,i)=>{
    const ref=i<2?long:short;
    return col.every((b,k)=>b.productId===ref.productId&&b.dx===ref.dx&&b.dy===ref.dy&&b.z===k*ref.dz);
  }))return;
  if(ordered[0].length*long.dz<=ordered[2].length*short.dz)return;
  const y0=row.cross[0].y+(row.cross[0].dy+row.side[0].dy-lanes*short.dy)/2;
  const x0=Math.min(...boxes.slice(middleStart,baseStart).map(b=>b.x));
  const line=x0+long.dx;
  const next=boxes.slice(0,middleStart);
  let cursor=2;
  for(let n=0;n<2;n++){
    let y=y0+(n?0:short.dy-long.dy);
    for(let j=0;j<lanes;j++){
      const central=!n&&(j===lanes/2-1||j===lanes/2);
      const column=ordered[central?j-lanes/2+1:cursor++];
      // Keep the first leading edge flat. Aligning the other edge
      // instead would add its recess to that of the preceding cap.
      for(const b of column)next.push({...b,x:n?line:x0,y});
      y+=column[0].dy;
    }
  }
  for(let i=baseStart;i<rearStart;i++)next.push({...boxes[i],x:line+short.dx});
  return next.concat(boxes.slice(rearStart));
}

/** Move rows of light cartons from the last stack to the top of a loaded
 * bridge. The heavy upper course can then descend by the same height. If
 * the deck has room for turned cartons, also try moving its single cap to
 * the tail and replacing it with short courses from the transverse run.
 * These are raw coordinate proposals. The caller checks allowed turns,
 * support, weight, access, gaps and measured load limits on each one. */
export function* transferCourses(row:CourseTrial,allow:()=>boolean,fillLast=false){
  const {lead,middle,deck,tail,cross,side,upper,x,rearX,inset,copies,levels,headLayers,upperLayers,ceiling}=row;
  const a=cross[0],b=side[0],u=upper[0];
  const end=tail.filter(t=>t.productId===b.productId);
  const feet=end.filter(t=>!t.z).sort((a,b)=>a.y-b.y);
  const rest=tail.filter(t=>t.productId!==b.productId);
  const lanes=feet.length;
  if(!lanes||lanes>8||rest.length!==1||!end.every(t=>
    t.dx===b.dx&&t.dy===b.dy&&t.dz===b.dz&&t.x===feet[0].x)||
    !feet.every((t,i)=>t.y===feet[0].y+i*b.dy))return;
  const cap=rest[0],lastX=feet[0].x;
  const span=a.dy+b.dy,recess=copies*a.dx-b.dx;
  const donorWidth=lanes*b.dy;
  if(donorWidth>span||upper.length*u.dy!==span*upperLayers)return;
  const firstY=a.y+(span-donorWidth)/2;
  // Off-centre copies can shift a part of the load toward a stronger
  // parallel lane. Do not expose the top face of the preceding wall.
  const endWall=lead.filter(t=>t.x+t.dx===x);
  const edge=Math.min(a.y+span-donorWidth,...endWall.map(t=>t.y));
  const offsets=new Set([firstY,edge,2*firstY-edge]);
  const peak=Math.max(...deck.map(t=>t.z+t.dz));
  const roof=deck.filter(t=>t.z+t.dz===peak);
  const crown=roof[0];
  const shelf=deck.filter(t=>t.z+t.dz===crown.z);
  const shelfX=Math.max(...shelf.map(t=>t.x));
  const shelfY=Math.min(...shelf.map(t=>t.y));
  const breadth=Math.max(...shelf.map(t=>t.y+t.dy))-shelfY;
  const places=Math.floor(breadth/a.dx);
  const canTurn=roof.length===1&&places>0&&places<=8&&
    shelf.every(t=>t.x+t.dx>=shelfX+a.dy)&&cap.dx<=b.dx&&cap.dy<=b.dy&&
    crown.dx<=b.dx&&crown.dy<=donorWidth&&(a.orientation==="WLH"||a.orientation==="LWH");
  const maxLayers=canTurn?Math.min(6,Math.floor((ceiling-crown.z)/a.dz)):0;
  const pool=side.concat(end);

  // A deep cap on a high deck bears down on only a few columns. Try
  // moving the complete shelf to a short, even tail instead. The head
  // bridge takes the narrow cap and its displaced cartons can close a
  // partial course of light cartons on the deck. A transverse run can
  // then descend by several courses and share the broad crown.
  const plank=shelf[0];
  if(!fillLast&&canTurn&&plank&&b.dy===a.dx&&b.dx<=a.dy&&
    (plank.orientation==="LWH"||plank.orientation==="WLH")&&plank.dx<=donorWidth&&
    shelf.every(t=>t.productId===plank.productId&&t.dx===plank.dx&&t.dy===plank.dy&&t.z===plank.z)){
    const base=deck.filter(t=>t!==crown&&!shelf.includes(t));
    const pairs=Math.min(shelf.length,Math.floor(b.dx/plank.dy));
    const supports=base.filter(t=>t.z+t.dz===plank.z).sort((a,b)=>a.y-b.y);
    const edge=supports.at(-1);
    // N equal lanes on N+1 identical columns. Dividing the unused
    // breadth into N+1 equal spaces leaves the same bearing overlap
    // on each column. Only try this on an uninterrupted level surface.
    const spacing=places>1&&supports.length===places+1&&supports.every((t,i)=>
      t.y===supports[0].y+i*t.dy&&t.dy===supports[0].dy&&t.productId===supports[0].productId&&
      t.x+t.dx>=shelfX+a.dy) ? Math.floor(supports[0].dy-places*a.dx/(places+1)) : 0;
    const maxDepth=Math.min(6,Math.floor((ceiling-plank.z)/a.dz));
    const short=headLayers-Math.floor(cap.dz/b.dz);
    const height=upperLayers*u.dz;
    const turned=(t:PlacedBox):PlacedBox=>({...t,dx:t.dy,dy:t.dx,orientation:t.orientation==="WLH"?"LWH":"WLH"});
    let budget=24;
    if(pairs>0&&shelf.length%pairs===0&&short>0&&height+short*b.dz+cap.dz<=ceiling){
      const strata=shelf.length/pairs;
      for(let depth=maxDepth;depth>0;depth--)for(let fill=0;fill<places;fill++){
        const rear=(cross.length-depth*places+fill)/copies;
        const tailDepth=(pool.length-(lanes-1)*headLayers-short-fill-rear)/lanes;
        if(!Number.isInteger(rear)||!Number.isInteger(tailDepth)||rear<1||tailDepth<1||
          rear*a.dz+crown.dz>ceiling||tailDepth*b.dz+strata*plank.dz>rear*a.dz)continue;
        // Shift a heavier outside lane until its load is shared equally
        // between the two outer support columns. For outer overlap q,
        // A*q = A*(width-q) + B*(columnWidth-width+q). Retain the centred
        // proposal too, since the other columns and wall voids also matter.
        const starts=new Set([shelfY+(breadth-places*a.dx)/2]);
        const heavy=depth*a.weight,light=heavy-a.weight+b.weight;
        if(edge&&fill===places-1&&fill>0&&heavy>light){
          const q=Math.floor((a.dx*(heavy-light)+edge.dy*light)/(2*heavy-light));
          const start=edge.y+q-places*a.dx;
          if(start>=a.y&&start+places*a.dx<=a.y+span)starts.add(start);
        }
        for(const start of starts)for(const y of offsets){
          if(y<a.y||y+donorWidth>a.y+span||budget<=0)continue;
          if(!allow())return;
          budget--;
          const next=lead.slice();
          let s=0,c=0;
          const run=(count:number,x:number,y:number,height=0,layer=1)=>{
            for(let i=0;i<count;i++)next.push({...pool[s++],x,y,z:height+i*b.dz,layer:layer+i});
          };
          for(let i=0;i<upper.length;i++){
            const h=i%upperLayers;
            next.push({...upper[i],x,y:a.y+Math.floor(i/upperLayers)*u.dy,z:h*u.dz,layer:h+1});
          }
          const low=y<firstY;
          const capLane=low?0:lanes-1;
          for(let j=0;j<lanes;j++)run(j===capLane?short:headLayers,x,y+j*b.dy,height,upperLayers+1);
          next.push({...cap,x,y:y+capLane*b.dy+(low?b.dy-cap.dy:0),z:height+short*b.dz,layer:upperLayers+short+1});
          for(const t of middle)next.push({...t,x:t.x-inset});
          const baseStart=next.length;
          for(const t of base)next.push({...t,x:t.x-inset});
          const topStart=next.length;
          for(let j=0;j<places;j++){
            const laneY=start+j*a.dx;
            const count=depth-Number(j<fill);
            for(let i=0;i<count;i++)next.push({...turned(cross[c++]),x:shelfX-inset,y:laneY,
              z:plank.z+i*a.dz,layer:plank.layer+i});
            if(j<fill)run(1,shelfX-inset,laneY,plank.z+count*a.dz,plank.layer+count);
          }
          const rearStart=next.length;
          const anchor=rearX-inset;
          for(let j=0;j<copies;j++)for(let i=0;i<rear;i++)
            next.push({...cross[c++],x:anchor+j*a.dx,z:i*a.dz,layer:i+1});
          run(rear,anchor+recess,b.y);
          next.push({...crown,x:anchor+recess,y:a.y+(span-crown.dy)/2,z:rear*b.dz,layer:rear+1});
          for(const f of feet)run(tailDepth,lastX-inset,f.y);
          for(let i=0;i<shelf.length;i++){
            const h=i%strata;
            next.push({...turned(shelf[i]),x:lastX-inset+Math.floor(i/strata)*plank.dy,
              y:feet[0].y+(donorWidth-plank.dx)/2,z:tailDepth*b.dz+h*plank.dz,layer:tailDepth+h+1});
          }
          if(s!==pool.length||c!==cross.length)continue;
          yield next;
          if(fill||spacing<=0||budget<=0||!allow())continue;
          budget--;
          const spread=next.map((t,i)=>{
            if(i<topStart||i>=rearStart)return t;
            const lane=Math.floor((i-topStart)/depth);
            return {...t,y:supports[0].y+spacing+lane*(a.dx+spacing)};
          });
          const paired=pairTallColumns(spread,row,baseStart,rearStart);
          if(paired){
            // A crown spanning a heavy transverse stack and a lighter
            // side stack can transfer load towards the latter. Stay
            // inside the existing lateral inset and the joint platform.
            const centre=a.y+span/2;
            const low=Math.max(0,...lead.filter(t=>t.dy>span/2).map(t=>Math.min(t.y,2*centre-t.y-t.dy)));
            const at=rearStart+(copies+1)*rear;
            const cap=paired[at];
            const shift=Math.min(low-cap.y,centre+span/2-cap.y-cap.dy);
            if(a.weight>b.weight&&shift>0&&cap.productId===crown.productId&&
               cap.y+cap.dy>b.y&&cap.y+shift<b.y&&rear*a.weight>rear*b.weight+cap.weight){
              const shifted=paired.slice();
              shifted[at]={...cap,y:cap.y+shift};
              yield shifted;
            }
            yield paired;
          }
          yield spread;
          // Close only the part of a stagger deeper than the fixed-head
          // clearance. Keep the upper course stationary, advance its short
          // supports and the following walls together, and never spend the
          // requested rear reserve. Both layouts undergo the full review.
          const head=row.clearance+Math.min(...lead.map(t=>t.x));
          const advance=shelfX-Math.min(...supports.map(t=>t.x))-head;
          if(advance>0&&lastX-inset+b.dx+advance<=row.room&&budget>0&&allow()){
            budget--;
            yield spread.map((t,i)=>{
              if(i>=rearStart)return {...t,x:t.x+advance};
              if(i>=baseStart&&i<topStart)return {...t,x:Math.min(shelfX-inset,t.x+advance)};
              return t;
            });
          }
        }
      }
    }
  }
  let trials=0;
  for(let raised=maxLayers;raised>=0;raised--){
    // If the final course is one short, a shallower carton from the side
    // can complete it on the same footprint. Keep it on the outside so
    // it leaves no concealed void between two deeper cartons.
    const filler=raised*places%copies;
    if(fillLast?(filler!==1||places<2||b.dy!==a.dx||b.dx>a.dy):!!filler)continue;
    const transfer=raised*places-filler;
    for(let front=0;front<headLayers;front++){
      const rear=levels-front-(raised?transfer/copies:0);
      const top=headLayers-front;
      const spare=pool.length-front-top*lanes-filler;
      if(rear<1||rear*a.dz>ceiling||spare<1)continue;
      // A common tail height carries a broad cap. Otherwise keep the
      // original stagger under the narrow cap, shortened by whole layers.
      const target=(rear*a.dz-cap.dz)/b.dz;
      const fill=Math.round((spare-target)/lanes);
      const heights=raised?[fill,fill+1,fill-1]:[0];
      for(const fillHeight of heights){
        const sideCount=raised?spare-fillHeight*lanes:rear;
        if(raised&&(fillHeight<1||sideCount<1||Math.abs(sideCount*b.dz+cap.dz-rear*a.dz)>cap.dz||
          fillHeight*b.dz+crown.dz>Math.min(sideCount*b.dz+cap.dz,rear*a.dz)))continue;
        if(!raised&&end.some(t=>t.z===0&&!end.some(v=>v.y===t.y&&v.z>=top*b.dz)))continue;
        const dx=front?0:-inset;
        const rearAnchor=rearX+dx;
        const first=x+inset+dx;
        for(const y of offsets){
          if(y<a.y||y+donorWidth>a.y+span)continue;
          if(++trials>48||!allow())return;
          const next=lead.slice();
          let s=0,c=0;
          const sideRun=(count:number,x:number,y:number,height=0,layer=1)=>{
            for(let i=0;i<count;i++)next.push({...pool[s++],x,y,z:height+i*b.dz,layer:layer+i});
          };
          const transverse=(count:number,x:number)=>{
            for(let j=0;j<copies;j++)for(let i=0;i<count;i++)
              next.push({...cross[c++],x:x+j*a.dx,z:i*a.dz,layer:i+1});
          };
          transverse(front,x);
          sideRun(front,first,b.y);
          for(let i=0;i<upper.length;i++){
            const h=i%upperLayers;
            next.push({...upper[i],x:first,y:a.y+Math.floor(i/upperLayers)*u.dy,
              z:front*b.dz+h*u.dz,layer:front+h+1});
          }
          for(let j=0;j<lanes;j++)sideRun(top,first,y+j*b.dy,front*b.dz+upperLayers*u.dz,front+upperLayers+1);
          for(const t of middle)next.push({...t,x:t.x+dx});
          for(const t of deck)if(!raised||t!==crown)next.push({...t,x:t.x+dx});
          if(raised){
            for(let j=0;j<places;j++)for(let i=0;i<raised;i++){
              const laneY=shelfY+(breadth-places*a.dx)/2+j*a.dx;
              if(filler&&j===0&&i===raised-1){
                sideRun(1,shelfX+dx,laneY,crown.z+i*a.dz,crown.layer+i);
                continue;
              }
              next.push({...cross[c++],x:shelfX+dx,y:laneY,
                z:crown.z+i*a.dz,dx:a.dy,dy:a.dx,orientation:a.orientation==="WLH"?"LWH":"WLH",layer:crown.layer+i});
            }
          }
          transverse(rear,rearAnchor);
          sideRun(sideCount,rearAnchor+recess,b.y);
          if(raised){
            next.push({...cap,x:rearAnchor+recess,y:filler?b.y:b.y+(b.dy-cap.dy)/2,z:sideCount*b.dz,layer:sideCount+1});
            for(const f of feet)sideRun(fillHeight,lastX+dx,f.y);
            next.push({...crown,x:lastX+dx,y:feet[0].y+(donorWidth-crown.dy)/2,z:fillHeight*b.dz,layer:fillHeight+1});
          }else{
            for(const t of end)if(t.z>=top*b.dz)
              next.push({...pool[s++],x:t.x+dx,y:t.y,z:t.z-top*b.dz,layer:t.layer-top});
            next.push({...cap,x:cap.x+dx,z:cap.z-top*b.dz,layer:cap.layer-top});
          }
          if(s===pool.length&&c===cross.length)yield next;
        }
      }
    }
  }
}
