import {describe,expect,it} from "vitest";
import {featureCopy,installFeatureCopy,restoreBrowserLabels,sharedEnglishKeys} from "./browser-feature-copy";
import {SUPPORTED_LANGUAGES} from "./ui-registry";

describe("static browser language packs",()=>{
  it("keeps the embedded languages available and binds every other table independently",()=>{
    const title=featureCopy(0,{zh:"标题",en:"Title"});
    const labels=featureCopy<string[]>(1,{});
    expect(title.zh).toBe("标题");
    expect(title.en).toBe("Title");
    expect(Object.keys(title).sort()).toEqual(SUPPORTED_LANGUAGES.map(({code})=>code).sort());
    const extra=SUPPORTED_LANGUAGES.filter(({code})=>code!=="zh"&&code!=="en");
    for(const {code} of extra){
      expect(()=>labels[code]).toThrow("Unprepared feature language");
      installFeatureCopy(code,["title-"+code,[code,"{0}"]]);
    }
    for(const {code} of extra.reverse()){
      expect(title[code]).toBe("title-"+code);
      expect(labels[code]).toEqual([code,"{0}"]);
    }
  });

  it("formats selected display rows lazily and refreshes on reinstallation",()=>{
    const labels=featureCopy(3,{en:{title:"Title"}},(title:string)=>({title}));
    expect(()=>labels.fr).toThrow("Unprepared");
    installFeatureCopy("fr",[0,0,0,["Titre"]]);
    installFeatureCopy("it",[0,0,0,["Titolo"]]);
    const first=labels.fr;
    expect(first.title).toBe("Titre");
    expect(labels.it.title).toBe("Titolo");
    expect(labels.fr).toBe(first);
    installFeatureCopy("fr",[0,0,0,["Nouveau"]]);
    expect(labels.fr.title).toBe("Nouveau");
    installFeatureCopy("it",[0,0,0,[42]]);
    expect(()=>labels.it).toThrow("Invalid");
  });

  it("reconstructs exact shared keys with no fallback for missing values",()=>{
    const keys=sharedEnglishKeys({a:"Title",b:"A",c:"Title",d:"Title ",e:"title"});
    expect(keys).toEqual(["A","Title","Title ","title"]);
    const result=restoreBrowserLabels({"Other":"Autre"},["","Titre",null,"titre"],keys);
    expect(result).toEqual({A:"",Title:"Titre",title:"titre",Other:"Autre"});
    expect(Object.hasOwn(result,"Title ")).toBe(false);
    expect(()=>restoreBrowserLabels({},["invalid"],keys)).toThrow("Inconsistent language pack");
  });
});
