import {expect,it} from "vitest";
import {GAP_FILL_SCOPE} from "./ui-gap-fill-scope";
import {SUPPORTED_LANGUAGES} from "./ui-locales";
it.each(SUPPORTED_LANGUAGES)("supplies a non-fallback gap-fill scope for $code",({code})=>{
 const [title,note]=GAP_FILL_SCOPE[code];
 expect(title.length).toBeGreaterThan(4);expect(note.length).toBeGreaterThan(15);
 if(code!=="en"){expect(title).not.toBe(GAP_FILL_SCOPE.en[0]);expect(note).not.toBe(GAP_FILL_SCOPE.en[1]);}
});
