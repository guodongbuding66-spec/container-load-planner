import {describe,expect,it} from "vitest";
import {calculationDuration,renderCalculationNotice} from "./calculation-notice";
import {SUPPORTED_LANGUAGES,translateUi} from "./translate-ui";

const fields=[
 ["计算线程返回了不匹配的策略结果。","Worker returned a mismatched solver result."],
 ["计算线程加载或执行失败。","Calculation worker failed to load or run."],
 ["计算失败，请检查输入。","Calculation failed. Check the inputs."],
 ["请至少添加一个产品。","Add at least one product."],
 ["有数字输入尚未完成，请填写后再计算。","Complete unfinished numeric inputs before calculating."],
 ["{0} 的尺寸、重量或数量不完整。","Dimensions, weight or quantity are incomplete for {0}."],
 ["一次只留空一个产品或一整套，其余填写数量或填 0 跳过。","Leave just one product or kit blank. Enter quantities or 0 to skip other rows."],
 ["仅打托模式请填写实际箱数。选择先打托再装柜可留空反算。","Enter actual quantities for pallet-only mode. Use palletized loading for auto-fill."],
 ["请至少留空一个箱型用于自动测算，或填写大于 0 的需求箱数。","Leave at least one quantity blank for auto-fill, or enter a positive carton quantity."],
 ["计算时限","Calculation time limit"],
 ["按设备自动","Automatic by device"],
 ["停止并保留已完成方案","Stop and retain completed plans"],
 ["等待计算","Waiting for calculation"],
 ["正在等待当前参数的双算法快照","Waiting for both solvers with the current inputs."],
 ["算法视图已切换；新快照完成后会自动显示对应方案","Solver selected. Its plan will appear when calculation completes."],
] as const;

describe("known solver diagnostics and preflight phrases",()=>{
 it("has a target-language entry for each structured validation or control phrase",()=>{
  for(const [source,english] of fields){
   expect(translateUi(source,"zh",english)).toBe(source);
   expect(translateUi(source,"en",english)).toBe(english);
   for(const {code} of SUPPORTED_LANGUAGES)if(code!=="zh"&&code!=="en"){
    const rendered=translateUi(source,code,english);
    expect(rendered,`${code}: ${english}`).not.toBe(english);
    expect(rendered).not.toBe(source);
    if(source.includes("{0}"))expect(rendered.match(/\{0\}/g)).toHaveLength(1);
   }
  }
 });
 it("localizes only recognized diagnostic details and does not reinterpret an external payload",()=>{
  const diagnostic={code:"failed" as const, detail:fields[0][0]};
  expect(renderCalculationNotice(diagnostic,"es")).toContain("estrategia");
  expect(renderCalculationNotice(diagnostic,"ar")).toContain("استراتيجية");
  const external=["RUNTIME_SDK_ZX-271 Widget-provided fault",
    "External fault context: 计算线程返回了不匹配的策略结果。 [ZX-271]"];
  for(const detail of external)for(const {code} of SUPPORTED_LANGUAGES){
    expect(renderCalculationNotice({code:"failed",detail},code)).toContain(detail);
  }
 });
 it("localizes timeout option units without changing their numeric value",()=>{
  expect(calculationDuration(35,"es")).toBe("35 segundos");
  expect(calculationDuration(120,"de")).toBe("120 Sekunden");
  expect(calculationDuration(60,"ar")).toMatch(/[٠-٩]+.*ث/u);
 });
});
