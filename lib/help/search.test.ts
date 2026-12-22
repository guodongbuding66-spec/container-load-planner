import { describe, expect, it } from "vitest";
import { searchGuide } from "./search";
import { guideCategories, guideTargetLabels, guideTopics } from "./topics";

describe("tutorial search", () => {
  it.each([
    ["几箱一托", "auto-pallet"],
    ["托脚", "feet"],
    ["为什么只装一层", "stack-pallets"],
    ["货只在底下一层", "stack-pallets"],
    ["为什么柜里明明有空间却放不进第二层", "stack-pallets"],
    ["每托箱数改了装柜数量没有变", "capacity"],
    ["孤立整托", "isolate"],
    ["箱标图片", "marks"],
    ["唛头教程", "marks"],
    ["整体打托预览", "whole-preview"],
    ["装柜前移动", "whole-preview"],
    ["搜索箱位", "export"],
    ["折叠整托清单", "edit-pallet"],
    ["批量套用托内摆放", "copy-pallet-layout"],
    ["copy pallet layout in bulk", "copy-pallet-layout"],
    ["单托自动补货", "refill-pallet"],
    ["订单余量补箱", "refill-pallet"],
    ["pallet refill", "refill-pallet"],
    ["全单自动减托", "order-pallet-reduction"],
    ["order consolidation", "order-pallet-reduction"],
    ["附件 静载上限", "obstacles"],
    ["跨托联合重排", "consolidate-pallets"],
    ["尾托合并", "consolidate-pallets"],
    ["combine partial pallets", "consolidate-pallets"],
    ["ＴＯＰ ＬＯＡＤ；一层", "stack-pallets"],
    ["扫码 离线交接", "scan"],
    ["MULTI-CONTAINER", "fleet"],
    ["shipping mark", "marks"],
    ["换柜", "fleet-replace"],
    ["原柜整托补入", "fleet-fill"],
    ["逐件核重", "fleet-handoff"],
  ])("ranks the relevant tutorial first for %s", (query, id) => {
    expect(searchGuide(query)[0]?.id).toBe(id);
  });

  it("browses the entire catalog and filters results by category", () => {
    expect(searchGuide("")).toEqual(guideTopics);
    expect(searchGuide(" !# ")).toHaveLength(guideTopics.length);
    for (const category of Object.keys(guideCategories) as (keyof typeof guideCategories)[]) {
      const topics = searchGuide("", category);
      expect(topics.length).toBeGreaterThan(0);
      expect(topics.every(topic=>topic.category===category)).toBe(true);
    }
    expect(searchGuide("唛头","project")).toEqual([]);
    expect(searchGuide("xznothingxzyz")).toEqual([]);
  });

  it("contains a unique entry with a route and bilingual steps for each topic", () => {
    expect(new Set(guideTopics.map(topic=>topic.id)).size).toBe(guideTopics.length);
    for (const topic of guideTopics) {
      expect(topic.path.every(Boolean)).toBe(true);
      expect(topic.steps.length).toBeGreaterThanOrEqual(3);
      expect(topic.steps.every(step=>step.every(Boolean))).toBe(true);
      expect(guideTargetLabels[topic.target].every(Boolean)).toBe(true);
    }
  });

  it("takes new users to container selection and opens the dedicated planning controls from search", () => {
    expect(searchGuide("快速开始")[0]).toMatchObject({id:"start", target:"setup"});
    expect(searchGuide("计划量")[0]).toMatchObject({id:"targets", target:"planning-targets"});
  });
});

it("searches the active handbook language without losing stable source-language matches",()=>{
  expect(searchGuide("初めての積載計画","all","ja")[0]?.id).toBe("start");
  expect(searchGuide("plan de chargement","all","fr")[0]?.id).toBe("start");
  expect(searchGuide("خطة التحميل الأولى","all","ar")[0]?.id).toBe("start");
  expect(searchGuide("first load plan","all","ja")[0]?.id).toBe("start");
  expect(searchGuide("CSV を取り込む","cargo","ja")[0]?.id).toBe("import");
  expect(searchGuide("初めての積載計画","project","ja")).toEqual([]);
});

it("opens the intended guide for every popular search in each displayed language", async()=>{
  const {guidePopularQueries}=await import("./search");
  const {SUPPORTED_LANGUAGES,translateUi}=await import("../packing/translate-ui");
  for(const {code} of SUPPORTED_LANGUAGES)for(const {id,words:[zh,en]} of guidePopularQueries){
    const query=translateUi(zh,code,en);
    if(code!=="zh"&&code!=="en") expect(query,`${code}: ${en}`).not.toBe(en);
    expect(searchGuide(query,"all",code)[0]?.id,`${code}: ${query}`).toBe(id);
  }
});

it("indexes all localized article titles without dropping the exact source topic",async()=>{
  const {SUPPORTED_LANGUAGES,translateUi}=await import("../packing/translate-ui");
  for(const {code} of SUPPORTED_LANGUAGES)for(const topic of guideTopics){
    const query=translateUi(...[topic.title[0],code,topic.title[1]] as const);
    expect(searchGuide(query,topic.category,code).some(hit=>hit.id===topic.id),`${code}: ${topic.id}`).toBe(true);
  }
});

it("finds French handbook text without diacritics and accepts full-width digits",()=>{
  const accented=searchGuide("répartition","all","fr").map(x=>x.id);
  expect(accented).toContain("engineering");
  expect(searchGuide("repartition","all","fr").map(x=>x.id)).toEqual(accented);
  expect(searchGuide("２４０ cartons","all","fr").some(x=>x.id==="consolidate-pallets")).toBe(true);
  expect(searchGuide("２４０ cartons","all","fr").map(x=>x.id)).toEqual(searchGuide("240 cartons","all","fr").map(x=>x.id));
});

it("recalls Arabic without optional vocalization and does not remove Japanese voicing",()=>{
  const vocalized=searchGuide("معرّفات","all","ar").map(x=>x.id);
  expect(vocalized).toContain("version");
  expect(searchGuide("معرفات","all","ar").map(x=>x.id)).toEqual(vocalized);
  expect(searchGuide("المعلمة","all","ar").some(x=>x.id==="handling")).toBe(true);
  expect(searchGuide("パレット脚","all","ja").map(x=>x.id)).toContain("feet");
  expect(searchGuide("ハ\u309aレット脚","all","ja").map(x=>x.id)).toEqual(searchGuide("パレット脚","all","ja").map(x=>x.id));
  expect(searchGuide("ハレット脚","all","ja")).toEqual([]);
});
