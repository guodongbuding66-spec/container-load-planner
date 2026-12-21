import {expect,it} from "vitest";
import {SUPPORTED_LANGUAGES} from "./ui-locales";
import {viewportGeometryText,viewportReviewLabels} from "./ui-viewport-review";

const valid = {loadedCount:3,valid:true};
const invalid = {...valid,valid:false};
const empty = {loadedCount:0,valid:true};
const ready = {editing:false,working:false};
const cases = [
  {...ready,editing:true,plan:invalid},
  {...ready,plan:empty},
  {...ready,plan:valid},
  {...ready,plan:invalid},
  {...ready,working:true},
  ready,
] as const;

it.each(SUPPORTED_LANGUAGES.map(l=>l.code))("uses same-language geometry titles and all six status branches (%s)", code=>{
 const prefix = viewportReviewLabels(code)[0] + " · ";
 const actual = cases.map(state=>viewportGeometryText(code,state));
 const short = actual.map((text,i)=>{
  if(i>=4){expect(text).not.toContain(prefix);return text;}
  expect(text.startsWith(prefix)).toBe(true);
  return text.slice(prefix.length);
 });
 expect(new Set(short).size).toBe(6);
 expect(short.every(text=>text===text.trim() && text.length>3)).toBe(true);
 if(code!=="en" && code!=="zh"){
  const english=cases.map((state,i)=>viewportGeometryText("en",state).replace(i<4?"Geometric layout · ":"",""));
  short.forEach((text,i)=>expect(text).not.toBe(english[i]));
 }
 expect(viewportGeometryText(code,{...ready,editing:true,plan:empty})).toBe(actual[0]);
 expect(viewportGeometryText(code,{...ready,editing:true})).toBe(short[0]);
});

it("does not label geometry verification as a formal approval in German or Arabic",()=>{
 expect(viewportGeometryText("de",{...ready,plan:valid})).toBe("Geometrische Anordnung · Layoutprüfung bestanden");
 expect(viewportGeometryText("de",{...ready,plan:invalid})).toBe("Geometrische Anordnung · Prüfprobleme");
 expect(viewportGeometryText("ar",{...ready,plan:valid})).toBe("التخطيط الهندسي المكاني · اجتاز الترتيب التحقق");
 expect(viewportGeometryText("ar",{...ready,plan:empty})).toBe("التخطيط الهندسي المكاني · لم تُحمّل أي بضائع؛ راجع الأسباب");
});
