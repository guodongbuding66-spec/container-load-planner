import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {extractLabels} from '../scripts/audit-localization.mjs';
import {SUPPORTED_LANGUAGES,translateLocaleFromEnglish} from '../lib/packing/ui-locales.ts';
import {translateLandingMarketing} from '../lib/packing/ui-landing-marketing.ts';

test('task cards, 12 tool guides, adoption and final prompt have all 14 locales',()=>{
  const source=readFileSync(new URL('../components/landing-capability-map.tsx',import.meta.url),'utf8');
  const entries=new Map(extractLabels(source).entries.map(e=>[e.explicit,e.source]));
  // Labels of the card and tool arrays also flow into tr(zh,en).
  for(const [,zh,en] of source.matchAll(/\[(?:"[a-z-]+",)?"([^"\n]+)",\s*"([^"\n]+)"\]/g))entries.set(en,zh);
  assert.ok(entries.size>=74);
  for(const {code} of SUPPORTED_LANGUAGES){
    for(const [en,zh] of entries){
      assert.ok(zh&&en);
      if(code==='en'||code==='zh')continue;
      const marketing=translateLandingMarketing(en,code);
      assert.ok(marketing,`${code} missing marketing key: ${en}`);
      assert.ok(translateLocaleFromEnglish(en,code),`${code} missing runtime lookup: ${en}`);
      assert.notEqual(marketing,en,`${code} unexpected English fallback: ${en}`);
    }
  }
});
