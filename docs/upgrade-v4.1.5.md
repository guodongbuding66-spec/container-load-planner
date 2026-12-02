# CargoFit v4.1.5 — 3D workbench reliability candidate

Base: uploaded `container-load-planner-v4.1.4-source.zip`. No production deployment. The solver geometry, safety constraints, and saved result schemas are unchanged. Package, lockfile and runtime version metadata use 4.1.5; API stays v4.1.

## Changes

- `progress.ts`: bounded numeric cursors, binary lookup of complete pallet-step boundaries, single `playbackSlider` contract used by both normal and fullscreen viewer. Loose cargo remains one carton per step. Assumes existing solver's contiguous prebuilt-pallet ordering; arbitrary interleaved imported pallets are not newly supported.
- `inspection.ts`, `container-scene.tsx`, `scene-details.tsx`: CPU raycast intersections on the hidden side of the active section plane are removed before R3F dispatch, including pallet/packaging picking. Preserve source coordinates; no geometry edits. On-screen/GPU picking still needs a real browser regression.
- `use-scene-inspection.ts`: invalidate temporary measurement picks when section settings change, not saved measurements. `SceneCapture` unregisters its callback on unmount/camera change so an obsolete canvas cannot be exported.
- `scene-view-scope.ts`: index all pallet memberships once per placement array, retain multi-pallet references without duplicates. Use the index in 3D and fallback measured-envelope calculations, still passing original full cargo to measured-envelope verification. `visiblePlanPallets` avoids per-pallet full scans when edited empty decks are revealed at completion.
- `section-geometry.tsx`: skip material traversal and forced material invalidation when no section is active.
- `scene-layout.ts`, `scene-workbench.tsx`, CSS: choose compact dock mode using actual host width and open dock widths, reserving a 420px central view in desktop mode (minimum compact breakpoint 860px); toolbar wraps; fullscreen range/output may wrap rather than force horizontal overflow. No claim of visually verified layout.
- Fix pre-existing static source assertion that assumed set display was always the first branch: pallet mode is deliberately primary for palletized plans, then sets, then cartons. The original v4.1.4 test failed 20/21 in a fresh run; updated assertion retains the complete-set display requirement. Added shared-slider wiring assertion.

## Actual validation

| Check | Outcome |
|---|---|
| New Node test suite `test:scene-workbench` | 13/13 |
| Existing benchmark integrity/field holdout/stress corpus | 47/47 |
| Existing advanced workflows | 25/25 |
| Existing full-container/oracle/version checks | 14/14 |
| Static source checks (not rendered browser HTML) | 22/22 |
| TS/TSX syntax | see `docs/qa/v4.1.5/syntax-check.txt` |
| Full tsc, Vitest, Next build, actual browser UI / FPS | NOT RUN: dependencies missing |

Test commands (Node 22.16.0, Linux x64): `CARGOFIT_OFFLINE_LABEL_GUARD=1 npm run test:scene-workbench`, `test:benchmark-integrity`, `test:advanced-workflows`, `test:full-container-oracle`, and `node --test tests/rendered-html.test.mjs`. The offline label guard throws if unavailable encoders are called; no solver substitution. The original build command requires real dependencies. No global re-run of the 10,000-case or advanced 240-case solver suites in this version.

## Lookup-only performance

`CARGOFIT_OFFLINE_LABEL_GUARD=1 node --experimental-transform-types --import ./scripts/register-benchmark-test-loader.mjs scripts/run-scene-index-scale.mjs` runs three scales on synthetic preconstructed membership records, checks arrays against exhaustive filtering, and records seven timings each. 20,000 cartons/2,000 pallets: 241.919 ms old median vs 1.277 ms indexed median, ~189.5x on this workload. Includes index construction, not geometry generation or WebGL performance. No inference about FPS or actual 20,000-box render.

## Remaining blockers

`npm ci --offline` fails ENOTCACHED for zustand 5.0.15. Chromium minimal file probe timed out (exit 124); actual app could not be served or rendered. Full build, type-check, real UI, bilingual/small-screen visual QA, WebGL screenshots and GPU rendering tests remain pending. No GitHub or website updates. Use full dependencies in a normal Node 22+ environment; run `npm ci`, `npm run verify`, `npm run build:pages`, `npm run test:e2e`. Before release, test full-screen scrub on real pallets, front/rear cuts and pick-through, label overlays, selection measurement lifecycle, 3D export after remount, large models and sidebar width extremes. Field/competitor/production cloud validations remain separate.
