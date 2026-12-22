import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {extractLabels} from '../scripts/audit-localization.mjs';
import {SUPPORTED_LANGUAGES,translateLocaleFromEnglish} from '../lib/packing/ui-locales.ts';
const languages=SUPPORTED_LANGUAGES.map(l=>l.code).filter(l=>!['zh','en'].includes(l));
const load=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const addEntries=(set,source)=>extractLabels(source).entries.forEach(({explicit})=>{if(explicit)set.add(explicit);});
const addPairs=(set,source)=>[...source.matchAll(/\["[^"\n]+",\s*"([^"\n]+)"\]/g)].forEach(([,en])=>set.add(en));
const allLanguages=keys=>{
  for(const key of keys)for(const language of languages){
    const value=translateLocaleFromEnglish(key,language);
    assert.ok(value?.trim(),`${language} missing ${key}`);
    assert.deepEqual([...value.matchAll(/\{\d+\}/g)].map(x=>x[0]).sort(),[...key.matchAll(/\{\d+\}/g)].map(x=>x[0]).sort(),`${language} placeholder in ${key}`);
  }
};

test('all seven homepage workflow tabs, descriptions, diagrams and controls are localized',()=>{
  const source=load('components/cinematic-landing.tsx');
  const stage=source.match(/const SEVEN_ACTS = [\s\S]*?(?=const HERO_VIEWS)/)?.[0];
  const diagram=source.match(/function SevenActVisualStage\([\s\S]*?(?=export function CinematicLanding)/)?.[0];
  const ui=source.match(/<section[^>]+landing-workflow-title[\s\S]*?<\/section>/)?.[0];
  assert.ok(stage&&diagram&&ui);
  const keys=new Set();
  addPairs(keys,stage);
  for(const [,en] of stage.matchAll(/(?:title|desc|metric)En:\s*"([^"\n]+)"/g))keys.add(en);
  addEntries(keys,diagram);
  addEntries(keys,ui);
  assert.equal([...stage.matchAll(/titleEn:/g)].length,7);
  assert.equal(keys.size,62);
  allLanguages(keys);
});

test('default laboratory and first use show translated controls, all categories, and original four steps',async()=>{
  const {guideTopics,guideCategories}=await import('../lib/help/topics.ts');
  const source=load('components/landing-field-guide.tsx');
  const title=source.match(/<header className="cf-field-head">[\s\S]*?<div className="cf-field-work"/)?.[0];
  const firstInteraction=source.match(/\{active===0[\s\S]*?(?=\{active===1)/)?.[0];
  const index=source.match(/<div id="feature-manual"[\s\S]*?\n  <\/section>/)?.[0];
  const allLabs=source.match(/const labs = \[[\s\S]*?(?=const mixed)/)?.[0];
  assert.ok(title&&firstInteraction&&index&&allLabs);
  const keys=new Set();
  addEntries(keys,title);
  addEntries(keys,firstInteraction);
  addEntries(keys,index);
  addPairs(keys,allLabs.slice(0,allLabs.indexOf('{id:"pack"')));
  for(const [,en] of allLabs.matchAll(/label:\s*\["[^"\n]+",\s*"([^"\n]+)"\]/g))keys.add(en);
  for(const pair of Object.values(guideCategories))keys.add(pair[1]);
  const first=guideTopics.find(topic=>topic.id==='start');
  assert.ok(first);
  assert.equal(first.steps.length,4);
  for(const text of [first.title,first.path,...first.steps])keys.add(text[1]);
  const defaultChoices=guideTopics.filter(topic=>topic.category===first.category);
  assert.equal(defaultChoices.length,6);
  for(const topic of defaultChoices)keys.add(topic.title[1]);
  assert.ok(keys.size>=47);
  allLanguages(keys);
});

test('all four additional field labs retain localized instructions, controls and safety boundaries',()=>{
  const source=load('components/landing-field-guide.tsx');
  const allLabs=source.match(/const labs = \[[\s\S]*?(?=const mixed)/)?.[0];
  const interactive=source.match(/<div className="cf-field-work"[^>]*>[\s\S]*?<\/article>/)?.[0];
  assert.ok(allLabs&&interactive);
  const modes=[
    ['pack',1,'PALLET BUILD · NOT A STRENGTH CHECK'],
    ['plan',2,'SYNTHETIC ORDER · TOP VIEW'],
    ['check',3,'A geometric fit is not transport clearance'],
    ['crew',4,'SAMPLE RECORD · NOT A LOADING INSTRUCTION'],
  ];
  const total=new Set();
  for(const [id,n,boundary] of modes){
    const card=allLabs.match(new RegExp(`\\{id:"${id}"[\\s\\S]*?guide:"[^"]+"\\}`))?.[0];
    const start=interactive.indexOf(`{active===${n}`);
    const end=n===4?interactive.length:interactive.indexOf(`{active===${n+1}`);
    assert.ok(card&&start>=0&&end>start,id);
    const controls=interactive.slice(start,end),keys=new Set();
    addPairs(keys,card);
    addPairs(keys,controls);
    addEntries(keys,controls);
    assert.ok(keys.has(boundary),`${id}: safety/training text not covered`);
    for(const key of keys)total.add(key);
  }
  assert.ok(total.size>=49);
  allLanguages(total);
  // A localized training example isn't allowed to change any of its six
  // geometric numbers. Accept grouping and Arabic-Indic digits as typography.
  const sample=[...total].find(s=>s.startsWith('Sample: a 1,200 × 800 mm pallet'));
  assert.ok(sample);
  for(const language of languages){
    const value=translateLocaleFromEnglish(sample,language)
      .replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-0x660))
      .replace(/1[.,\s\u00a0\u202f]200/g,'1200');
    const dimensions=[...value.matchAll(/\d+(?:\s*×\s*\d+)+/g)].map(m=>m[0].split('×').map(Number));
    assert.deepEqual(dimensions,[[1200,800],[400,400,300]],language);
    assert.match(value,/144\s*(?:mm|мм|مم)/u,language);
  }
});
