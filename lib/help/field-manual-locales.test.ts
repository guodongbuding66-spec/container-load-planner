import {expect,it} from "vitest";
import {guideTopics} from "./topics";
import {SUPPORTED_LANGUAGES,translateUi} from "../packing/translate-ui";
import {translateFieldManual} from "../packing/ui-field-manual";

const targets = ["import","space","auto-pallet","loose","obstacles","checks","edit-load","export"] as const;

it("translates all 42 newly covered field-guide targets (504 authored strings), and all visible content of each guide",()=>{
  let added=0;
  for(const id of targets){
    const topic=guideTopics.find(item=>item.id===id);
    if(!topic)throw Error(`No guide: ${id}`);
    const pairs = [topic.title,topic.path,...topic.steps,...(topic.tip?[topic.tip]:[])];
    for(const [zh,en] of pairs){
      const changed = translateFieldManual(en,"de")!==undefined;
      if(changed)added++;
      for(const {code} of SUPPORTED_LANGUAGES){
        const actual = translateUi(zh,code,en);
        expect(actual.trim().length).toBeGreaterThan(0);
        if(code==="zh"||code==="en"){
          expect(actual).toBe(code==="zh"?zh:en);
          continue;
        }
        const manual=translateFieldManual(en,code);
        if(changed)expect(actual).toBe(manual);
        expect(actual).not.toBe(en);
        if(code!=="zh-TW"&&code!=="ja")expect(actual).not.toMatch(/\p{Script=Han}/u);
      }
    }
  }
  expect(added).toBe(42);
});

it("preserves the safety distinctions for measured payload, packing support, clearance and handoff",()=>{
  const text=(id:string,part:number)=>{
    const topic=guideTopics.find(g=>g.id===id)!;
    const [zh,en]=topic.steps[part];
    return translateUi(zh,"es",en);
  };
  expect(text("space",1)).toMatch(/medidas interiores y de la puerta.*carga útil máxima.*holgura/);
  expect(text("obstacles",2)).toMatch(/carga estática conocida.*fuente.*revisión.*instalación/);
  expect(text("loose",2)).toMatch(/espacio válido propio y apoyo/);
  expect(text("checks",2)).toMatch(/vuelva a calcular.*pendientes.*antes de emitir/);
  expect(text("export",3)).toMatch(/Respaldar el espacio de trabajo.*revisión correspondiente/);
  expect(text("import",1)).toMatch(/unidades de longitud y peso.*actualizar cantidades por ID.*proporciones.*peso total/);
});

it("covers all 48 guide topics and all supporting UI labels in the selected language",async()=>{
  const {guideCategories,guideTargetLabels}=await import("./topics");
  const {translateLocaleFromEnglish}=await import("../packing/ui-locales");
  const pairs=[...guideTopics.flatMap(topic=>[topic.title,topic.path,...topic.steps,...(topic.tip?[topic.tip]:[])]), ...Object.values(guideCategories),...Object.values(guideTargetLabels)];
  expect(guideTopics).toHaveLength(48);
  for(const [zh,en] of pairs)for(const {code} of SUPPORTED_LANGUAGES){
    const actual=translateUi(zh,code,en);
    if(code==="zh"||code==="en")expect(actual).toBe(code==="zh"?zh:en);
    else {
      expect(translateLocaleFromEnglish(en,code),`${code}: ${en}`).toBeTruthy();
      expect(actual,`${code}: ${en}`).not.toBe(en);
    }
  }
});

it("requires the maximum permitted cumulative top load, not actual planned mass, in every language",()=>{
  const stack=guideTopics.find(topic=>topic.id==="stack-pallets")!;
  const pair=stack.steps[1];
  const constraints={
    zh:["累计上压上限","不是上层货物的计划重量","视为未核验"],
    "zh-TW":["累計上壓上限","而非上方貨物的規劃重量","視為未驗證"],
    en:["maximum cumulative load permitted","not the planned weight","as unverified"],
    de:["maximal zulässige kumulierte Auflast","nicht das geplante Gewicht","als ungeprüft"],
    fr:["charge supérieure cumulée maximale autorisée","non le poids prévu","n’est pas vérifié"],
    es:["carga superior acumulada máxima permitida","no el peso previsto","sin verificar"],
    pt:["carga superior acumulada máxima permitida","não o peso planejado","não verificado"],
    ja:["上部累積荷重の許容上限","計画重量ではありません","未確認として扱います"],
    ko:["최대 허용 누적 상부 하중","계획 중량이 아닙니다","검증되지 않은 것으로"],
    ar:["الحد الأقصى للحمل العلوي التراكمي المسموح به","لا الوزن المخطط","غير متحقق منه"],
    ru:["предельно допустимую суммарную нагрузку сверху","не плановую массу","непроверенным"],
    it:["carico superiore cumulativo massimo consentito","non il peso previsto","non verificato"],
    pl:["maksymalne dopuszczalne łączne obciążenie od góry","a nie planowaną masę","niezweryfikowane"],
    nl:["maximaal toegestane cumulatieve bovenlast","niet het geplande gewicht","niet geverifieerd"],
  } as const;
  for (const {code} of SUPPORTED_LANGUAGES){
    const translated=translateUi(pair[0],code,pair[1]);
    for(const constraint of constraints[code]) expect(translated,code).toContain(constraint);
    expect(translated,code).toContain("0");
  }
});

it("uses separate Korean actions for a missing unit and reversing a loaded confirmation",()=>{
  const scan=guideTopics.find(topic=>topic.id==="scan")!;
  const pair=scan.steps[1],korean=translateUi(pair[0],"ko",pair[1]);
  expect(korean).toContain("누락된 적재 단위");
  expect(korean).toContain("적재 확인 취소");
  expect(korean).toMatch(/그 자리에 유지해야 하면.*위치를 잠그세요/);
  expect(korean).not.toContain("분실");
});
