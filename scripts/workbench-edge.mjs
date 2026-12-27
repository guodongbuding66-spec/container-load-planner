// Read only public, versioned workbench assets. No Cloudflare credentials,
// browser profiles, order data, cache purges or third-party test services.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";

export const workbenchHost = "https://container-load-planner.pages.dev";
export const externalLanguages = ["ar","de","es","fr","it","ja","ko","nl","pl","pt","ru","zh-TW"];

export function edgeAssets(html, link, split = true) {
  const main = [...html.matchAll(/<script src="(\/_next\/static\/chunks\/workbench-main-([a-f0-9]{24})\.js)"/g)];
  assert.equal(main.length, 1, "Expected one workbench entry");
  const styles = [...html.matchAll(/<link rel="preload" as="style" href="(\/_next\/static\/css\/[a-f0-9]+\.css)" data-precedence="next" data-cargo-style=""\/>/g)];
  assert.equal(styles.length, 1, "Expected one workbench stylesheet");
  const locales = [...html.matchAll(/"([a-zA-Z-]+)":"(\/_next\/static\/chunks\/locale-([a-zA-Z-]+)\.[a-f0-9]+\.js)"/g)];
  assert.deepEqual(locales.map(x=>x[1]).sort(), externalLanguages, "Language assets missing or duplicated");
  const result = [{kind:"main", path:main[0][1], digest:main[0][2]}, {kind:"style", path:styles[0][1]}];
  assert.ok(link.includes("<"+result[0].path+">; rel=preload; as=script"), "Stale JS hint");
  if (split) {
    assert.ok(link.includes("<"+result[1].path+">; rel=preload; as=style"), "Stale CSS hint");
    const vendor = [...html.matchAll(/<script src="(\/_next\/static\/chunks\/workbench-vendor-([a-f0-9]{24})\.js)"/g)];
    assert.equal(vendor.length,1,"Expected one framework script");
    assert.ok(link.includes("<"+vendor[0][1]+">; rel=preload; as=script"), "Stale framework hint");
    result.push({kind:"vendor",path:vendor[0][1],digest:vendor[0][2]});
  }
  for (const [,kind,path,code] of locales) {
    assert.equal(kind,code,"Wrong language asset");
    result.push({kind,path});
  }
  return result;
}

export function checkAsset(asset, headers, bytes) {
  const type = headers.get("content-type")?.split(";")[0].trim();
  assert.ok(asset.kind === "style" ? type === "text/css" : /^(text|application)\/javascript$/.test(type), "Invalid content type for "+asset.kind);
  assert.match(headers.get("cache-control") || "", /\bimmutable\b/i);
  assert.ok(bytes.byteLength > 500 && !/^\s*</.test(bytes.subarray(0,64).toString()), "Empty or HTML body for "+asset.kind);
  const hash = createHash("sha256").update(bytes).digest("hex");
  if (asset.digest) assert.equal(hash.slice(0,24),asset.digest,"Wrong workbench bytes");
  return hash;
}
