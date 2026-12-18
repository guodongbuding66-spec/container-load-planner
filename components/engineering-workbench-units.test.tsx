import {renderToStaticMarkup} from "react-dom/server";
import type {ReactNode} from "react";
import {afterEach, beforeEach, expect, it, vi} from "vitest";
import {WorkbenchUnits} from "./workbench-units";
import {TransportAppearanceProvider} from "./transport-appearance";
import {FloorPalletSettings} from "./floor-pallet-settings";
import {SiteExclusionSettings} from "./site-exclusion-settings";
import {ContainerAccessorySettings} from "./container-accessory-settings";
import {SceneEditPanel} from "./scene-edit-panel";
import {usePlanEditor} from "./use-plan-editor";
import {setAppLanguage} from "./language";
import type {ContainerSpec, FloorPalletConfig} from "../lib/packing/types";
import {toMillimeters, type LengthUnit, type WeightUnit} from "../lib/packing/units";
import {arrangeFloorPallets} from "../lib/packing/floor-pallets";

const floor:FloorPalletConfig={presetId:"fixture",name:"Fixture",length:1219.2,width:609.6,height:152.4,
  weight:45.359237,maxLoad:500,count:1,gap:0,maxCargoHeight:0,layout:"long",allowFloorCargo:false};
const c:ContainerSpec={id:"fixture",name:"Fixture",length:3048,width:1524,height:1524,doorWidth:1524,doorHeight:1524,maxWeight:2000};
const site:ContainerSpec={...c,exclusions:[
  {id:"r",name:"Synthetic reserve",kind:"reserved",x:304.8,y:0,z:0,dx:609.6,dy:304.8,dz:152.4},
  {id:"a",kind:"obstacle",name:"Accessory",x:1219.2,y:304.8,z:0,dx:100,dy:100,dz:100,accessory:{
    type:"timber",quantity:1,unitWeightKg:45.359237,phase:"before-cargo",relatedProductIds:[],afterAccessoryIds:[],source:"QA",revision:"test",note:""}},
]};
const ignore=()=>{};
const wrap=(child:ReactNode,lengthUnit:LengthUnit="ft",weightUnit:WeightUnit="lb")=>renderToStaticMarkup(
  <WorkbenchUnits.Provider value={{lengthUnit,weightUnit}}><TransportAppearanceProvider>{child}</TransportAppearanceProvider></WorkbenchUnits.Provider>);
const field=(html:string,label:string)=>html.match(new RegExp('<input [^>]*aria-label="'+label+'"[^>]*>'))?.[0];
beforeEach(()=>{vi.stubGlobal("document",{documentElement:{lang:""}});setAppLanguage("en");});
afterEach(()=>{setAppLanguage("zh");vi.unstubAllGlobals();});
it.each([["ft","lb","4","100"],["in","kg","48","45.359"],["m","t","1.2192","0.045359"],["cm","kg","121.92","45.359"]] as const)(
  "shows floor-pallet physical parameters in %s/%s; count/CBM remain independent",(l,w,length,mass)=>{
    const html=wrap(<FloorPalletSettings inline config={floor} container={c} clearance={0} customSpaces={[]} onSave={ignore} onClose={ignore}/>,l,w);
    expect(field(html,"Length")).toContain(`value="${length}"`);expect(field(html,"Tare weight")).toContain(`value="${mass}"`);
    expect(field(html,"Pallet count")).toContain('value="1"');expect(field(html,"Cargo height above deck")).toContain('value="0"');
    expect(html).toContain(" m³");expect(html).toContain("Above deck");expect(html).not.toContain("undefined");
  });
it("converts editable site and accessory coordinates, mass and snap labels without relabelling cubic volume",()=>{
  const props={container:site,onChange:ignore,onValidityChange:ignore};
  const html=wrap(<SiteExclusionSettings {...props} clearance={0} accessoryEditor={<ContainerAccessorySettings {...props} products={[]}/>}/>);
  expect(field(html,"Region 1 x")).toContain('value="1"');expect(field(html,"Region 1 dx")).toContain('value="2"');
  expect(field(html,"Accessory 1 x")).toContain('value="4"');expect(field(html,"Accessory 1 planned unit mass")).toContain('value="100"');
  expect(html).toContain("10 × 5 × 5 ft");expect(html).toContain("100 lb");expect(html).toContain("0.164 ft");expect(html).toContain(" m³");
});
it("renders unknown accessory mass as empty, not a confirmed zero",()=>{
  const accessory=site.exclusions![1];
  const html=wrap(<ContainerAccessorySettings container={{...c,exclusions:[{...accessory,accessory:{...accessory.accessory!,unitWeightKg:null}}]}} products={[]} onChange={ignore} onValidityChange={ignore}/>);
  expect(field(html,"Accessory 1 planned unit mass")).toContain('value=""');expect(html).toContain("Incomplete");expect(html).toContain("Confirm zero mass");
});
function CadFixture(){const editor=usePlanEditor(null,[],false,ignore,true);return <SceneEditPanel editor={{...editor,bounds:{x:304.8,y:0,z:0,dx:609.6,dy:304.8,dz:152.4},grid:25.4,tolerance:50.8}}/>;}
it("binds embedded CAD coordinates, snap and nudge to the global unit, preserving the independent selector outside the workbench",()=>{
  const html=wrap(<CadFixture/>,"in","lb");
  expect(field(html,"X absolute coordinate")).toContain('value="12"');expect(field(html,"Edit grid step")).toContain('value="1"');expect(field(html,"Edit snap distance")).toContain('value="2"');
  expect(html).toContain("24 × 12 × 6 in");expect(html).toContain('title="X +3.937 in"');expect(html).not.toContain("cad-select cad-unit-select");
  const standalone=renderToStaticMarkup(<CadFixture/>);expect(standalone).toContain("cad-select cad-unit-select");expect(standalone).toContain('<option value="ft">ft</option>');
});

it("does not reject an exact floor-pallet fit entered in feet as a floating-point oversize",()=>{
  const container={...c,length:243.84,width:152.4,doorWidth:152.4};
  const pallet={...floor,length:243.84,width:152.4,height:40};
  const fit=(length:number)=>arrangeFloorPallets(container,0,{...pallet,length});
  expect(fit(243.84)).toHaveLength(1);
  expect(fit(toMillimeters(0.8,"ft"))).toEqual(fit(243.84));
  // A real 0.006096 mm oversize must not turn into a fit via broad metric rounding.
  expect(()=>fit(toMillimeters(0.80002,"ft"))).toThrow();
});
