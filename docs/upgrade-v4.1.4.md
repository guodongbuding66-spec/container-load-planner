# CargoFit v4.1.4 — full-size container validation and scalable oracle

Baseline: uploaded `container-load-planner-v4.1.3-source.zip`. Source candidate only; no GitHub merge or production deploy. API schema remains `cargo-fit-api-v4.1`.

## Changes
- Independent oracle uses the **request** container/payload, not the returned plan's container. The usable coordinate origin excludes both wall clearances, roof clearance and closed rear-door allowance, matching the existing engine's coordinate convention. Payload checks use the maximum of trusted source SKU weights, placement weight sum and cached gross weight. Reject unknown SKU/summary records, duplicate IDs and support-only cargo records. This remains a basic AABB/quantity/support check, not comprehensive engineering certification. It checks neither every possible transport restriction nor arbitrary nonconvex mesh intersection. Existing explicit 25% basic support threshold is retained; actual engineering requirements are separately checked by the engine and external scorecard.
- Tighten basic floor/contact tolerance to 0.5 mm, from 2 mm floor and 5 mm face tolerance. Cases with 2 mm airborne floor placement or 5 mm interlayer gap now fail. The tolerance is numerical, not a physically approved free gap.
- Exact X sweep for all AABB pair intersections, avoiding disjoint X intervals. Height-bin plus sorted X interval index for support candidates, shared with external benchmark scorecard. Comparisons against exhaustive checks cover 80 random AABB geometry sets and 200 indexed support queries. Worst-case overlapping intervals can still be quadratic; no universal speed guarantee.
- External scorecard uses effective door dimensions including user clearance and respects open loading access. No new structural safety/maximum bearing claims.
- Unify `RELEASE_VERSION`, `ENGINE_VERSION`, `BUILD_METADATA`, package and lockfile. Previously the displayed build and field holdout report were stuck at v4.1.1 despite actual v4.1.3 engine. Existing ledger counts remain historical, explicitly labeled in the metadata; not a new release certification. Legacy Vitest version assertions now compare to package metadata rather than hard-coded obsolete releases; they are not claimed executed in this offline environment.
- Add reproducible full-size container stress script (20GP/40GP/40HQ/45HQ reference presets), scale-only oracle script, and regression tests. No changes to user data schemas, UI layouts or core packing candidate selection other than central version constant.

## Evidence and limits
- `docs/qa/evidence/v4.1.4/` preserves original 20-case pre-change baseline, final 24-case full-size matrix with complete input, hash, solve timing, loaded count, engine/oracle/audit status and independently derived fixed-cube grid upper bound, 1,000-case repeat of previous small-carton corpus, regression logs, scale timing, syntax logs. 12 full-size cases have proven fixed-cube count bounds (volume-grid, dense-grid and payload-grid). Other 12 are feasibility cases, not optimality proofs. All orders are synthetic and reference vehicle dimensions need physical verification. Standard-container mixed orders use 6 SKUs; kit orders have 1:2:1 parts. Peak loaded count 4,860 boxes on 45HQ.
- 20,000 manually constructed 100 mm box coordinates in a 40HQ reference interior: whole oracle 54.26 ms, compared with 1,212.74 ms for intermediate height-only index; X-sweep collision count 13.47 ms vs exhaustive AABB loop 696.33 ms, same zero collisions. These are single observations on AMD EPYC 9V74 / Node 22.16.0; no solver/renderer speed claim. The exhaustive loop measures collision only, not full oracle. 20,000 coordinates were generated directly by a grid fixture, not solved by the packing engine.
- `npm run test:benchmark-integrity`, `test:advanced-workflows` (offline label guard), `test:full-container-oracle`: 47 + 25 + 14 = 86 tests. Added 15 including actual solver/report version agreement. The standalone support index passed strict TypeScript compilation; changed TS files passed syntax transpilation. This is not full project typecheck.
- Offline label guard throws when absent QR/barcode libraries are called; no mock solvers. Full dependencies, Next.js production build, all Vitest tests, E2E/browser UI, physical GPU, true factory samples, licensed competitor comparisons, industrial certification and cloud payment remain pending. Historical 10,000 and 240 advanced cases from preceding releases are not all rerun here.

## Repeat
```sh
npm ci
npm run test:full-container-oracle
npm run test:benchmark-integrity
npm run test:advanced-workflows
npm run test:full-container-stress -- --out=full-container-stress.json
npm run test:oracle-scale -- --out=oracle-scale.json
npm run test:solver-stress -- --count=1000 --out=solver-regression.json
npm run verify
npm run test:e2e
```
For isolated offline solver-only runs, `--offline-label-guard` is supported by the two stress scripts; `CARGOFIT_OFFLINE_LABEL_GUARD=1` enables the guard for advanced Node regressions. Do not use in production. Next priority: full dependency build, genuine browser 3D and UI regression, large mixed/pallet/shape and fleet cases, packaging strength and factory data, commercial cloud deployment.
