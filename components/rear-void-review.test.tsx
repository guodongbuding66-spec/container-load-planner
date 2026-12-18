import {expect,it,vi} from "vitest";
import {renderToStaticMarkup} from "react-dom/server";
import {pack} from "../lib/packing/engine";
import {reviewTransportGaps} from "../lib/packing/transport-gaps";
import {setAppLanguage} from "./language";
import {TransportGapReview} from "./transport-gap-review";

it("renders the separately measured rear and height diagnostic in Chinese and English; no inferred pass",()=>{
  const plan=pack({workflow:"direct",mode:"mixed",strategy:"practical",clearance:0,container:{
    id:"qa",name:"QA",category:"container",length:1400,width:350,height:450,doorWidth:350,doorHeight:450,maxWeight:100,
  },products:[{id:"a",sku:"A",name:"A",length:500,width:350,height:400,weight:10,quantity:1,priority:50,
    rotationPolicy:"fixed",stackable:false,maxStackLayers:0,color:"#118899"}]});
  const report=reviewTransportGaps(plan);
  expect(report?.endBoundaries?.clearRearMm).toBe(900);
  expect(report?.endBoundaries?.heightProfile?.largestContinuousRelativeRecessMm).toBe(0);
  vi.stubGlobal("document",{documentElement:{lang:""}});
  const render=()=>renderToStaticMarkup(<TransportGapReview auditError={false} plan={plan} report={report}
    onSelect={()=>{}} bridges={[]} disabled={false}/>);
  try{
    setAppLanguage("zh");
    expect(render()).toContain("货物最后端至柜门的整段余量");
    expect(render()).toContain("同高程门端退台");
    expect(render()).toContain("只判断几何空隙，不替代现场固定、承重或签核。");
    setAppLanguage("en");
    expect(render()).toContain("Clear rear suffix beyond all cargo");
    expect(render()).toContain("Same-height rear profile");
    expect(render()).toContain("Geometry only, not field securing, bearing, or sign-off.");
  } finally {
    setAppLanguage("zh");vi.unstubAllGlobals();
  }
});
