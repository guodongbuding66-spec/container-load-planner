---
version: 4.2.0
name: CargoFit Design System (Public Site + Engineering Workbench)
description: Unified dual-surface design system separating the cinematic industrial digital-twin public site from the compact operational cargo workbench.
colors:
  public-bg: "#090E16"
  public-surface: "#0F172A"
  public-ink: "#F8FAFC"
  public-muted: "#94A3B8"
  ink: "#0F172A"
  muted: "#64748B"
  line: "#E2E8F0"
  surface: "#FFFFFF"
  canvas: "#F4F6F8"
  teal: "#0F766E"
  teal-bright: "#14B8A6"
  teal-dark: "#115E59"
  teal-soft: "#E6F4F0"
  kraft: "#D4A373"
  timber: "#B08968"
motion:
  feedback-ms: "80-180ms"
  panel-ms: "160-240ms"
  orbit-camera-ms: "420ms cubic-bezier(0.22, 1, 0.36, 1)"
  reduced-motion: "Strictly disables parallax, auto-playback, and non-essential transitions."
---

## Overview

CargoFit maintains strict separation between two surfaces sharing one brand language and one verified geometry source:
1. **Public Product Site** (`/landing`, `/cases`, `/tools`, `/tools/[slug]`, `/pricing`, `/integrations`, `/benchmarks`, `/help`): Industrial digital-twin storytelling, interactive precomputed & live calculators, honest verification boundaries, and zero pricing/SDK clutter inside the workbench.
2. **Operational Engineering Workbench** (`/app`, `/crew`): High-density, zero-marketing-animation workspace for cargo entry, packaging recipes, CAD 3D editing, engineering review, and shipment handover.

## Colors & Contrast

- Public hero uses graphite-slate `#090E16` with cold teal `#14B8A6` accent and warm kraft/timber accents (`>= 7:1` headline contrast, `>= 4.5:1` body contrast).
- Engineering workbench uses `#F4F6F8` canvas, `#FFFFFF` cards, and `#0F766E` primary actions.
- Semantic statuses strictly separate Passed (teal/green), Warning (amber), Exceeded/Collision (red), and Unverified (neutral gray — never green when measured inputs are absent).

## Typography & Layout

- Numeric inputs and tables use `font-variant-numeric: tabular-nums` and minimum input widths (`>= 116px`) so 4–8 digit millimeter/kilogram figures never truncate.
- Core metric grids use `repeat(auto-fit, minmax(min(100%, 210px), 1fr))` with `min-width: 0` to eliminate right-side clipping from 320px to 1920px.
- Packaging and exclusion-zone editors use `align-items: start` two-column layouts with sticky right-side visual previews to eliminate empty left-column voids.

## Components & Do's / Don'ts

- Reuse `ExcelDataGrid`, `StatusBadge`, `UnitInput`, `NumericInput`, `SectionCard`, and `PublicSiteHeader`/`PublicSiteFooter`.
- CAD 3D editing must preview live entity translation (`SceneEditHandles`), commit Type-In absolute/offset coordinates on Enter (`SceneEditPanel`), support rigid-body full-pallet selection (`ContainerScene`), and preserve independent physical validation (`validatePacking`).
- Do not inject commercial pricing cards or developer SDK code blocks into daily loading results, do not hide engineering warnings, and never replace missing measured ratings (BCT/ECT/MSL) with green pass badges.

## Editable fields

- Give every visible text, number, date, select, multiline and editable surface a complete, contrasting perimeter before interaction, including prefilled values. Keep a visible label and an independent focus ring. Preserve error, disabled and read-only states.
- A unit suffix or search icon shares one perimeter with its own input. A table, panel or label never substitutes for the field frame. Do not add nested disclosure panels.
- Keep the shared field styles in app/workbench-layout.css. Check new input surfaces in scripts/verify-field-frames.mjs and cover their routes in the browser release gate. Include desktop and narrow widths, light and dark appearance, and both languages.
