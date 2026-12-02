"""Isolated Chromium fixture: project CSS, equivalent DOM and native dialog; not React/full app."""
from pathlib import Path
import os,re,json
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent.parent
out=Path(os.getenv('QA_LAYOUT_OUTPUT',root/'docs/qa-v4.1.15/command-layout'));out.mkdir(parents=True,exist_ok=True)
css='\n'.join((root/'app'/name).read_text() for name in ['globals.css','features.css','scene-workbench.css','compact-workspace.css','cargo-workbench.css','tokens.css','workbench-layout.css'])
css=re.sub(r'@import\s+"tailwindcss"\s*;','',css)
strings={
'zh':['全局命令搜索','搜索功能、步骤、单位、主题…','关闭命令面板','角色工作台','切换角色：包装工程（直达包装与打托）','↑↓ 选择 · Enter 执行 · Esc 关闭'],
'en':['Command palette','Search commands, steps, units, theme…','Close command palette','Workbench','Role: Enterprise Mgmt (ROI & Cost Audit)','↑↓ Navigate · Enter Run · Esc Close'],
'de':['Befehlspalette','Befehle, Schritte, Einheiten, Design suchen…','Befehlspalette schließen','Verpackungswerkbank','Verpackungstechnik und Lieferdokumentation','↑↓ Navigieren · Enter Ausführen · Esc Schließen'],
'ar':['لوحة الأوامر','ابحث عن الأوامر والخطوات والوحدات والمظهر…','إغلاق لوحة الأوامر','مساحة العمل','هندسة التعبئة والتغليف وإدارة المستودعات','↑↓ تنقل · Enter تنفيذ · Esc إغلاق']}
def html(lang,theme):
 a,b,c,d,e,f=strings[lang];direction='rtl' if lang=='ar' else 'ltr'
 rows=''.join(f'<button type="button" role="option" tabindex="-1" id="cmd-{i}" aria-selected="{str(i==0).lower()}" class="command-palette-item {"is-active" if i==0 else ""}"><span class="command-palette-group">{d}</span><span class="command-palette-label">{e} · {i+1}</span></button>' for i in range(20))
 return f'''<!doctype html><html lang="{lang}" dir="{direction}" data-theme="{theme}"><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>{css}</style></head><body><main class="app-shell cargo-workbench compact-workspace"><button class="button" id="trigger">Ctrl+K</button><button class="button" id="outside">Outside action</button><dialog class="command-palette-dialog" aria-label="{a}" aria-modal="true"><div class="command-palette-head"><svg width="16" height="16" aria-hidden="true"><circle cx="6" cy="6" r="4" fill="none" stroke="currentColor"/><path d="M9 9L15 15" stroke="currentColor"/></svg><input role="combobox" aria-controls="commands" aria-expanded="true" aria-activedescendant="cmd-0" placeholder="{b}"><button type="button" class="icon-button" aria-label="{c}" id="close">×</button></div><div id="commands" class="command-palette-list" role="listbox">{rows}</div><div class="command-palette-foot"><span>Ctrl+K / ⌘K</span><span>{f}</span></div></dialog></main><script>(()=>{{const d=document.querySelector('dialog'),inp=d.querySelector('input');document.querySelector('#trigger').onclick=()=>{{d.showModal();inp.focus()}};document.querySelector('#close').onclick=()=>d.close();d.addEventListener('cancel',e=>{{e.preventDefault();d.close()}});}})();</script></body></html>'''
results=[]
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_EXECUTABLE','/usr/lib/chromium/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'],timeout=15000)
 page=browser.new_page()
 for width,height in [(320,568),(390,844),(768,600),(1440,900),(640,300)]:
  for lang in strings:
   for theme in ['light','dark']:
    ident=f'{width}x{height}-{lang}-{theme}'
    page.set_viewport_size({'width':width,'height':height});page.set_content(html(lang,theme));page.locator('#trigger').click()
    issue=page.evaluate('''() => {const d=document.querySelector('dialog'), r=d.getBoundingClientRect(), issues=[];if(!d.matches(':modal'))issues.push('not modal');if(r.left<0||r.right>innerWidth+1||r.top<0||r.bottom>innerHeight+1)issues.push('dialog outside viewport');if(document.documentElement.scrollWidth>innerWidth+1)issues.push('page overflow');if(document.activeElement!==d.querySelector('input'))issues.push('initial focus');for(const c of d.querySelectorAll('.command-palette-head input,.command-palette-head button,.command-palette-foot,.command-palette-item')){const b=c.getBoundingClientRect();if(b.left<r.left-1||b.right>r.right+1||c.scrollWidth>c.clientWidth+2)issues.push('control overflow '+c.className)}const active=d.querySelector('.is-active'),style=getComputedStyle(active);const luminance=c=>{const n=c.match(/\\d+(?:\\.\\d+)?/g).slice(0,3).map(Number).map(x=>{x/=255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4});return .2126*n[0]+.7152*n[1]+.0722*n[2]};const a=luminance(style.color),b0=luminance(style.backgroundColor);if((Math.max(a,b0)+.05)/(Math.min(a,b0)+.05)<4.5)issues.push('active contrast below 4.5');const list=d.querySelector('.command-palette-list');if(list.clientHeight<30||list.scrollHeight<=list.clientHeight)issues.push('no scroll region');const last=list.lastElementChild;last.scrollIntoView({block:'nearest'});const l=list.getBoundingClientRect(),b=last.getBoundingClientRect();if(b.bottom>l.bottom+1||b.top<l.top-1)issues.push('active row not visible');list.scrollTop=0;document.querySelector('#outside').focus();if(document.activeElement.id==='outside')issues.push('background focus permitted');return issues}''')
    # Browser-native tab containment: focus can temporarily enter browser chrome, never background DOM controls.
    for _ in range(5):
     page.keyboard.press('Tab')
     if page.evaluate("['trigger','outside'].includes(document.activeElement.id)"):issue.append('Tab escaped to background')
    page.locator('dialog input').focus()
    if ident in ['320x568-en-light','390x844-ar-dark','1440x900-de-light','640x300-zh-dark']:
     page.screenshot(path=str(out/(ident+'.png')),animations='disabled')
    page.keyboard.press('Escape');page.wait_for_function("!document.querySelector('dialog').open")
    if page.evaluate("document.activeElement.id")!='trigger':issue.append('focus not restored')
    results.append({'id':ident,'issues':issue})
 browser.close()
(out/'results.json').write_text(json.dumps({'scope':'Equivalent static DOM + source CSS + native browser dialog; not React event wiring or full application','cases':results},ensure_ascii=False,indent=2))
fails=[x for x in results if x['issues']];print(f'{len(results)-len(fails)}/{len(results)} isolated command dialog layouts passed');print(json.dumps(fails,ensure_ascii=False,indent=2));raise SystemExit(bool(fails))
