import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

// A bundled handler alone does not make an endpoint reachable on Pages.
const routes = JSON.parse(await readFile(new URL("../public/_routes.json", import.meta.url), "utf8"));
assert.ok(routes.include.includes("/api/cargo/*"));
assert.ok(routes.include.includes("/api/v1/plan"));
assert.ok(routes.include.includes("/api/v1/jobs"));
assert.deepEqual(routes.exclude, []);

// Exercise the Node bundle with no deployed database or email configuration.
delete process.env.CARGOFIT_CLOUD_MODE;
const { default: handler } = await import("../api/cargo.mjs");
const origin = "https://container-load-planner-gray.vercel.app";
for (const path of ["/api/cargo/status", "/api/cargo?route=status"]) {
  const response = await handler.fetch(new Request(origin + path));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { version: 1, enabled: false });
}
const { default: enterprise } = await import("../api/v1/plan.mjs");
const off = await enterprise.fetch(new Request(origin + "/api/v1/plan", {method:"POST"}));
assert.equal(off.status, 503);
assert.deepEqual(await off.json(), {error:"unavailable"});
const { default: jobs } = await import("../api/v1/jobs.mjs");
for (const method of ["POST","GET","DELETE"]) {
  const disabled = await jobs.fetch(new Request(origin + "/api/v1/jobs",{method}));
  assert.equal(disabled.status,503);
  assert.deepEqual(await disabled.json(),{error:"unavailable"});
}
await import("./build-enterprise-worker.mjs");
console.log("CargoFit bundled API passed direct, rewritten and disabled enterprise route checks.");
