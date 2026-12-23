import {describe,expect,it} from "vitest";
import {autoOpenPlanView} from "./plan-views";

describe("automatic plan view startup",()=>{
  it("does not start 3D for a small preview of a known large order",()=>{
    expect(autoOpenPlanView(670,0)).toBe(false);
    expect(autoOpenPlanView(670,125)).toBe(false);
    expect(autoOpenPlanView(201,28)).toBe(false);
  });
  it("waits for a stable snapshot for large in-progress layouts",()=>{
    expect(autoOpenPlanView(120,240)).toBe(false);
    expect(autoOpenPlanView(199,200)).toBe(false);
    expect(autoOpenPlanView(200,199)).toBe(false);
  });
  it("automatically opens finished and partially filled large plans",()=>{
    expect(autoOpenPlanView(330,87,true)).toBe(true);
    expect(autoOpenPlanView(1160,1160,true)).toBe(true);
    expect(autoOpenPlanView(200,200,true)).toBe(true);
  });
  it("retains automatic loading on small orders",()=>{
    expect(autoOpenPlanView(199,199)).toBe(true);
    expect(autoOpenPlanView(12,9)).toBe(true);
  });
});
