import { test } from "node:test";
import { checkAsset, edgeAssets, externalLanguages, summarizeStartup } from "../scripts/workbench-edge.mjs";
import assert from "node:assert/strict";
import { scheduleWorkbench, workbenchPreloadHeaders } from "../scripts/pack-workbench-entry.mjs";
import { runInNewContext } from "node:vm";
import { preloadPublicLanguage, warmOnWorkbenchClick, workbenchRouteDependencies } from "../scripts/warm-workbench-navigation.mjs";

test("public pages preload only the selected language and site pair", () => {
  const packs = {de:["/locale-de.js","/dict-site-de.js"],fr:["/locale-fr.js","/dict-site-fr.js"]};
  const run = language => {
    const links = [];
    runInNewContext("("+preloadPublicLanguage.toString()+")(packs)", {
      packs,
      localStorage:{getItem(key) {
        assert.equal(key,"cargo-fit-language");
        if (!language) throw Error("Storage disabled");
        return language;
      }},
      document:{createElement:tag=>({tag}),head:{appendChild:link=>links.push(link)}},
    });
    return links.map(({tag,rel,as,href})=>[tag,rel,as,href]);
  };
  assert.deepEqual(run("de"),packs.de.map(href=>["link","preload","script",href]));
  for (const language of ["en","zh","constructor","__proto__","//external",null]) assert.deepEqual(run(language),[]);
});

const src = "/_next/static/chunks/app/app/page-dabcf123.js";
const origin = "https://site.example";
const target = origin + "/app?mode=1#quick";

function browser(source = src, connection = {}, required = []) {
  const preloads = [], replacements = [], timers = new Set();
  const events = new Map();
  class Link {}
  class Script {}
  const location = { origin, href: origin + "/", replace: href => replacements.push(href) };
  const window = {
    addEventListener(type, fn, options) {
      if (!events.has(type)) events.set(type, []);
      events.get(type).push({ fn, signal: options?.signal });
    },
  };
  const emit = (type, data = {}) => {
    for (const { fn, signal } of [...(events.get(type) || [])]) {
      if (!signal?.aborted) fn(data);
    }
  };
  const script = Object.assign(new Script(), {src: origin + src});
  const document = {
    scripts: [],
    head: {appendChild: node => preloads.push(node)},
    createElement: tag => tag === "link" ? new Link() : new Script(),
  };
  runInNewContext("(" + warmOnWorkbenchClick.toString() + ")", {
    window, document, location, navigator: {connection}, HTMLLinkElement: Link, HTMLScriptElement: Script,
    AbortController, setTimeout(fn, ms) {const task = {fn, ms};timers.add(task);return task;},
    clearTimeout: task => timers.delete(task),
  })(source, required);
  const click = (attributes = {}, options = {}) => {
    const link = Object.assign(new URL(target), {target:"",hasAttribute:() => false}, attributes);
    emit("click", {defaultPrevented:true,isTrusted:true,button:0,target:{closest:() => link}, ...options});
  };
  const tick = (ms = 100) => {
    for (const task of [...timers]) if (task.ms <= ms) { timers.delete(task); task.fn(); }
  };
  return {click, emit, script, location, preloads, replacements, document, tick};
}

test("never fetch before an actual same-tab, same-origin SPA action", () => {
  const b = browser();
  assert.deepEqual(b.preloads, []);
  for (const options of [{isTrusted:false}, {button:1}, {defaultPrevented:false}, {metaKey:true},
    {altKey:true}, {ctrlKey:true}, {shiftKey:true}]) b.click({}, options);
  for (const attributes of [{href:"https://other.example/app"}, {href: origin + "/app-extra"},
    {hasAttribute:()=>true}, {target:"_blank"}]) b.click(attributes);
  assert.deepEqual(b.preloads, []);
  b.location.href = target;
  b.emit("error", {target:b.script});
  assert.deepEqual(b.replacements, []);
  for (const bad of ["//other.example/entry.js", src+"?v=other", "/_next/static/chunks/other.js"]) {
    const invalid = browser(bad);
    invalid.click();
    assert.deepEqual(invalid.preloads, []);
  }
});

test("preload one exact script once and never replay a successful transition", () => {
  const b = browser();
  b.click(); b.click();
  assert.equal(b.preloads.length, 1);
  const [link] = b.preloads;
  assert.deepEqual([link.rel, link.as, link.href], ["preload","script",src]);
  b.location.href = target;
  b.emit("load", {target:b.script});
  b.emit("error", {target:b.script});
  assert.deepEqual(b.replacements, []);
  const waiting = browser();
  waiting.document.scripts.push(waiting.script);
  waiting.click();
  assert.equal(waiting.preloads.length, 0);
  const saving = browser(src,{saveData:true});
  saving.click();
  assert.equal(saving.preloads.length, 0);
});

test("a canceled preload never reloads a working app or masks a later real error", () => {
  for (const failed of [false, true]) {
    const b = browser();
    b.click();
    const [link] = b.preloads;
    link.href = origin + src;
    b.emit("error", {target:link});
    b.location.href = target;
    b.tick();
    assert.deepEqual(b.replacements, []);
    b.emit(failed ? "error" : "load", {target:b.script});
    b.tick();
    assert.deepEqual(b.replacements, failed ? [target] : []);
  }
});

test("retry via the exact committed document once, including its query and fragment", () => {
  const b = browser();
  b.click();
  b.emit("error", {target:b.script});
  b.tick();
  assert.deepEqual(b.replacements, []);
  b.location.href = target;
  b.tick();
  b.emit("error", {target:b.script});
  b.click();
  b.emit("error", {target:b.script});
  assert.deepEqual(b.replacements, [target]);
});

test("a different click, back, refresh, timeout or route change cancels recovery", () => {
  for (const stop of ["click","popstate","pagehide","hashchange","timeout","another URL"]) {
    const b = browser();
    b.click();
    b.emit("error", {target:b.script});
    if (stop === "timeout") b.tick(60000);
    else if (stop === "another URL") { b.location.href = origin + "/pricing"; b.tick(); }
    else b.emit(stop);
    b.location.href = target;
    b.tick();
    b.emit("error", {target:b.script});
    assert.deepEqual(b.replacements, [], stop);
  }
});

test("an unrelated error never replaces the page", () => {
  const b = browser();
  b.click();
  b.location.href = target;
  b.script.src += "?other";
  b.emit("error", {target:b.script});
  assert.deepEqual(b.replacements, []);
});

test("only the exported workbench's own route imports can trigger recovery", () => {
  const dep = "/_next/static/chunks/113-2ef4beef.js";
  const optional = "/_next/static/chunks/551-123abc.js";
  const foreign = "/_next/static/chunks/17-123def.js";
  const tags = [src, dep, optional].map(file => '<script src="' + file + '" async=""></script>').join("");
  const row = (imports, name) => "1b:I" + JSON.stringify([123, imports.map(file => file.replace("/_next/", "")), name]);
  const payload = [row([dep, foreign, src], "PackingApp"), row([dep, src], "AnotherProvider"),
    row([optional], "Editor"), ':HL["' + optional + '","script"]'].join("\n");
  const deps = workbenchRouteDependencies(payload, src, tags);
  assert.deepEqual(deps, [dep]);
  for (const mainFirst of [true, false]) {
    const b = browser(src, {}, deps);
    const script = file => Object.assign(new b.script.constructor(), {src:origin + file});
    b.click();
    b.location.href = target;
    b.emit("error", {target:script(dep), isTrusted:false});
    b.emit("error", {target:script(optional)});
    b.emit("error", {target:script(foreign)});
    b.emit("load", {target:mainFirst ? b.script : script(dep)});
    assert.deepEqual(b.replacements, []);
    b.emit("error", {target:mainFirst ? script(dep) : b.script});
    b.emit("error", {target:b.script});
    assert.deepEqual(b.replacements, [target]);
  }
});

test("Pages advertises only the immutable /app entry and gate styles, preserving the security headers", () => {
  const entry = "/_next/static/chunks/workbench-main-1234567890abcdef01234567.js";
  const vendor = entry.replace("-main-","-vendor-");
  const html = '<link rel="preload" as="script" fetchPriority="high" href="' + vendor + '"/><script src="' + vendor + '"></script>' +
    '<link rel="preload" as="script" fetchPriority="high" href="' + entry +
    '"/><script src="' + entry + '" async=""></script><script src="/locale-fr.js"></script>';
  const headers = "/*\n  X-Frame-Options: DENY\n";
  const result = workbenchPreloadHeaders(html, headers);
  assert.equal(result, headers + "\n/app\n  Link: <" + entry + ">; rel=preload; as=script, <" + vendor + ">; rel=preload; as=script\n");
  const css = "/_next/static/css/123abc.css";
  const tag = '<link rel="preload" as="style" href="' + css + '" data-precedence="next" data-cargo-style=""/>';
  const linked = workbenchPreloadHeaders(tag + tag + html + '<link rel="stylesheet" href="/other.css"/>', headers);
  assert.equal(linked, result.trimEnd() + ", <" + css + ">; rel=preload; as=style\n");
  for (const invalid of ["/other.css","/../a.css",css+"?lang=en","//example.org/x.css"]) {
    assert.throws(() => workbenchPreloadHeaders(tag.replace(css,invalid) + html, headers), /Unexpected/);
  }
  assert.throws(() => workbenchPreloadHeaders(html, result), /Stale/);
  assert.throws(() => workbenchPreloadHeaders(html + html, headers), /ambiguous/);
  assert.throws(() => workbenchPreloadHeaders(html.replace(entry, "/other.js"), headers), /Missing/);
});

test("saved dictionary uses one webpack-compatible same-origin script, with early failure recovery", () => {
  const ja = "/_next/static/chunks/locale-ja.0123.js";
  function startup(language, saveData = false) {
    const scripts = [];
    const window = {addEventListener() {}};
    const document = {
      createElement(tag) {
        assert.equal(tag, "script");
        return {remove() {this.removed = true;}};
      },
      head: {appendChild: node => scripts.push(node)},
    };
    const localStorage = {getItem(key) {assert.equal(key, "cargo-fit-language");return language;}};
    runInNewContext("("+scheduleWorkbench.toString()+")(entry, locales)", {
      entry: src, window, document, localStorage, navigator: {connection: {saveData}}, locales: {ja},
    });
    return {scripts, window};
  }
  for (const value of [null,"zh","en","constructor","__proto__","//example.org"]) {
    assert.equal(startup(value).scripts.length, 0);
  }
  assert.equal(startup("ja", true).scripts.length, 0);
  const ok = startup("ja");
  assert.equal(ok.scripts.length, 1);
  const [script] = ok.scripts;
  assert.deepEqual([script.src, script.async, script.fetchPriority], [ja, true, "high"]);
  script.onload();
  assert.equal(script.removed, true);
  assert.equal(ok.window.__cargoLocaleFailed, undefined);
  const failed = startup("ja");
  failed.scripts[0].onerror();
  assert.equal(failed.scripts[0].removed, true);
  assert.equal(failed.window.__cargoLocaleFailed, "ja");
});

test("a stalled saved language can recover once locally after the runtime starts", async () => {
  const locale = "/_next/static/chunks/locale-de.acd1.js";
  function pending(elapsed = 0, delay = 12000, connection) {
    const document = {
      createElement: () => ({remove() {this.isConnected = false;}}),
      head: {appendChild: node => {node.isConnected = true; scripts.push(node);}},
      getElementById: () => gate,
    };
    const window = new EventTarget(), gate = new EventTarget(), scripts = [];
    gate.hasAttribute = name => name === "data-pending";
    const localStorage={getItem:()=>"de"};
    let now = 200;
    window.performance = {now:()=>now};
    let timer,finish;
    const ready=new Promise(resolve=>{finish=resolve;});
    runInNewContext("("+scheduleWorkbench.toString()+")(entry, locales)", {
      entry:src,window,document,Event,localStorage,navigator:{onLine:true,connection},
      locales:{de:locale},
      setTimeout(fn,ms) {assert.equal(ms,delay); timer=fn;},
      clearTimeout() {timer=undefined;},
    });
    const watch=window.__cargoWatchLocale;
    watch("es",ready);
    assert.equal(timer,undefined);
    now += elapsed;
    watch("de",ready);
    assert.equal(scripts.length,1);
    assert.equal(typeof timer,"function");
    return {scripts,gate,expire:()=>timer?.(),finish:async()=>{finish();await ready;}};
  }
  const fast=pending();
  for (const connection of [{effectiveType:"2g"},{effectiveType:"slow-2g"}]) {
    const slow = pending(0,12000,connection);
    slow.expire();
    assert.equal(slow.scripts.length,1);
    await slow.finish();
  }
  for (const late of [pending(4000,8000),pending(31000,5000)]) {
    late.expire();
    assert.equal(late.scripts.length,2);
    await late.finish();
  }
  await fast.finish();
  fast.expire();
  assert.equal(fast.scripts.length,1);
  const manual=pending();
  const retry=()=>manual.gate.dispatchEvent(new Event("cargofit-retry",{cancelable:true}));
  assert.equal(retry(),false);
  assert.equal(retry(),false);
  manual.expire();
  assert.equal(manual.scripts.length,2);
  assert.equal(manual.scripts[1].src,locale+"?dictionary-retry=1");
  await manual.finish();
  assert.equal(retry(),true);
  const hung=pending();
  hung.expire();
  assert.equal(hung.scripts.length,2);
  hung.scripts[1].onerror();
  hung.expire();
  assert.equal(hung.scripts.length,2);
  assert.equal(hung.gate.dispatchEvent(new Event("cargofit-retry",{cancelable:true})),false);
  assert.equal(hung.scripts[2].src,locale+"?dictionary-retry=2");
  await hung.finish();
});

test("edge checks reject incomplete releases, wrong locale IDs and stale hints", () => {
  const main="/_next/static/chunks/workbench-main-1234567890abcdef12345678.js";
  const css="/_next/static/css/1234.css";
  const langs=Object.fromEntries(externalLanguages.map(l=>[l,"/_next/static/chunks/locale-"+l+".a345.js"]));
  const vendor=main.replace("-main-","-vendor-");
  const html='<script src="'+vendor+'"></script><script src="'+main+'"></script><link rel="preload" as="style" href="'+css+
    '" data-precedence="next" data-cargo-style=""/>'+JSON.stringify(langs);
  const link="<"+vendor+">; rel=preload; as=script, <"+main+">; rel=preload; as=script, <"+css+">; rel=preload; as=style";
  const assets=edgeAssets(html,link);
  assert.equal(assets.length,15);
  assert.throws(()=>edgeAssets(html.replace(langs.de,langs.es),link),/Wrong language/);
  assert.throws(()=>edgeAssets(html.replace(langs.de,"https://example.org/x.js"),link),/missing/);
  assert.throws(()=>edgeAssets(html,link.replace(css,"/other.css")),/Stale CSS/);
  assert.throws(()=>edgeAssets(html,link.replace(main,"/other.js")),/Stale JS/);
  const headers=new Headers({"cache-control":"public, immutable","content-type":"text/javascript; charset=utf-8"});
  const bytes=Buffer.alloc(1024,32);
  assert.equal(checkAsset(assets[3],headers,bytes).length,64);
  assert.throws(()=>checkAsset(assets[0],headers,bytes),/Wrong workbench/);
  assert.throws(()=>checkAsset(assets[1],headers,bytes),/Invalid content/);
  assert.throws(()=>checkAsset(assets[3],headers,Buffer.from("<html>"+"x".repeat(700))),/HTML body/);
  headers.delete("cache-control");
  assert.throws(()=>checkAsset(assets[3],headers,bytes),/immutable/);
});

test("Pages splits live workflow views with the same values, closures and module bindings", async () => {
  const {splitWorkbenchSteps} = await import("../scripts/compile-workbench-steps.mjs");
  const {default:ts} = await import("typescript");
  const {readFile} = await import("node:fs/promises");
  const real = await readFile(new URL("../components/packing-app.tsx",import.meta.url),"utf8");
  const {pages,entry} = splitWorkbenchSteps(real);
  assert.deepEqual([...pages.keys()], [3,5,6,7,"tools"]);
  for (const [step,action] of [[3,"const importCsv"],[3,"const loadSuppliedRealRecord"],
    [5,"const applyReversePlan"],[7,"const downloadPackingListExcel"],[7,"computeCenterOfGravity(result)"]]) {
    assert.ok(pages.get(step).includes(action)&&!entry.includes(action),action);
  }
  assert.ok(pages.get(7).includes("const compareLayouts=")&&!entry.includes("const compareLayouts="));
  assert.ok(pages.get(7).includes("reviewResultLayoutStrategy(")&&!entry.includes("reviewResultLayoutStrategy("));
  assert.ok(pages.get("tools").includes("rememberFieldRecords(")&&!entry.includes("rememberFieldRecords("));
  assert.ok(pages.get("tools").includes("guardFieldRevision(")&&!entry.includes("guardFieldRevision("));
  assert.ok(entry.includes("const fieldRecordsRef=useRef("));
  assert.throws(()=>splitWorkbenchSteps(real.replace("const compareLayouts=",
    "function leak(){return compareLayouts;}const compareLayouts=")),/action shared outside step 7/);
  for (const [step,page] of pages) {
    assert.ok(entry.includes('.tsx?step='+step+'"'));
    const scope=({3:"cargo",5:"planning",6:"planning",7:"review",tools:"tools"})[step];
    assert.ok(entry.includes('.tsx?step='+step+'").then(module=>module.default),{localeStep:"'+scope+'"}'));
    assert.ok(!page.includes("function PackingApp"));
    const capture = page.match(/const \[([^\]]*)\]=bindings;/)?.[1];
    const name=step==="tools"?"WorkbenchPageTools":"WorkbenchPage"+step;
    assert.ok(capture && entry.includes("<"+name+" bindings={["+capture+"]} />"));
    if(step==="tools"){
      assert.ok(entry.includes('className="workspace-toolbox"')&&!entry.includes("<WorkflowTools "));
      assert.ok(page.includes("<WorkflowTools ")&&page.includes("canIssueMeasuredRepack(next,activeProducts)"));
      assert.ok(page.includes("measuredRepackDraft(")&&!entry.includes("measuredRepackDraft("));
      continue;
    }
    const section = page.slice(page.indexOf("<section"),page.lastIndexOf("</section>")+10);
    assert.ok(section.length>500 && real.includes(section) && !entry.includes(section));
  }
  const source = 'import {label as translate} from "./words";' +
    'function PackingApp({workflowStep, value, report}) {' +
    'const [item]=[value];const act=other=>report({item,other});return <main>' +
    [3,5,6,7].map(n=>'{workflowStep==='+n+' && <section className="wizard-page">' +
      '<button onClick={()=>act({item})}>{[1].map(item=>translate(item))}</button></section>}').join("") +
    '</main>}';
  const output = splitWorkbenchSteps(source);
  const compile = code => ts.transpileModule(code, {compilerOptions:{
    jsx:ts.JsxEmit.React, module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,
  }}).outputText;
  const runtime = {
    require: () => ({label:n=>"label-"+n}), React:{createElement:(tag,props,...children)=>({tag,props,children})},
    deferredPanel: () => ({}),
  };
  const controller = runInNewContext(compile(output.entry)+"\nPackingApp", {...runtime,exports:{}});
  for (const [step,page] of output.pages) {
    const mount = runInNewContext(compile(page)+"\nexports.default", {...runtime,exports:{}});
    let total = 0;
    for (const value of [3,7]) {
      const model = controller({workflowStep:step,value,report:({item,other})=>{total+=item+other.item;}});
      const [button] = mount(model.children.find(Boolean).props).children;
      assert.equal(button.children[0][0],"label-1");
      button.props.onClick();
    }
    assert.equal(total,20);
  }
  assert.throws(()=>splitWorkbenchSteps(source.replace("const [item]","let [item]")),/Mutable capture/);
  assert.throws(()=>splitWorkbenchSteps(source.replace("act({item})","useMagic()")),/component state/);
  assert.throws(()=>splitWorkbenchSteps(source.replace("wizard-page","other")),/Review lazy/);
});

test("an explicit stalled-entry retry requests only missing scripts once and keeps the page", () => {
  const vendor="/vendor.js";
  class Script extends EventTarget {}
  for (const [done,missing] of [[src,vendor],[vendor,src]]) {
    const window=new EventTarget(), scripts=[];
    // Use a capture-aware registry to mimic non-bubbling script load events.
    const events={};
    window.addEventListener=(name,fn)=>events[name]=fn;
    window.removeEventListener=(name)=>delete events[name];
    const gate={retryStartupAsset:request=>request(()=>{},()=>{})};
    const document={createElement:()=>new Script(),getElementById:()=>gate,
      head:{appendChild:script=>scripts.push(script)}};
    runInNewContext("("+scheduleWorkbench.toString()+")(entry, {}, vendor)", {
      window,document,HTMLScriptElement:Script,entry:src,vendor,location:{origin},
      setTimeout:()=>undefined,
    });
    const load=path=>events.load?.({type:"load",target:Object.assign(new Script(),{src:origin+path})});
    load("/unrelated.js");
    load(done);
    assert.deepEqual(scripts,[]);
    const request=new Event("cargofit-retry",{cancelable:true});
    window.__cargoRecoverScripts(request);
    assert.ok(request.defaultPrevented);
    load(missing);
    assert.deepEqual(scripts.map(s=>s.src),[missing+"?retry=1"]);
    assert.equal(window.__cargoRecoverScripts,undefined);
  }
});

test("edge summary separates incomplete responses and errors from time to interaction",()=>{
  const trace=[
    {path:"/app",start:0,first:101,end:145},
    {path:"/main",start:104,first:290,end:452},
    {path:"/hung",start:107,first:154},
    {path:"/bad",start:108,status:503,end:480},
    {path:"/aborted",start:148,failed:"abort"},
    {path:"/optional",start:150,first:300,end:720},
  ];
  assert.deepEqual(summarizeStartup(trace,530),{
    pending:["/hung"],failed:["/bad","/aborted"],last:"/main",waitMs:186,bodyMs:162,renderMs:78
  });
  assert.equal(summarizeStartup(trace).renderMs,null);
  assert.equal(summarizeStartup([]).last,null);
});

test("deadline recovers only stalled assets, once, and respects slow links", () => {
  class Script {}
  const vendor="/vendor.js";
  for (const state of [{onLine:false},{onLine:true,connection:{saveData:true}},
    {onLine:true,connection:{effectiveType:"slow-2g"}},{onLine:true}]) {
    const window={},events={},scripts=[];
    let deadline;
    window.addEventListener=(name,fn)=>events[name]=fn;
    window.removeEventListener=(name)=>delete events[name];
    const gate={retryStartupAsset:request=>request(()=>{},()=>{})};
    const document={createElement:()=>new Script(),getElementById:()=>gate,
      head:{appendChild:script=>scripts.push(script.src)}};
    runInNewContext("("+scheduleWorkbench.toString()+")(entry, {}, vendor)", {
      window,document,HTMLScriptElement:Script,entry:src,vendor,location:{origin},navigator:state,
      setTimeout(fn,ms){assert.equal(ms,12000);deadline=fn;},
    });
    events.load({type:"load",target:Object.assign(new Script(),{src:origin+src})});
    assert.deepEqual(scripts,[]);
    deadline();
    deadline();
    if (!state.onLine || state.connection) {
      assert.deepEqual(scripts,[]);
      window.__cargoRecoverScripts({preventDefault(){}});
    }
    assert.deepEqual(scripts,[vendor+"?retry=1"]);
  }
});

test("deadline distinguishes ongoing low-bandwidth transfers from a stalled script", () => {
  const main="/_next/static/chunks/workbench-main-111.js";
  const vendor="/_next/static/chunks/workbench-vendor-222.js";
  const css={name:origin+"/_next/static/css/abc.css",transferSize:82482,encodedBodySize:82182,
    decodedBodySize:455552,responseStart:2516,responseEnd:10179};
  function run(connection,resources,expected) {
    const scripts=[],events={};
    let deadline;
    const document={createElement:()=>({}),getElementById:()=>null,
      head:{appendChild:s=>scripts.push(s.src)},
      addEventListener:(name,fn)=>events[name]=fn,removeEventListener:name=>delete events[name]};
    const window={document,performance:{getEntriesByType(type){assert.equal(type,"resource");return resources;}}};
    const navigator={onLine:true,connection:{effectiveType:"4g",downlink:10}};
    runInNewContext("("+scheduleWorkbench.toString()+")(entry, {}, vendor)", {
      window,document,entry:main,vendor,location:{origin},navigator,
      setTimeout(fn,ms){assert.equal(ms,12000);deadline=fn;},
    });
    // Estimate and registration can change after navigation.
    navigator.connection=connection;
    window.__cargoRegistered_vendor=true;
    deadline();
    assert.deepEqual(scripts,expected?[main+"?retry=1"]:[]);
    if(!expected) {
      const manual = new Event("cargofit-retry",{cancelable:true});
      window.__cargoRecoverScripts(manual);
      assert.equal(manual.defaultPrevented,true);
      assert.deepEqual(scripts,[main+"?retry=1"]);
    }
  }
  const fast={effectiveType:"4g",downlink:10};
  run({effectiveType:"3g",downlink:0.3},[],false);
  run({effectiveType:"4g",downlink:0.75},[],false);
  run(fast,[css],false);
  run(undefined,[css],false);
  run(fast,[css,{...css,name:origin+vendor,transferSize:0,responseEnd:2600}],false);
  run(fast,[{...css,name:origin+"/_next/static/chunks/locale-de.345.js"}],false);
  run(fast,[{...css,responseStart:10000}],true);
  run(fast,[{...css,transferSize:0}],true);
  run(fast,[{...css,name:"https://other.example/_next/static/css/a.css"}],true);
  run(fast,[css,{...css,name:origin+vendor,responseEnd:2920}],true);
  run({effectiveType:"3g",downlink:1.45},[{...css,responseStart:1681,responseEnd:3402}],true);
  run(undefined,[],true);
});

test("unknown or stale 4g bandwidth defers two outstanding scripts once and rechecks each registration", () => {
  const main="/_next/static/chunks/workbench-main-111.js";
  const vendor="/_next/static/chunks/workbench-vendor-222.js";
  for(const connection of [undefined,{effectiveType:"4g",downlink:10}])
  for (const late of [null,"main","vendor","both"]) {
    const queue=[],scripts=[];
    const document={createElement:()=>({}),getElementById:()=>null,
      head:{appendChild:s=>scripts.push(s.src)},addEventListener(){},removeEventListener(){}};
    const window={document};
    runInNewContext("("+scheduleWorkbench.toString()+")(entry, {}, vendor)", {
      window,document,entry:main,vendor,location:{origin},navigator:{onLine:true,connection},
      setTimeout(fn,ms){queue.push({fn,ms});},
    });
    assert.equal(queue[0].ms,12000);
    queue.shift().fn();
    assert.deepEqual(scripts,[]);
    assert.equal(queue[0].ms,8000);
    if(late==="main"||late==="both")window.__cargoRegistered_main=true;
    if(late==="vendor"||late==="both")window.__cargoRegistered_vendor=true;
    queue.shift().fn();
    assert.equal(queue.length,0);
    const expected=[];
    if(!window.__cargoRegistered_main)expected.push(main+"?retry=1");
    if(!window.__cargoRegistered_vendor)expected.push(vendor+"?retry=1");
    assert.deepEqual(scripts,expected);
  }
});

test("a slow shared preload defers competing requests without treating a cache hit or slow TTFB as a slow body", () => {
  const main="/_next/static/chunks/workbench-main-111.js";
  const vendor="/_next/static/chunks/workbench-vendor-222.js";
  const preload={name:origin+vendor,requestStart:963,responseStart:2743,responseEnd:10918,transferSize:0,encodedBodySize:126251};
  const css={name:origin+"/_next/static/css/abc.css",transferSize:80200,responseStart:400,responseEnd:480};
  for(const [row,wait] of [
    [preload,true],[{...preload,transferSize:126551},true],
    [{...preload,responseStart:10800},false],[{...preload,requestStart:0},false],
    [{...preload,name:origin+"/elsewhere.js"},false],
  ]) {
    const queue=[],scripts=[];
    const document={createElement:()=>({}),getElementById:()=>null,
      head:{appendChild:s=>scripts.push(s.src)},addEventListener(){},removeEventListener(){}};
    const window={document,__cargoRegistered_vendor:true,performance:{getEntriesByType:()=>[css,row]}};
    runInNewContext("("+scheduleWorkbench.toString()+")(entry, {}, vendor)", {
      window,document,entry:main,vendor,location:{origin},navigator:{onLine:true,connection:{downlink:10}},
      setTimeout(fn,ms){queue.push({fn,ms});},
    });
    assert.equal(queue[0].ms,12000);
    queue.shift().fn();
    if(wait) {
      assert.deepEqual(scripts,[]);
      assert.equal(queue[0].ms,8000);
      queue.shift().fn();
    }
    assert.equal(queue.length,0);
    assert.deepEqual(scripts,[main+"?retry=1"]);
  }
});
