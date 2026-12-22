import {expect,it} from "vitest";
import {MIXED_GAP_COPY,mixedGapText} from "./mixed-gap-copy";
import {SUPPORTED_LANGUAGES,translateUi,translateDiagnostic} from "./translate-ui";
it.each(SUPPORTED_LANGUAGES.map(l=>l.code))("localizes the mixed-shape draft restriction with both software thresholds in %s",code=>{
 const text=mixedGapText(code);
 expect(text).toContain("150 mm");expect(text).toContain("300 mm");
 expect(translateUi(MIXED_GAP_COPY.zh,code,MIXED_GAP_COPY.en)).toBe(text);
 expect(translateDiagnostic(MIXED_GAP_COPY.zh,code)).toBe(text);
 if(code!=="en")expect(text).not.toBe(MIXED_GAP_COPY.en);
 if(code!=="zh")expect(text).not.toBe(MIXED_GAP_COPY.zh);
});

it("keeps the typed fleet cause separate from arbitrary external text",async()=>{
 const {UnverifiedMixedGapError}=await import("./mixed-gap-copy");
 const cause=new UnverifiedMixedGapError();
 expect(cause).toBeInstanceOf(Error);expect(cause).toBeInstanceOf(UnverifiedMixedGapError);
 expect(new Error(cause.message)).not.toBeInstanceOf(UnverifiedMixedGapError);
});
