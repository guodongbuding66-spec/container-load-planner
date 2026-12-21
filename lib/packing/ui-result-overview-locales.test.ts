import { expect, it } from "vitest";
import { SUPPORTED_LANGUAGES, translateUi } from "./translate-ui";
import { translateResultOverview } from "./ui-result-overview-locales";

it("translates all four localized result quantities without changing the English and Chinese entries", () => {
  for (const {code} of SUPPORTED_LANGUAGES) {
    if(code==="zh"||code==="en") continue;
    for(const key of ["Loaded cartons","Order demand","Loaded gross weight","Pending dimensions","Load result summary","Search in progress. This is a provisional layout."]) {
      expect(translateResultOverview(key,code),code+":"+key).toBeTruthy();
      expect(translateUi("中文",code,key)).not.toBe(key);
    }
    expect(translateResultOverview("Unknown untranslated phrase",code)).toBeUndefined();
  }
  expect(translateUi("已装箱数","zh","Loaded cartons")).toBe("已装箱数");
  expect(translateUi("已装箱数","en","Loaded cartons")).toBe("Loaded cartons");
  expect(translateUi("订单需求","ar","Order demand")).toBe("كمية الطلب");
  expect(translateUi("已装毛重","de","Loaded gross weight")).toBe("Bruttogewicht der Ladung");
});
