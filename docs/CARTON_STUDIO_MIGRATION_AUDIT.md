# Carton Artwork Studio v2.0.0 & Shipping Mark Migration Audit (CF-182 / CF-184 / CF-214)

## 1. Source Provenance & Core Engine Modules
- **Source core**: `lib/carton-studio/vendor/` (8 CommonJS core modules migrated from `carton-artwork-studio` commit `07cf05eae379c179c1f8c8ae3911626b8ca71c47`):
  - `domain.cjs` — Box dimensions, side-seal parametric geometry, preflight rules
  - `box-design.cjs` — Material library (4 corrugated grades), dieline metrics, SVG structure generator
  - `codes.cjs` — Vector Code 128-B, ITF-14, and QR matrix encoders
  - `pdf.cjs` — 1:1 millimeter PDF proof/production writer for `US_SIDE_SEAL`
  - `xlsx-lite.cjs` — Lightweight spreadsheet parser/exporter
  - `batch.cjs` — Batch variable substitution & row validator
  - `zip.cjs` — Packaging archive builder
  - `qrcode-generator.cjs` — Pure JS QR matrix generator
- **Unified CargoFit Facade**: `lib/carton-studio/index.ts` unifies the migrated `US_SIDE_SEAL` engine with CargoFit's native topological FEFCO engine (`lib/packing/fefco-dieline.ts` for `0201`, `0203`, `0427`).

## 2. Feature Parity & Honest Boundary Matrix

| Capability | Original Scope | CargoFit V9 Status | Verification & Notes |
| --- | --- | --- | --- |
| Box Style Library | US Side-Seal + FEFCO | **Implemented** (`0201`, `0203`, `0427`, `US_SIDE_SEAL`) | 324-case dieline parameter matrix verified (204 accepted w/ 0 odd vertices, 120 explicitly rejected). |
| 2D Parametric Dieline (SVG / DXF) | Real mm cut/crease/bleed | **Implemented** | Exact same `DielineGeometry` drives SVG, DXF, and PDF for `0201`/`0203`/`0427`. |
| 1:1 mm Vector PDF Export | Proof / Production PDF | **Fixed in V9 (CF-206)** | `0201`/`0203`/`0427` now export real FEFCO cut/crease PDFs via `exportFefcoDielinePdf`; `US_SIDE_SEAL` uses `CartonPdf`. |
| 3D Folding Preview | Box-specific hinged panels | **Fixed in V9 (CF-207)** | Distinct hinged topologies for `0201` (RSC), `0203` (FOL full overlap), `0427` (mailer + dust wings + tuck), `US_SIDE_SEAL`; true proportional scale even at 20mm. |
| 6-Face Shipping Mark Editor | 2D canvas + 3D synced cube | **Implemented** | `components/shipping-mark-editor.tsx` syncs all 6 faces (`front/back/left/right/top/bottom`), layers, templates, barcode/QR, and batch CSV validation across all faces (`BATCH-ALL-FACES` pass). |
| Batch CSV/ZIP Generation | Variable validation + ZIP | **Implemented** | `fflate` installed in real dependencies; UTF-8 & missing-variable blocking verified across all 6 faces. |
| Transfer to 3D Load Planner | Direct `/app` handoff | **Fixed in V9 (CF-205)** | Uses unified `writeToolTransfer` (`TOOL_TRANSFER_KEY` + `?transfer=...&token=...`) preserving exact float mm, SKU, and boxType. |
| Physical Press Proof / Physical Die-Cut Sample | Off-device print house | **Out of Software Scope** | Software outputs 1:1 mm vector PDF/DXF/SVG; physical press proof & barcode scanner verification must be performed on physical printed stock. |
