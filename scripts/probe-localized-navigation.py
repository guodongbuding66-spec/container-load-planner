"""Isolated CSS layout probe. Static markup mirrors WorkflowSteps, not a React/app runtime test.
Requires Python Playwright and Chromium; does not install or replace app dependencies.
"""
import json, os, re, subprocess
from html import escape
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent.parent
out=Path(os.environ.get('QA_LAYOUT_OUTPUT', root/'docs/qa-v4.1.19/localized-navigation'));out.mkdir(parents=True,exist_ok=True)
css='\n'.join((root/'app'/name).read_text() for name in ['globals.css','features.css','scene-workbench.css','compact-workspace.css','cargo-workbench.css','tokens.css','workbench-layout.css'])
# Only remove the Tailwind build directive (not available in this isolated fixture).
css=re.sub(r'@import\s+"tailwindcss"\s*;', '',css)
rows=[]
# Resolve the exact current dictionary and interpolation code in Node; no manual language fixtures.
copy=json.loads(subprocess.check_output(['node','--experimental-transform-types','--import','./scripts/register-benchmark-test-loader.mjs','--input-type=module','-e',"""
import {SUPPORTED_LANGUAGES,translateUi,interpolateUi} from './lib/packing/translate-ui.ts';
const steps=[['选柜型','Container'],['底托选项','Floor options'],['录入货物','Cargo'],['散箱布置','Loose layout'],['装载规则','Rules'],['核对计算','Review'],['查看方案','Results']];
console.log(JSON.stringify(Object.fromEntries(SUPPORTED_LANGUAGES.map(({code,dir,htmlLang})=>[code,{dir,htmlLang,labels:steps.map(([zh,en])=>translateUi(zh,code,en)),simple:translateUi('极简 3 步',code,'Simple 3-Step'),expert:translateUi('专家 7 步',code,'Expert 7-Step'),steps3:interpolateUi(['步骤 ',' / ',''],[2,3],code),steps7:interpolateUi(['步骤 ',' / ',''],[3,7],code)}]))));
"""],cwd=root,text=True))
labels={lang:[escape(x) for x in v['labels']] for lang,v in copy.items()}
def markup(lang, simple, expanded, theme):
    ids=[1,3,7] if simple else list(range(1,8)); current=3
    mode=escape(copy[lang]['simple' if simple else 'expert'])
    modebutton=f'<button class="mode-switch-pill{" is-simple" if simple else ""}" aria-pressed="{str(simple).lower()}">{mode}</button>'
    step=f'{escape(copy[lang]["steps3" if simple else "steps7"])} · <strong>{labels[lang][current-1]}</strong>'
    def buttons(mobile):
        return ''.join(f'<button type="button" class="{"current" if i==current else "available" if i<current else "locked"}" {"aria-current=step" if i==current else ""} {"disabled" if i>current else ""}><span class="wizard-step-number">{n+1}</span><{"span" if mobile else "strong"}>{labels[lang][i-1]}</{"span" if mobile else "strong"}></button>' for n,i in enumerate(ids))
    return f'''<!doctype html><html lang="{copy[lang]['htmlLang']}" dir="{copy[lang]['dir']}" data-theme="{theme}"><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>{css}</style></head><body><main class="app-shell compact-workspace cargo-workbench" data-workflow-step="3"><div class="app-main"><div class="workspace-flow"><div class="wizard-steps-shell" id="workflow-navigation"><div class="mobile-step-capsule"><button class="mobile-step-trigger" aria-expanded="{str(expanded).lower()}"><span>{step}</span><svg width="16" height="16" viewBox="0 0 16 16"><path d="M3 6l5 5 5-5" fill="none" stroke="currentColor"/></svg></button>{modebutton}<nav class="mobile-step-drawer" {'' if expanded else 'hidden'}>{buttons(True)}</nav></div><div class="wizard-steps-row"><nav class="wizard-steps{' wizard-steps-simple' if simple else ''}">{buttons(False)}</nav>{modebutton}</div></div></div></div></main></body></html>'''
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_EXECUTABLE','/usr/lib/chromium/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'],timeout=15000)
    page=browser.new_page()
    for width in [320,1440]:
      for lang in copy:
       for simple in [False,True]:
        for theme in ['light','dark']:
          for expanded in ([True] if width<768 else [False]):
            ident=f'{width}-{lang}-{"simple" if simple else "expert"}-{theme}-{"open" if expanded else "closed"}'
            page.set_viewport_size({'width':width,'height':900});page.set_content(markup(lang,simple,expanded,theme),wait_until='domcontentloaded')
            results=page.evaluate(r'''() => {const root=document.querySelector('#workflow-navigation'),visible=e=>e.getClientRects().length>0&&getComputedStyle(e).visibility!=='hidden',controls=[...root.querySelectorAll('button')].filter(visible),r=root.getBoundingClientRect();const issues=[];if(document.documentElement.scrollWidth>innerWidth+1)issues.push('document overflow');if(controls.filter(e=>e.classList.contains('mode-switch-pill')).length!==1)issues.push('mode control count');for(const b of controls){const q=b.getBoundingClientRect();if(q.left<r.left-1||q.right>r.right+1||b.scrollWidth>b.clientWidth+2)issues.push('clipped: '+b.innerText);for(const c of b.querySelectorAll('strong,span')){const s=c.getBoundingClientRect();if(s.right>q.right+1||s.left<q.left-1)issues.push('label outside button: '+c.innerText);}}for(let i=0;i<controls.length;i++)for(let j=i+1;j<controls.length;j++){const a=controls[i].getBoundingClientRect(),b=controls[j].getBoundingClientRect();if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1)issues.push('overlapping controls');}const rgb=s=>s.match(/[\d.]+/g).slice(0,3).map(Number);const lum=s=>rgb(s).map(n=>n/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);const selected=controls.find(b=>b.classList.contains('current'));let contrast=null;if(!selected)issues.push('current selection missing');else{const label=selected.querySelector('strong,span:not(.wizard-step-number)');const a=lum(getComputedStyle(label).color),b=lum(getComputedStyle(selected).backgroundColor);contrast=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);if(contrast<4.5)issues.push('selected label contrast below 4.5: '+contrast);}return {controls:controls.length,contrast,issues};}''')
            rows.append({'id':ident,**results})
            if ident in ['320-ar-expert-dark-open','320-ru-expert-light-open','1440-de-expert-light-closed','1440-ja-simple-dark-closed']:
                page.locator('#workflow-navigation').screenshot(path=str(out/(ident+'.png')),animations='disabled')
    browser.close()
(out/'results.json').write_text(json.dumps({'scope':'Actual runtime dictionary + static equivalent markup + project CSS; not React/application/browser end-to-end','cases':rows},ensure_ascii=False,indent=2))
fails=[r for r in rows if r['issues']]
print(f'{len(rows)-len(fails)}/{len(rows)} isolated CSS layouts passed');print(json.dumps(fails,ensure_ascii=False,indent=2));raise SystemExit(bool(fails))
