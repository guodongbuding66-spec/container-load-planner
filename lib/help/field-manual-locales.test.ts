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
