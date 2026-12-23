import { guideCategories, guideTopics, type GuideCategory } from "./topics";
import {translateLocaleFromEnglish} from "../packing/ui-lookup";
import type {UiLanguage} from "../packing/ui-registry";

function normalize(text: string) {
  const folded=text.normalize("NFKC").toLowerCase().normalize("NFD")
    // Fold Latin accents and Arabic vocalization, not distinctions in kana or other scripts.
    .replace(/(\p{Script=Latin})\p{M}+/gu,"$1")
    .replace(/[\u064b-\u0652\u0670]/gu,"")
    .normalize("NFC");
  return folded.replace(/[^\p{L}\p{N}\p{M}]+/gu," ").trim();
}

export const guidePopularQueries = [
  {id:"auto-pallet",words:["几箱一托","Cartons per pallet"]},
  {id:"stack-pallets",words:["只装一层","One layer"]},
  {id:"feet",words:["托脚","Pallet feet"]},
  {id:"isolate",words:["孤立整托","Isolate pallet"]},
  {id:"marks",words:["唛头","Shipping mark"]},
  {id:"fleet",words:["多柜","Multi-container"]},
] as const;

/** Keep source-language matches available; also index the words users actually see in their locale. */
const buildIndex = (language?:UiLanguage) => {
  const localized=(pair:readonly [string,string])=>language ? translateLocaleFromEnglish(pair[1],language) : undefined;
  return guideTopics.map(topic=>{
    const keywords=normalize(topic.keywords);
    const fields=[guideCategories[topic.category],topic.path,...topic.steps,...(topic.tip?[topic.tip]:[])];
    const translation=localized(topic.title);
    const aliases=guidePopularQueries.filter(entry=>entry.id===topic.id).flatMap(({words})=>{
      const copy=localized(words);
      return copy?[...words,copy]:[...words];
    }).map(normalize);
    return {
      topic,
      titles:[...topic.title,...(translation?[translation]:[])].map(normalize),
      keywords, aliases,
      body:normalize(fields.flatMap(pair=>{
        const copy=localized(pair);
        return copy?[...pair,copy]:[...pair];
      }).join(" ")),
    };
  });
};
const baseIndex=buildIndex();
let localizedIndex:{language:UiLanguage;entries:ReturnType<typeof buildIndex>}|undefined;

export function searchGuide(query:string,category:GuideCategory|"all"="all",language?:UiLanguage){
  const localized=language&&language!=="zh"&&language!=="en";
  if(localized&&localizedIndex?.language!==language)localizedIndex={language,entries:buildIndex(language)};
  const index=localized?localizedIndex?.entries??baseIndex:baseIndex;
  const phrase = normalize(query).replace(/^(?:请问)?(?:为什么|怎么|怎样|如何)(?:设置|使用|开启|打开)?\s*/u,"").replace(/\s*(?:教程|怎么用)$/u,"");
  const terms = phrase ? phrase.split(" ") : [];
  return index.flatMap(({topic,titles,keywords,aliases,body}) => {
    if (category!=="all" && topic.category!==category) return [];
    const scores = terms.map(term => (titles.some(title=>title.includes(term))||aliases.some(alias=>alias.includes(term))) ? 8 : keywords.includes(term) ? 5 : body.includes(term) ? 1 : 0);
    if (scores.includes(0)) return [];
    const phraseScore = phrase && aliases.includes(phrase) ? 60 : phrase && titles.some(title=>title===phrase) ? 40
      : phrase && titles.some(title=>title.includes(phrase)) ? 20
      : phrase && keywords.includes(phrase) ? 12 : 0;
    return [{topic,score:phraseScore+scores.reduce<number>((sum,score)=>sum+score,0)}];
  }).sort((a,b)=>b.score-a.score).map(({topic})=>topic);
}
