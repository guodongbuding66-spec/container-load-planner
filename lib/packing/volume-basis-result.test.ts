import {expect,it} from "vitest";
import {grossInteriorVolumeRatio} from "./result-overview";
import {volumeBasisLabels} from "./ui-volume-basis";
import {SUPPORTED_LANGUAGES} from "./ui-locales";
import {pack} from "./engine";
import type {PackingRequest} from "./types";
const request:PackingRequest={mode:"mixed",workflow:"direct",strategy:"maximum",clearance:0,container:{id:"20gp",name:"20GP",category:"container",length:5900,width:2352,height:2395,doorWidth:2340,doorHeight:2292,maxWeight:28130},products:[{id:"p",sku:"QA",name:"Audit carton",length:600,width:400,height:400,quantity:200,weight:15,priority:50,rotationPolicy:"fixed",stackable:true,maxStackLayers:0,color:"#347475"}]};
it("uses the same loaded numerator at two clearances without confusing the denominators",()=>{
 const a=pack(request),b=pack({...request,clearance:10});
 expect(a.metrics.loadedCount).toBe(200);expect(b.metrics.loadedCount).toBe(200);
 expect(a.validation.valid&&b.validation.valid).toBe(true);
 expect(a.metrics.loadedVolume).toBe(b.metrics.loadedVolume);
 expect(a.metrics.volumeUtilization).toBeCloseTo(.5777,4);
 expect(b.metrics.volumeUtilization).toBeCloseTo(.5871,4);
 expect(grossInteriorVolumeRatio(a)).toBeCloseTo(.5777,4);
 expect(grossInteriorVolumeRatio(b)).toBe(grossInteriorVolumeRatio(a));
});
it("does not expose a gross vehicle metric for a virtual pallet inspection or invalid dimensions",()=>{
 const plan=pack(request);
 expect(grossInteriorVolumeRatio({...plan,workflow:"pallet-only"})).toBeNull();
 expect(grossInteriorVolumeRatio({...plan,container:{...plan.container,length:0}})).toBeNull();
 expect(grossInteriorVolumeRatio({...plan,metrics:{...plan.metrics,loadedVolume:Infinity}})).toBeNull();
});
it("distinct labels are available for both ratios in every supported locale",()=>{
 for(const {code} of SUPPORTED_LANGUAGES)expect(new Set(volumeBasisLabels[code]).size).toBe(2);
});
