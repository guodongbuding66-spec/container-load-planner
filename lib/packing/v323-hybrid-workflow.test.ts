import {expect,it} from 'vitest';
import {packLoadingWorkflow} from './pack-loading';
import {runHybridPackingOptimizer} from './hybrid-solver';
import {optimizationRequestFromPlan,assertPlanAdoption} from './optimization-source';
import {askCargoFitCopilot,classifyCopilotIntent} from './copilot-assistant';
import {CONTAINER_PRESETS,SAMPLE_PRODUCTS} from './presets';
import {DEFAULT_PALLET_BUILD} from './loading-workflow';
import type {PackingRequest} from './types';
const products=[{...SAMPLE_PRODUCTS[0],length:600,width:400,height:300,weight:10,quantity:6}];
const request: PackingRequest={container:CONTAINER_PRESETS[2],clearance:10,mode:'mixed',workflow:'palletized',strategy:'maximum',products,palletBuild:{...DEFAULT_PALLET_BUILD,config:{...DEFAULT_PALLET_BUILD.config,length:1200,width:800,weight:37,maxCargoHeight:1200}}};
it('preserves actual pallet configuration, loaded cartons and tare through hybrid optimization and adoption',()=>{
 const source=packLoadingWorkflow(request),nextRequest=optimizationRequestFromPlan(source,products);
 expect(nextRequest).toMatchObject({workflow:'palletized',mode:'mixed',palletBuild:request.palletBuild});
 const report=runHybridPackingOptimizer(nextRequest,{computeMode:'fast',customBudgetMs:200,seed:42});
 for(const plan of Object.values(report.pareto)){
  expect(plan.workflow).toBe('palletized');expect(plan.metrics.loadedCount).toBe(6);expect(plan.pallets!.length).toBeGreaterThan(0);
  const tare=plan.pallets!.reduce((n,p)=>n+p.weight,0);
  expect(plan.metrics.grossWeight).toBeCloseTo(60+tare,5);
  expect(()=>assertPlanAdoption(plan,products,source.workflow)).not.toThrow();
 }
});
it('rejects missing pallet setup instead of silently switching to loose cartons',()=>{
 expect(()=>runHybridPackingOptimizer({...request,palletBuild:undefined},{computeMode:'fast'})).toThrow(/palletBuild/);
});
it('blocks adopting loose-carton geometry into a palletized workflow',()=>{
 const direct=packLoadingWorkflow({...request,workflow:'direct',palletBuild:undefined});
 expect(()=>assertPlanAdoption(direct,products,'palletized')).toThrow(/workflow/);
});
it('blocks independently detected mass corruption even if cached validation says valid',()=>{
 const plan=packLoadingWorkflow(request);plan.metrics.grossWeight=60;
 expect(()=>assertPlanAdoption(plan,products,'palletized')).toThrow(/independent/);
});
it('does not repack explicitly locked pallet positions',()=>{
 const plan=packLoadingWorkflow(request);plan.pallets![0].locked=true;
 expect(()=>optimizationRequestFromPlan(plan,products)).toThrow(/Unlock/);
});
it('preserves all persisted handling and solver constraints',()=>{
 const plan=packLoadingWorkflow(request),next=optimizationRequestFromPlan(plan,products);
 for(const key of ['loadingRules','floorPallets','delivery','accessConfig','practicalTargetUtilization','singleCartonLimit'] as const)expect(next[key]).toEqual(plan[key]);
});
it('routes the advertised Chinese gap-fill question to actual gap recommendations',()=>{
 expect(classifyCopilotIntent('当前柜内剩余空隙还能补装哪些 SKU？')).toBe('gap-fill');
 const plan=packLoadingWorkflow({...request,workflow:'direct'});
 expect(askCargoFitCopilot('当前柜内剩余空隙还能补装哪些 SKU？',plan,products).engineModules).toContain('catalog-gap-recommender.ts');
});
it('does not invent annual volume, historical capacity, savings or a fleet optimum',()=>{
 const plan=packLoadingWorkflow(request),answer=askCargoFitCopilot('这批订单用几个高柜最划算？',plan,products);
 expect(answer.summaryZh).toContain('已装完');expect(answer.summaryZh).toContain('无法判定最低成本');
 expect(answer.metrics.find(m=>m.labelEn==='Fleet Count')?.value).toBe('1');
 expect(answer.bulletsEn.join(' ')).toContain('Annual savings are not calculated');
 expect(answer.bulletsZh.join(' ')).not.toContain('年度 25 柜');
});
it('does not infer a total fleet count by dividing an uncompleted heterogeneous order by loaded count',()=>{
 const plan=packLoadingWorkflow({...request,workflow:'direct'});plan.metrics.requestedCount=12;
 const answer=askCargoFitCopilot('几个高柜最划算',plan,products);
 expect(answer.metrics.find(m=>m.labelEn==='Fleet Count')?.value).toContain('Unverified');
});
