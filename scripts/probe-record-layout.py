"""Chromium static markup + source CSS fixture. Does not execute React or app dependencies."""
import json,os,re
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent.parent
out=Path(os.environ.get('QA_LAYOUT_OUTPUT',root/'docs/qa-v4.1.13/record-layout'));out.mkdir(parents=True,exist_ok=True)
css='\n'.join((root/'app'/name).read_text() for name in ['globals.css','features.css','scene-workbench.css','compact-workspace.css','cargo-workbench.css','tokens.css','workbench-layout.css'])
css=re.sub(r'@import\s+"tailwindcss"\s*;','',css)
def markup(lang,theme,editable):
    en=lang=='en'; words=['Search carton positions','12,301–12,400 / 20,000 records','Per page','Go','Copy All Rows','Export Excel'] if en else ['搜索箱位','12,301–12,400 / 20,000 条','每页','跳转','复制全部明细','导出 Excel']
    search,status,size,go,copy,export=words
    choose='' if editable else f'<label class="record-page-size">{size}<select aria-label="{size}"><option>100</option></select></label>'
    return f'''<!doctype html><html lang="{lang}" data-theme="{theme}"><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>{css}</style></head><body><main class="app-shell compact-workspace cargo-workbench" data-workflow-step="7"><div class="app-main"><div class="workspace-flow"><article class="panel record-panel"><div class="excel-data-grid" id="grid"><div class="data-grid-toolbar"><div class="record-page-controls"><label class="record-search"><svg width="15" height="15" viewBox="0 0 15 15"><circle cx="6" cy="6" r="4" stroke="currentColor" fill="none"/><path d="M9 9l4 4" stroke="currentColor"/></svg><input type="search" placeholder="{search}" aria-label="{search}"></label><span role="status">{status}</span>{choose}<div class="record-pagination" role="group"><button type="button" class="button small" aria-label="Previous">‹</button><span>124 / 200</span><button type="button" class="button small" aria-label="Next">›</button><div class="record-page-jump"><input type="text" inputmode="numeric" value="124" aria-label="Page"><button type="button" class="button small">{go}</button></div></div></div><div class="data-grid-actions"><button type="button" class="button small">{copy}</button><button type="button" class="button small">{export}</button></div></div><div class="excel-data-grid-scroll" role="region" tabindex="0"><table><thead><tr>{''.join(f'<th>{label}</th>' for label in ['#','SKU','Pallet','X mm','Y mm','Z mm','L × W × H mm','Weight kg','Batch'])}</tr></thead><tbody>{''.join(f'<tr><td>{i}</td><td>SKU-{i}</td><td>P-004</td><td>1,200</td><td>800</td><td>300</td><td>800 × 600 × 300</td><td>12.5</td><td>20261201</td></tr>' for i in range(12301,12401))}</tbody></table></div></div></article></div></div></main></body></html>'''
rows=[]
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_EXECUTABLE','/usr/lib/chromium/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'],timeout=15000)
 page=browser.new_page()
 for width in [320,390,768,1024,1440]:
  for lang in ['zh','en']:
   for theme in ['light','dark']:
    for editable in [False,True]:
     ident=f'{width}-{lang}-{theme}-'+('fixed' if editable else 'adjustable')
     page.set_viewport_size({'width':width,'height':900});page.set_content(markup(lang,theme,editable),wait_until='domcontentloaded')
     res=page.evaluate('''() => {const g=document.querySelector('#grid'),r=g.getBoundingClientRect(),s=g.querySelector('.excel-data-grid-scroll'),controls=[...g.querySelectorAll('button,input,select')],issues=[];if(document.documentElement.scrollWidth>innerWidth+1)issues.push('document overflow');for(const c of controls){const b=c.getBoundingClientRect();if(b.left<r.left-1||b.right>r.right+1||c.scrollWidth>c.clientWidth+2&&c.tagName==='BUTTON')issues.push('clipped '+c.outerHTML.slice(0,90));}for(let i=0;i<controls.length;i++)for(let j=i+1;j<controls.length;j++){const a=controls[i].getBoundingClientRect(),b=controls[j].getBoundingClientRect();if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1)issues.push('control overlap');}const top=s.getBoundingClientRect().top;s.scrollTop=500;const h=s.querySelector('th').getBoundingClientRect();if(Math.abs(h.top-top)>3)issues.push('header not sticky');if(s.clientHeight>442)issues.push('unbounded table height');return {issues,tableWidth:s.clientWidth,scrollWidth:s.scrollWidth};}''')
     rows.append({'id':ident,**res})
     if ident in ['320-en-light-adjustable','390-zh-dark-adjustable','768-en-dark-fixed','1440-en-light-adjustable']:
      page.locator('#grid').screenshot(path=str(out/(ident+'.png')),animations='disabled')
 browser.close()
(out/'results.json').write_text(json.dumps({'scope':'Static markup + source CSS; not application runtime','cases':rows},ensure_ascii=False,indent=2))
fails=[r for r in rows if r['issues']];print(f'{len(rows)-len(fails)}/{len(rows)} isolated record layouts passed');print(json.dumps(fails,ensure_ascii=False,indent=2));raise SystemExit(bool(fails))
