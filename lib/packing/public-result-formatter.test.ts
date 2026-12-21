import {expect,it} from "vitest";
import {getPublicResultFormatter} from "./public-result-formatter";

it("shows the measured volume of a 10 mm carton rather than rounding it to zero", () => {
  expect(getPublicResultFormatter("en")(10**3/1e9)).toBe("0.000001");
  expect(getPublicResultFormatter("de")(10**3/1e9)).toBe("0,000001");
  expect(getPublicResultFormatter("en")(0)).toBe("0");
  expect(getPublicResultFormatter("en")(1e-21)).toBe("1E-21");
  expect(getPublicResultFormatter("en")(2.4582345)).toBe("2.45823");
});
