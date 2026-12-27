import {readFileSync} from "node:fs";
import {afterEach,expect,it,vi} from "vitest";
import {consumeMeasuredReview,openMeasuredReview,reviewTabText} from "./measured-review-tab";
import {SUPPORTED_LANGUAGES} from "./ui-registry";

afterEach(()=>{vi.unstubAllGlobals();});

function launch() {
  const entries=new Map<string,string>();
  const sessionStorage:Storage={
    get length(){return entries.size;},
    key:i=>Array.from(entries.keys())[i]??null,
    clear:()=>entries.clear(),
    getItem:key=>entries.get(key)??null,
    removeItem:key=>{entries.delete(key);},
    setItem:(key,data)=>{entries.set(key,data);},
  };
  const tab={opener: {connected:true},sessionStorage,location:{replace:vi.fn()},close:vi.fn()};
  const open=vi.fn(()=>tab);
  vi.stubGlobal("window",{open,location:{
    origin:"https://local.example",
    pathname:"/app",
    href:"https://local.example/app?from=original#prior",
  }});
  return {open,tab,sessionStorage};
}

it("hands over data only to the new tab, severs the opener and consumes it once",()=>{
  const {open,tab,sessionStorage}=launch();
  sessionStorage.setItem("unrelated","keep");
  tab.location.replace.mockImplementation(()=>{
    expect(tab.opener).toBeNull();
    expect(sessionStorage.length).toBe(2);
  });
  openMeasuredReview('{"sku":"DEMO-PRIVATE"}');
  expect(open).toHaveBeenCalledWith("about:blank","_blank");
  expect(tab.location.replace).toHaveBeenCalledWith("https://local.example/app#measured-review");
  expect(consumeMeasuredReview(sessionStorage)).toBe('{"sku":"DEMO-PRIVATE"}');
  expect(consumeMeasuredReview(sessionStorage)).toBeNull();
  expect(sessionStorage.getItem("unrelated")).toBe("keep");
  expect(tab.close).not.toHaveBeenCalled();
});

it("does not fall back to shared storage if the new tab is blocked",()=>{
  vi.stubGlobal("window",{open:()=>null});
  expect(()=>openMeasuredReview("DEMO")).toThrow("popup");
});

it("closes the unused tab without navigating if storage rejects the draft",()=>{
  const {tab,sessionStorage}=launch();
  vi.spyOn(sessionStorage,"setItem").mockImplementation(()=>{throw Error("quota");});
  expect(()=>openMeasuredReview("DEMO")).toThrow("quota");
  expect(tab.location.replace).not.toHaveBeenCalled();
  expect(tab.close).toHaveBeenCalledOnce();
});

it("clears the temporary copy if navigation fails",()=>{
  const {tab,sessionStorage}=launch();
  tab.location.replace.mockImplementation(()=>{throw Error("navigation");});
  expect(()=>openMeasuredReview("DEMO")).toThrow("navigation");
  expect(sessionStorage.length).toBe(0);
  expect(tab.close).toHaveBeenCalledOnce();
});

it("includes separate draft instructions for each supported language",()=>{
  for(const {code} of SUPPORTED_LANGUAGES){
    const labels=reviewTabText(code);
    expect(Object.values(labels)).toHaveLength(5);
    expect(Object.values(labels).every(label=>label.trim().length>0)).toBe(true);
    if(code!=="en")expect(labels.banner).not.toBe(reviewTabText("en").banner);
  }
});

it("keeps both expired-link paths translatable through hydration and subsequent switches",()=>{
  const source=readFileSync(new URL("../../components/packing-app.tsx",import.meta.url),"utf8");
  expect(source).not.toContain("reviewTabText(getAppLanguage()).expired");
  expect(source.match(/setMessage\(\{reviewFailure:"expired"\},"error"\)/g)).toHaveLength(2);
  expect(source).toContain('"reviewFailure" in message ? reviewTabText(language)[message.reviewFailure]');
  const failure={reviewFailure:"expired"} as const;
  const notices=SUPPORTED_LANGUAGES.map(({code})=>reviewTabText(code)[failure.reviewFailure]);
  expect(new Set(notices).size).toBe(SUPPORTED_LANGUAGES.length);
});
