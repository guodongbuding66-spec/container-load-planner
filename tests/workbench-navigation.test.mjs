import { test } from "node:test";
import { checkAsset, edgeAssets, externalLanguages } from "../scripts/workbench-edge.mjs";
import assert from "node:assert/strict";
import { scheduleWorkbench, workbenchPreloadHeaders } from "../scripts/pack-workbench-entry.mjs";
import { runInNewContext } from "node:vm";
import { warmOnWorkbenchClick, workbenchRouteDependencies } from "../scripts/warm-workbench-navigation.mjs";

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
  function pending(elapsed = 0, delay = 25000) {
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
      entry:src,window,document,Event,localStorage,navigator:{onLine:true},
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
  for (const late of [pending(11000,14000),pending(31000,5000)]) {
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
