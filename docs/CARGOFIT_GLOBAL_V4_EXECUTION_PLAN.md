# CargoFit Global · v4.0 flagship program
Baseline: repository package v3.2.3, 2026-12-01. This plan supersedes prioritization, not existing implementations. Targets are not certified results.

## Product scope and sequence
North star: a reproducible, physically feasible, economically useful load plan that warehouse personnel can actually execute. Preserve existing bilingual planner, projects, integrations and schemas; no rewrite or duplicated panels. Preserve explicit exclusions in the existing ledger (specific forklift interface and maneuver simulation).
| Phase | Workstream | Exit gate |
|---|---|---|
| P0 Integrity | benchmark oracle, external submissions, evidence/coverage labeling, replayable seeds and regressions | no invalid known plan passes; every measured run logged; CI passes |
| P0 Field accuracy | immutable plan/actual records, matched SKU/packaging revision/site, split calibration vs blind holdout, verify available order quantity and actual execution | >=100 independent completed shipments; signed error, MAE, weighted absolute error, p95, underfill and overprediction reported; target weighted absolute carton error <=3%, no universal guarantee |
| P1 Solver | compare practical and maximum modes, multi-objective search, exact small cases, time-budget/cancellation, 700 original BR instances plus synthetic 10k stress cases | zero supported oracle violations; publish source/version/seed/CPU and denominator; do not present BR-style generated cases as original BR |
| P1 Engineering | six-level packaging, complete-kit invariants, reverse carton dimensions, pallets and crates, shape and nesting constraints, weights/CoG/axles, load securing | validated inputs and independent physical checks; unverified ratings remain unknown; human signoff where necessary |
| P1 Workbench | high-density progressive UI, no duplication, editable results with revalidation, true orthographic and 3D views, isolation and labels, mobile execution | real browser E2E with screenshots, keyboard and bilingual audit, no blocking overflow/console errors |
| P2 Operational loop | role-based planner/engineer/crew/admin views, revisioned load plans, barcode reconciliation, damage records, offline sync and idempotency, print handoff | field pilot; no lost events; recoverable backup/restore and conflict resolution |
| P2 Commercial cloud | tenant isolation and RBAC, auth, recovery, billing and entitlements, webhook idempotency, audit logs, backups and monitoring | production credentials, sandbox-to-production billing acceptance, isolation/security test; no real charges in tests |
| P3 Global launch | translations EN/ZH/DE/ES/FR/JA/KO/PT, units/locales, accessible docs, landing pages, API/SDK/MCP versioning, enterprise onboarding | locale QA, data/export portability, competitive runs and external pilot; no unsupported global #1 claims |

## Reference sources and comparability
- EasyCargo: https://www.easycargo3d.com/en/ — drag/drop, staged plans, axle loads.
- CargoWiz: https://softtruck.com/features/ — loading rules and weight distribution.
- LoadingMCP: https://loadingmcp.com/ — published benchmark approach, compliance evidence.
- OR-Library: https://people.brunel.ac.uk/~mastjjb/jeb/orlib/thpackinfo.html — use original instances with provenance.
- IMO/ILO/UNECE CTU Code: https://www.imo.org/en/ourwork/safety/pages/ctu-code.aspx — non-mandatory global guidance, not a certification or substitute for qualified packing oversight.
Compare identical inputs/constraints/time limits and hardware when possible. Record unsupported feature, no access and missing evidence separately. Never use vendor marketing claims as measured head-to-head scores.

## Acceptance definitions
- Exact checks: boundaries, collision, quantity and kit conservation, gravity support, orientation, weight, stacking/pressure where verified, reserved clearances, real shape. Track checker coverage; AABB-only cases are not proof of general mesh or structural safety.
- Field WAPE = sum(abs(predicted cartons - actual cartons))/sum(actual cartons) on independent holdout with positive denominator. Report per-SKU/kit and per-container breakdown, direction of bias, MAE and p95; separate demand-short cases and incomplete loads from capacity accuracy. Do not use the same samples to tune and validate.
- Performance: report p50/p95/p99, timeouts and failures, device/browser and job size; target p95 <=2 seconds for a declared ordinary workload, <=30 seconds for a declared advanced workload, not an unconditional guarantee.
- Reliability: 100% of critical regressions and complete release-gate CI; no known P0/P1 defects at release; accessibility, responsive layouts, downloads, data roundtrips, and actual 3D context tested. No pass if unrun.
- Security: tenant cross-access denied, no exposed credentials, server-side billing entitlements, signed webhook and duplicate-event tests. Data retention and local jurisdiction reviewed before launch.
- Deploy: preview first, verify commit/version parity on Cloudflare and Vercel; production only after green CI and explicit release review. Keep rollback and migration compatibility.

## Architecture
Existing Next/React/TypeScript workbench and Three.js renderer; versioned request/result schema; deterministic packing worker and bounded hybrid optimizer; independently verified results; versioned evidence store; existing PostgreSQL/Drizzle/Better Auth/Stripe foundations; API/SDK/MCP adapters. Keep LLM as intent/assist layer, never fabricate coordinates or safety certification. Add telemetry only with consent and no customer cargo details in public benchmarks.

## Proposed commercial packages (not approved prices)
Free: basic estimates and a limited number of projects. Pro: advanced solver, complete kit/pallet workflows, exports and scenario comparison. Team: shared SKU and project library, versioned approval and warehouse execution. Enterprise: SSO, governance, API quotas, private deployment and integration. Validate willingness to pay before setting prices; keep essential safety warnings visible to all plans.

## Phase 01 changes in this branch
- Benchmark gate now includes unsupported placements and every repeated run.
- External submission accounting reconstructed from actual submitted placements, rather than a seed solution; no inherited pallet evidence; payload based on submitted weight.
- Reject malformed coordinates, duplicate placement identifiers, unknown SKU identifiers and mismatched scenario IDs; respect explicit time budget for robustness check.
- Remove unsupported LIFO/axle/securing verification claim.
- Six regression cases added. Full suite, browser and deploy not yet executed in this session.
- Remaining P0: verify SKU dimensions, orientation and declared weight against trusted inputs, expand independent checker coverage beyond its current AABB/support threshold, remove synthetic seed dependency entirely, report repeated-run distributions and raw timings, design real-data holdout protocol, run original dataset and independent cross-tool comparisons. Current robustness field reflects checked timing/constraints only, not all scale classes.

## External blockers
Production credentials, real factory measurement records, rated pallet/crate/carton evidence, cargo securing coefficients, real devices and commercial comparator licenses must be provided through authorized secure configuration. Do not commit confidential data or keys. Both public deployment URLs could not be loaded by web retrieval in this session; no live-screen verification claimed.
