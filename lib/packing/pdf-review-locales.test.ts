import {it,expect} from "vitest";
import {SUPPORTED_LANGUAGES} from "./ui-locales";
import {localizedPdfReviewScope,pdfReviewLabels,wrapPdfReviewScope} from "./pdf-review-locales";
import type {ReviewCheck} from "./plan-review";

const scope=(text:string):ReviewCheck["scope"]=>["原文保留",text];
const access=scope("Checked straight door passage, blockers and support order for 127 cartons. Load conflicts 31, unload conflicts 12, unassigned cartons 9. People and equipment are excluded.");
const rear=scope("The clear suffix from the rearmost carton to the door is 546 mm. On-site blocking, lashing or other restraints and their capacity still require verification.");
const bearing=scope("Checks static vertical top load against entered ratings; crate frames, local floor pressure and dynamic transport loads remain unverified.");

it("keeps path counts and measured clearance exact in all locales and does not invent uncovered evidence",()=>{
  for(const {code} of SUPPORTED_LANGUAGES){
    const counts=localizedPdfReviewScope(access,code)!;
    expect(counts.match(/\d+/g)).toEqual(["127","31","12","9"]);
    expect(localizedPdfReviewScope(rear,code)).toContain("546 mm");
    expect(localizedPdfReviewScope(bearing,code)).toBeTruthy();
    expect(localizedPdfReviewScope(scope("A novel safety issue."),code)).toBeUndefined();
    expect(Object.values(pdfReviewLabels(code).states)).toHaveLength(4);
  }
  expect(localizedPdfReviewScope(bearing,"es")).toMatch(/No verifica/);
  expect(localizedPdfReviewScope(rear,"es")).toMatch(/deben comprobarse in situ/);
  expect(localizedPdfReviewScope(access,"es")).toMatch(/No se simularon personas ni equipos/);
});

it("keeps European words together and bounds unavoidable unbroken labels",()=>{
  expect(wrapPdfReviewScope("cajas sin parada: 7",x=>x.length,12)).toEqual(["cajas sin","parada: 7"]);
  expect(wrapPdfReviewScope("数据一致性",x=>x.length,3)).toEqual(["数据一","致性"]);
});

it("retains the measured pallet gap, upper-unit count and signed inset in every translated scope",()=>{
  const path=scope("Bounded cargo-envelope access search; no route found does not prove impossibility. On-site teams arrange the actual loading operations.");
  const raw="Confirm lashing, blocking or other restraints and their capacity on site. Largest gap between pallet envelopes 2345 mm, 2 upper units. Minimum projected cargo centre inset -12 mm assuming uniform cartons. Adjacent envelopes do not prove contact. Check actual support and stability.";
  for(const {code} of SUPPORTED_LANGUAGES){
    if(code==="zh"||code==="en")continue;
    expect(localizedPdfReviewScope(path,code)).toBeTruthy();
    const translated=localizedPdfReviewScope(scope(raw),code);
    expect(translated?.match(/-?\d+/g)).toEqual(["2345","2","-12"]);
    expect(localizedPdfReviewScope(scope(raw+" Additional risk."),code)).toBeUndefined();
  }
});
