import {hasTilt} from "./rotation-math";
import {referenceBase} from "./studio-actions";
import {orthogonalStudioItem,validStudioRotation} from "./studio-rotation";
import {accessReviewLimit,auditAccess} from "./access";
import {resolveKitQuantities} from "./automatic-quantities";
import {accessoryMassTerms} from "./container-accessories";
import {payloadExceeds} from "./payload-capacity";
import {palletLocalBox} from "./pallet-edit";
import {physicalSize,yawFields} from "./pose-frame";
import {palletQuarterTurns} from "./deck-support";
import {assertValidRequest,getOrientations,MAX_VISIBLE_PLACEMENTS,rebuildPlacementLayers,restorePackingSnapshot} from "./engine";
import {arrangeFloorPallets} from "./floor-pallets";
import {parsePalletBuild} from "./loading-workflow";
import {MAX_PACKAGING_SPECIFICATIONS,palletSpecifications} from "./pallet-specifications";
import type {Palletization} from "./prebuilt-pallets";
import {auditPackingResult} from "./result-audit";
import {collectSetGroups,normalizedSetCode,normalizedUnitsPerSet,selectProductsForMode} from "./set-utils";
import type {StudioItem} from "./studio-types";
import type {PackingRequest,PackingResult,PalletBuildSpecification,PlacedBox,PlacedPallet,ProductInput} from "./types";

export type StudioIssue="invalid"|"empty"|"capacity"|"kit"|"pallet"|"locked"|"access"|"limit"|"stock";
type Deck=Extract<StudioItem,{kind:"pallet"}>;

class StudioError extends Error{
  constructor(code:StudioIssue){super(code);}
}
function fail(code:StudioIssue):never{throw new StudioError(code);}
function checked<T>(action:()=>T,issue:StudioIssue="invalid"):T{
  try{return action();}catch(e){if(e instanceof StudioError)throw e;return fail(issue);}
}
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
// The workbench rounds world coordinates to 10^-6 mm. Two rounded
// positions in one rigid unit can differ by a full coordinate quantum.
const near=(a:number,b:number)=>Math.abs(a-b)<=1.0001e-6;

function inventory(request:PackingRequest,source?:PackingResult){
  assertValidRequest(request);
  const products=resolveKitQuantities(selectProductsForMode(request.products,request.mode));
  if(source&&(source.mode!==request.mode||source.clearance!==request.clearance||
    source.container.id!==request.container.id||source.metrics.loadedCount!==source.placements.length||
    !source.validation.valid||source.palletization?.only))fail("invalid");
  const pallets=source?.pallets??(request.floorPallets?arrangeFloorPallets(request.container,request.clearance,request.floorPallets):[]);
  const items:StudioItem[]=[];
  const ids=new Set<string>();
  const loaded=new Map<string,number>(),lastSet=new Map<string,number>(),offsets=new Map<string,number>();
  const append=(item:StudioItem)=>{
    if(!item.id||ids.has(item.id))fail("stock");
    ids.add(item.id);
    items.push(item);
  };
  const groups=new Map(pallets.map(p=>[p.id,"pallet:"+p.id]));
  for(const p of pallets)append({...p,kind:"pallet",staged:false,group:groups.get(p.id)});
  const byId=new Map(products.map(p=>[p.id,p]));
  for(const b of source?.placements??[]){
    const product=byId.get(b.productId);
    if(!product||b.weight!==product.weight||b.sku!==product.sku)fail("stock");
    append({...b,kind:"box",staged:false,group:b.palletIds?.length?groups.get(b.palletIds[0]):undefined});
    loaded.set(b.productId,(loaded.get(b.productId)??0)+1);
    if(b.setCode)lastSet.set(b.setCode,Math.max(lastSet.get(b.setCode)??0,b.setNumber??0));
  }
  // Never turn an unbounded capacity calculation or a blank order quantity
  // into fictional stock. Real assigned boxes keep their local identities.
  let total=0;
  for(const [index,p] of products.entries()){
    const count=loaded.get(p.id)??0;
    const quantity=request.mode==="single"?Math.max(count,p.quantity):p.autoQuantity?count:p.quantity;
    if(count>quantity)fail("stock");
    total+=quantity;
    if(total>MAX_VISIBLE_PLACEMENTS)fail("limit");
    const code=normalizedSetCode(p),units=normalizedUnitsPerSet(p),offset=offsets.get(code)??0;
    if(code)offsets.set(code,offset+units);
    const orientation=getOrientations(p)[0];
    if(!orientation)fail("invalid");
    let serial=count;
    for(let i=0;i<quantity-count;i++){
      let id:string;
      do{id="studio-box-"+(index+1)+"-"+(++serial);}while(ids.has(id));
      append({kind:"box",staged:true,id,productId:p.id,sku:p.sku,name:p.name,color:p.color,weight:p.weight,
        x:0,y:0,z:0,dx:orientation.dx,dy:orientation.dy,dz:orientation.dz,orientation:orientation.label,layer:1,
        ...(code?{setCode:code,setNumber:(lastSet.get(code)??0)+1+Math.floor(i/units),setItemNumber:offset+i%units+1}:{})});
    }
  }
  return items;
}

/** The UI lays pending stock out separately. It never enters the packing model. */
export function studioItems(request:PackingRequest,source?:PackingResult):StudioItem[]{
  return checked(()=>structuredClone(inventory(request,source)));
}

function unchanged(a:PlacedPallet|PlacedBox,b:PlacedPallet|PlacedBox){
  return a.x===b.x&&a.y===b.y&&a.z===b.z&&a.dx===b.dx&&a.dy===b.dy&&a.dz===b.dz&&a.orientation===b.orientation&&a.rollDeg===b.rollDeg&&a.pitchDeg===b.pitchDeg&&a.yawDeg===b.yawDeg&&same(a.unrotated,b.unrotated);
}

// Reindex only complete groups. Staging the first group must not leave a
// hole in the carton numbers of the remaining delivery.
function completeKits(boxes:PlacedBox[],products:ProductInput[],preserve:boolean){
  const expected=new Map<string,number>();
  for(const p of products){
    const code=normalizedSetCode(p);
    if(code)expected.set(code,(expected.get(code)??0)+normalizedUnitsPerSet(p));
  }
  const sets=new Map<string,Map<number,PlacedBox[]>>();
  for(const b of boxes)if(b.setCode){
    const groups=sets.get(b.setCode)??new Map<number,PlacedBox[]>();
    const batch=groups.get(b.setNumber!)??[];
    batch.push(b);
    groups.set(b.setNumber!,batch);
    sets.set(b.setCode,groups);
  }
  for(const [code,groups] of sets){
    let serial=0;
    for(const [n,batch] of [...groups].sort(([a],[b])=>a-b)){
      if(batch.length!==expected.get(code))fail("kit");
      ++serial;
      if(!preserve&&n!==serial)for(const b of batch){
        if(b.locked)fail("locked");
        b.setNumber=serial;
      }
    }
  }
}

// Interpret a hand-built base as an actual prebuilt unit. Floor-pallet
// presets regenerate their own coordinates and cannot represent hand moves.
function packageStudio(request:PackingRequest,pallets:PlacedPallet[],boxes:PlacedBox[]){
  if(request.mode!=="mixed"||request.floorPallets||request.workflow&&request.workflow!=="direct")fail("pallet");
  const recipes=new Map<string,PalletBuildSpecification>();
  const byDeck=new Map<string,PlacedBox[]>();
  const loose=new Map<string,number>(),onDeck=new Map<string,number>();
  for(const b of boxes){
    const id=b.palletIds?.[0];
    if(!id){loose.set(b.productId,(loose.get(b.productId)??0)+1);continue;}
    if(b.palletIds!.length!==1)fail("pallet");
    onDeck.set(b.productId,(onDeck.get(b.productId)??0)+1);
    const list=byDeck.get(id)??[];
    list.push(b);
    byDeck.set(id,list);
  }
  for(const p of pallets){
    const cargo=byDeck.get(p.id);
    if(!cargo?.length||p.z!==0)fail("pallet");
    if(payloadExceeds(cargo.map(b=>b.weight),p.maxLoad))fail("capacity");
    const [w,h]=physicalSize(p);
    const [length,width]=p.orientation==="LWH"?[w,h]:[h,w];
    const key=[length,width,p.dz,p.weight,p.maxLoad,p.packaging?.baseProfile].join("/");
    let spec=recipes.get(key);
    if(!spec){
      if(recipes.size>=MAX_PACKAGING_SPECIFICATIONS)fail("limit");
      spec={id:recipes.size?"studio-"+(recipes.size+1):"primary",productIds:[],maxPallets:0,stackLayers:1,maxTopLoadKg:0,
        config:{presetId:"studio",name:p.name,length,width,height:p.dz,weight:p.weight,maxLoad:p.maxLoad,packaging:p.packaging,
          count:0,gap:0,layout:"auto",allowFloorCargo:false}};
      recipes.set(key,spec);
    }
    spec.productIds=[...new Set([...spec.productIds!,...cargo.map(b=>b.productId)])];
    spec.maxPallets++;
    p.specificationId=spec.id;
  }
  // A custom unit consumes only the cartons explicitly assigned to it.
  // Reserve the rest of the fixed order outside the unit so reopening a
  // partial plan can still load pending loose cartons without breaking a deck.
  const products=resolveKitQuantities(request.products);
  for(const p of products)if(!p.autoQuantity)loose.set(p.id,p.quantity-(onDeck.get(p.id)??0));
  for(const group of collectSetGroups(products).values()){
    const sets=Math.min(...group.map(p=>Math.floor((loose.get(p.id)??0)/normalizedUnitsPerSet(p))));
    for(const p of group)loose.set(p.id,sets*normalizedUnitsPerSet(p));
  }
  const [first,...additionalSpecs]=recipes.values();
  const build=parsePalletBuild({config:first.config,mix:"mixed",stackLayers:1,maxTopLoadKg:0,maxPallets:pallets.length,
    primaryRule:{maxPallets:first.maxPallets,productIds:first.productIds},additionalSpecs,looseQuantities:Object.fromEntries(loose)});
  const palletization:Palletization={config:build.config,mix:build.mix,stackLayers:1,maxTopLoadKg:0,
    manualPreparation:true,preparedCount:pallets.length,looseQuantities:build.looseQuantities,
    specifications:palletSpecifications(build),preparedBySpecification:Object.fromEntries([...recipes.values()].map(s=>[s.id,s.maxPallets]))};
  return {build,palletization};
}

function deck(item:Deck,old?:Deck):PlacedPallet{
  const {id,presetId,name,x,y,z,dx,dy,dz,orientation,quarterTurns,weight,maxLoad}=item;
  if(orientation!=="LWH"&&orientation!=="WLH"||quarterTurns!==undefined&&
    (![0,1,2,3].includes(quarterTurns)||quarterTurns%2!==Number(orientation==="WLH")))fail("pallet");
  if(!old){
    if(!id.startsWith("studio-pallet-")||presetId!=="studio"||item.measuredEnvelope||item.enclosureHeight)fail("pallet");
    const [w,h]=physicalSize(item);
    const packaging=referenceBase(item.packaging?.baseProfile,orientation==="LWH"?w:h,orientation==="LWH"?h:w,dz);
    if(!same(packaging,item.packaging))fail("pallet");
    return {id,presetId,name,x,y,z,dx,dy,dz,orientation,quarterTurns,weight,maxLoad,packaging,...yawFields(item)};
  }
  if(presetId!==old.presetId||weight!==old.weight||maxLoad!==old.maxLoad||dz!==old.dz||
    !same(item.measuredEnvelope,old.measuredEnvelope)||!same(item.packaging,old.packaging)||
    item.specificationId!==old.specificationId||item.enclosureHeight!==old.enclosureHeight)fail("pallet");
  if(old.locked&&(!unchanged(old,item)||old.quarterTurns!==quarterTurns))fail("locked");
  // Keep original fields (and their serialization order) for floor decks.
  const p:Partial<Deck>={...old,x,y,z,dx,dy,orientation,quarterTurns};
  delete p.yawDeg;delete p.unrotated;Object.assign(p,yawFields(item));
  delete p.group;delete p.kind;delete p.staged;
  return p as PlacedPallet;
}

function verifyUnit(old:PlacedPallet,p:PlacedPallet,original:PlacedBox[],active:Map<string,PlacedBox>){
  const turns=(4+palletQuarterTurns(p)-palletQuarterTurns(old))%4;
  const [a,b0]=physicalSize(old),[dx,dy]=physicalSize(p);
  if(!near(dx,turns%2?b0:a)||!near(dy,turns%2?a:b0))fail("pallet");
  for(const b of original){
    const next=active.get(b.id);
    if(!next||!same(b.palletIds,next.palletIds))fail("pallet");
    const local=palletLocalBox(b,old),moved=palletLocalBox(next,p);
    if(!near(moved.x,local.x)||!near(moved.y,local.y)||!near(moved.z,local.z)||
      !near(moved.dx,local.dx)||!near(moved.dy,local.dy)||!near(moved.dz,b.dz)||
      moved.rollDeg!==local.rollDeg||moved.pitchDeg!==local.pitchDeg||moved.yawDeg!==local.yawDeg||!same(moved.unrotated,local.unrotated)||
      moved.orientation!==local.orientation||!same(moved.orientationSigns,local.orientationSigns))fail("pallet");
  }
}

function assemble(request:PackingRequest,items:StudioItem[],source?:PackingResult):PackingResult{
  if(source?.deliveryIdentity||source?.handlingTasks?.length)fail("locked");
  const stock=inventory(request,source);
  const index=new Map(stock.map(item=>[item.id,item]));
  const seen=new Set<string>(),pallets:PlacedPallet[]=[],boxes:PlacedBox[]=[];
  const prebuilt=source?.palletization;
  for(const item of items){
    if(!item.id||typeof item.staged!=="boolean"||seen.has(item.id))fail("stock");
    seen.add(item.id);
    const old=index.get(item.id);
    if(old&&old.kind!==item.kind)fail("stock");
    if(old?.locked&&(item.staged||!unchanged(item,old)))fail("locked");
    if(item.staged)continue;
    if(![item.x,item.y,item.z,item.dx,item.dy,item.dz,item.weight].every(Number.isFinite))fail("invalid");
    if(item.kind==="pallet"){
      if(!old&&(prebuilt||request.floorPallets))fail("pallet");
      pallets.push(deck(item,old?.kind==="pallet"?old:undefined));
    }else{
      if(old?.kind!=="box"||item.productId!==old.productId||item.weight!==old.weight||item.sku!==old.sku)fail("stock");
      if(item.setCode!==old.setCode||item.setNumber!==old.setNumber||item.setItemNumber!==old.setItemNumber)fail("kit");
      if(old.locked&&!same(item.orientationSigns,old.orientationSigns))fail("locked");
      if(prebuilt&&!same(old.palletIds,item.palletIds))fail("pallet");
      const {id,productId,sku,name,color,weight,setCode,setNumber,setItemNumber,locked}=old;
      const {x,y,z,dx,dy,dz,orientation,orientationSigns,palletIds}=item;
      boxes.push({id,productId,sku,name,color,weight,setCode,setNumber,setItemNumber,locked,x,y,z,dx,dy,dz,
        orientation,orientationSigns,palletIds,...yawFields(item),layer:1});
    }
  }
  if(!boxes.length)fail("empty");
  if(pallets.length>200)fail("limit");
  const active=new Map(boxes.map(b=>[b.id,b]));
  const decks=new Map(pallets.map(p=>[p.id,p]));
  for(const item of stock){
    if(item.kind==="pallet"){
      const next=decks.get(item.id);
      if(!next)fail("pallet");
      if(prebuilt)verifyUnit(item,next,source!.placements.filter(b=>b.palletIds?.includes(item.id)),active);
      else if(!unchanged(item,next))fail("pallet");
    }else if(item.locked&&!active.has(item.id))fail("locked");
  }
  if(boxes.some(b=>b.palletIds?.some(id=>!decks.has(id))))fail("pallet");
  if(!prebuilt&&!pallets.length&&request.workflow==="palletized")fail("pallet");
  if(request.workflow==="pallet-only")fail("pallet");
  const products=resolveKitQuantities(selectProductsForMode(request.products,request.mode));
  completeKits(boxes,products,!!prebuilt?.editRevision);
  if(payloadExceeds([...boxes.map(b=>b.weight),...pallets.map(p=>p.weight),...accessoryMassTerms(request.container)],request.container.maxWeight))fail("capacity");
  const custom=!prebuilt&&!request.floorPallets&&pallets.length?
    checked(()=>packageStudio(request,pallets,boxes),"pallet"):undefined;
  const local:PackingRequest=custom?{...request,workflow:"palletized",palletBuild:custom.build,preparedPalletLayout:undefined}:request;
  const palletization=custom?.palletization??prebuilt;
  const placements=rebuildPlacementLayers(boxes,pallets,products,local.loadingRules,local.container,local.clearance);
  const restored=restorePackingSnapshot(local,{
    strategy:source?.strategy??local.strategy??"practical",workflow:custom?"palletized":source?.workflow??local.workflow,
    palletBuild:custom?.build??source?.palletBuild??local.palletBuild,palletization,placements,pallets,
    delivery:local.delivery??source?.delivery,accessConfig:local.accessConfig??source?.accessConfig
  });
  if(palletization&&restored.placements.some(b=>!same(active.get(b.id)?.palletIds,b.palletIds)))fail("pallet");
  if(auditPackingResult(restored,products).hasErrors)fail("invalid");
  // Keep the same inspection budget as the result view. Larger loads
  // carry the standard unverified path status rather than a synthetic pass.
  const count=palletization?pallets.length+boxes.filter(b=>!b.palletIds?.length).length:boxes.length;
  if(count<=accessReviewLimit(restored)&&!auditAccess(restored).valid)fail("access");
  return {...restored,id:"studio-"+restored.id,warnings:[],dimensionScenario:source?.dimensionScenario};
}

/** Rebuild all counts, weights and supports from the authoritative request.
 * Only stable error codes cross into the multilingual workbench. */
export function studioPlan(request:PackingRequest,items:StudioItem[],source?:PackingResult):PackingResult{
  return checked(()=>{
    // Keep one coordinate convention across a whole rigid unit, including a
    // carton that happens to land on a cardinal bearing during a group turn.
    const oblique=new Set<string>();
    for(const i of items){
      if(i.staged)continue;
      if(!validStudioRotation(i))fail("invalid");
      if(hasTilt(i)||i.yawDeg&&i.yawDeg%90){
        if(i.kind==="pallet")oblique.add(i.id);
        else i.palletIds?.forEach(id=>oblique.add(id));
      }
    }
    return assemble(request,items.map(i=>i.staged||hasTilt(i)||i.yawDeg&&i.yawDeg%90||
      (i.kind==="pallet"?oblique.has(i.id):i.palletIds?.some(id=>oblique.has(id)))?i:orthogonalStudioItem(i)),source);
  });
}
