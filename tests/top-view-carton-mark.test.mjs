import {test} from "node:test";
import assert from "node:assert/strict";
import {Vector3} from "three";
import {calculateCameraViewFit} from "../lib/packing/camera-fit.ts";
import {topViewCartonMark} from "../lib/packing/top-view-carton-mark.ts";
import {MARK_FACES,markBoardSvg,markProjectText,parseMarkProject} from "../lib/packing/shipping-mark-artwork.ts";

const makeBoard=label=>({width:180,height:80,elements:[{id:"layer",kind:"text",x:10,y:10,width:145,height:54,angle:0,value:label,color:"#123456",fontSize:15,bold:true}]});
const makeArt=()=>Object.fromEntries(MARK_FACES.map(f=>[f,makeBoard(f)]));
const centerOf=(value)=>value.matrix.slice(4);
const dims=[1200,800,420],pix=[300,200];
const near=(a,b)=>Math.abs(a-b)<1e-7;

test("fallback top camera's projected axes match the mounted carton UV convention",()=>{
  const fit=calculateCameraViewFit(dims,{width:700,height:500},"top");
  const forward=new Vector3().fromArray(fit.target).sub(new Vector3().fromArray(fit.position)).normalize();
  assert.deepEqual(new Vector3().crossVectors(forward,new Vector3().fromArray(fit.up)).toArray().map(n=>n||0),[1,0,0]);
  assert.deepEqual(fit.up,[0,0,-1]);
});

test("24 signed rotations display the actual upward physical face and correct artwork up",()=>{
  const artwork=makeArt(), before=markProjectText(artwork);
  for (const orientation of ["LWH","LHW","WLH","WHL","HLW","HWL"]) {
    const order=[...orientation].map(c=>"LWH".indexOf(c));
    const parity=((order[0]>order[1])+(order[0]>order[2])+(order[1]>order[2]))%2?-1:1;
    for (const a of [-1,1]) for (const b of [-1,1]) for (const c of [-1,1]) {
      if(a*b*c!==parity) continue;
      const pose={orientation,orientationSigns:[a,b,c]},upRef=order[2]===2?1:2;
      const upAxis=order.indexOf(upRef),normal=orientation[2];
      const visible={H:["bottom","top"],W:["back","front"],L:["oppositeSide","side"]}[normal][c===1?1:0];
      const body={x:10,y:20,z:33,dx:dims[order[0]],dy:dims[order[1]],dz:dims[order[2]]};
      const art=topViewCartonMark(artwork,pose,body,body,{x:18,y:51,width:pix[0],height:pix[1]});
      assert.equal(art.face,visible);
      assert.strictEqual(art.board,artwork[visible]);
      assert.deepEqual(centerOf(art),[168,151]);
      const [mx,my,nx,ny]=art.matrix,up=[-nx*body.dx/pix[0],-ny*body.dy/pix[1]];
      assert(up.every((n,j)=>near(n,j===upAxis?pose.orientationSigns[j]:0)));
      assert(mx*ny-nx*my>0);
      assert.equal(art.width/art.height,180/80);
    }
  }
  assert.equal(markProjectText(artwork),before);
  assert.deepEqual(parseMarkProject(before),artwork);
});

test("hidden artwork never substitutes; side cuts preserve the settled image, height cuts suppress it",()=>{
  const artwork=makeArt(), pose={orientation:"LWH"};
  const body={x:0,y:0,z:0,dx:500,dy:300,dz:280},screen={x:50,y:92,width:220,height:132};
  const whole=topViewCartonMark(artwork,pose,body,body,screen);
  assert.deepEqual(topViewCartonMark(artwork,pose,body,{...body,x:200,dx:300},screen),whole);
  assert.equal(topViewCartonMark(artwork,pose,body,{...body,dz:279},screen),undefined);
  assert.equal(topViewCartonMark({...artwork,top:{...artwork.top,elements:[]}},pose,body,body,screen),undefined);
  assert.equal(topViewCartonMark({front:artwork.front,side:artwork.side},pose,body,body,screen),undefined);
});

test("extreme Artboard proportions keep independent pixel sampling and unchanged print size",()=>{
  const art={...makeBoard("print"),width:2000,height:20};
  const px=markBoardSvg(art,640), svg=markBoardSvg(art);
  assert.match(px,/width="640" height="6" viewBox="0 0 2000 20" preserveAspectRatio="none"/);
  assert.match(svg,/width="2000mm" height="20mm" viewBox="0 0 2000 20">/);
  assert.equal(px.replace('width="640" height="6"','width="2000mm" height="20mm"').replace(' preserveAspectRatio="none"',''),svg);
});
