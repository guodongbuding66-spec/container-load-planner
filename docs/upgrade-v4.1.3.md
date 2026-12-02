# CargoFit v4.1.3 — advanced workflows, geometry and shared inventory

Base: uploaded v4.1.2 source ZIP. No GitHub merge or production deploy.

## Implemented fixes
- Cylinders: compare the rectangular lattice and two stagger orientations; never return fewer than rectangular grid for accepted bounded cases; correct actual coordinates for both side clearances; check all generated coordinates, same-axial-slice collisions, payload and allocation cap. Empty layouts do not pass the geometric check. This is a geometric lattice estimate, not an approved stacking or anti-roll design.
- Cone: reject invalid height/step/quantity/mass, preserve fractional nesting pitch, eliminate per-row iteration, compare both lattice orientations, avoid falsely capping unnested count by nested count for zero-weight estimates.
- L/U/T: reject invalid dimensions, mass or geometry; existing pair-level proof is not a whole-container structural verification.
- Panels: reject invalid overlap/mass and stop increasing the pitch of thin panels when no overlap is entered. Overlap is an input-based estimate, not a CAD proof.
- Flexible compression: reject invalid inputs and preserve fractional measured dimensions instead of forcing a 10 mm minimum; handle invalid draft dimensions in the UI.
- OBB: reject duplicate IDs and nonfinite/nonpositive geometry; replace quadratic broadphase for separated X intervals with sorted sweep. It is an XY yaw+Z interval check, not arbitrary 3D mesh intersection.
- UI: actual first cylinder axial slice instead of a fixed decorative array. Clearly label first-60 envelope sample and distinguish empty checks and unverified physical restraint/strength. No new design system or navigation changes.
- Fleet: reproduce global total=1 pallet, primary stock=3, demand=24, pallet holds=8. Previously the allocator threw `Shared prepared-unit limit exceeded`; now loads 8, retains 16 unmet, permits reserved loose cargo after stock exhaustion. Clamp each trial specification by actual remaining total and include packaging/loose inventory in beam cache and dedup state. Retain lower-cost equivalent state. No claim of global optimality for bounded beam search.

## Actual test evidence (Node 22.16.0, Linux x64)
- 24/24 advanced Node tests passed; 47/47 previous Node regression tests passed again.
- 240/240 deterministic unique advanced cases, 40 each: palletized, crate, pallet-only, fleet, irregular-engine, cylinder-lattice. First five call the actual main loading/fleet workflows; cylinder-lattice is a geometry helper. Main-plan checks use engine validation, source audit, snapshot restore and pairwise body collision function; fleet checks validate shared stock, loose quotas and quantity conservation; cylinder geometry uses a separate all-pairs geometric test. These are synthetic small workloads, not independent physical lab evidence. Shape types: cylinder, frustum, L/U/T, trapezoid, wedge, step, tube, polygon. Crates here use floor-level frame packaging; no certification of structural strength or dynamically stacked crates. `advanced-stress-240.json` contains every input, SHA-256 fingerprint, outcome and timing. Timings include checks and restoration, not solver-only speed.
- Modified TS/TSX files passed syntax transpilation (not full type checking).
- `npm ci --offline --ignore-scripts` failed ENOTCACHED (zustand tarball missing). Optional offline label guard throws if missing encoders are called; it does not replace solvers. No QR/barcode, full Vitest, production build, real browser, physical GPU, real factory or commercial comparison acceptance claimed. Previous 10,000 case evidence is historical v4.1.2, not a fresh v4.1.3 run.

## Repeat
With installed dependencies:
```
npm run test:advanced-workflows
npm run test:advanced-stress -- --count=40 --out=advanced-stress-report.json
npm run test:benchmark-integrity
npm run verify
npm run test:e2e
```
Offline algorithm-only option: `CARGOFIT_OFFLINE_LABEL_GUARD=1 npm run test:advanced-workflows` and `npm run test:advanced-stress -- --offline-label-guard --count=40`. Do not use the guard in production.

Next: larger mixed-SKU and full-size vehicles, rated stacked crates, real mesh/anti-roll restraints, real-browser 3D/UI acceptance, production billing and factory holdout data. Keep existing API schema unchanged.
