"use client";
import { downloadName } from "../lib/packing/download-name";
import {hasTilt,poseLabel} from "../lib/packing/rotation-math";
import {displayDemoField} from "../lib/packing/display-examples";
import {transferWarning,type TransferFailure} from "../lib/packing/transfer-notice";
import {MAX_WORKSPACE_LINE_CARTONS} from "../lib/packing/order-quantity-limit";
import Link from "next/link";
import { Move3d } from "lucide-react";
import type { StudioState } from "./placement-studio";
import {getLanguageMeta,translateUi} from "../lib/packing/translate-ui";
import {calculationDuration,calculationStrategyLabel,quantityUnit,renderCalculationNotice,strategyNoticeOf,type CalculationNotice} from "../lib/packing/calculation-notice";
import {draftStampLabel,exportLabels,humanExportFilename,printDraftStyle} from "../lib/packing/export-locales";
import { BUILD_METADATA } from "../lib/packing/version-meta";
import {onePalletHandoff,onePalletSummary} from "../lib/packing/one-pallet-handoff";
import {quickTransferSummary} from "../lib/packing/quick-transfer-summary";
import { TOOL_TRANSFER_CONSUMED_KEY, TOOL_TRANSFER_KEY, parseToolTransferDetailed } from "../lib/packing/tool-transfer";
import { computePlanFingerprint } from "../lib/packing/release-policy";
import { canIssueMeasuredRepack, measuredRepackDraft } from "../lib/packing/measured-release";
import { consumeMeasuredReview, MEASURED_REVIEW_HASH, openMeasuredReview, reviewTabText } from "../lib/packing/measured-review-tab";
import { PUBLIC_WORKBENCH_CASES } from "../lib/packing/industry-cases";
import { wrapOrderedNumerals } from "./ordered-numerals";
import { CommandPalette, type CommandItem } from "./command-palette";
import { isCommandShortcut } from "../lib/packing/command-search";
import { auditOrderInputs } from "../lib/packing/order-data-auditor";
import { computeCenterOfGravity } from "../lib/packing/vgm-cog";
import {ExcelDataGrid} from "./ui/excel-data-grid";
import {cargoEntryColumns,cargoEntryExportColumns,cargoEntryRows} from "./cargo-entry-columns";
import {WorkspaceDraftNotice} from "./workspace-draft-notice";
import {DEMO_PRODUCTS,DEMO_ACCESS,demoPalletBuild,isDemoOrder} from "../lib/packing/demo-order";
import {ROAD_WEIGHT_PRESETS,recommendedPayloadLimitKg,type RoadWeightPreset} from "../lib/packing/trade-compliance";
import {issueDeliveryIdentity} from "../lib/packing/delivery-identity";
import {FieldEventError,type FieldCopy} from "../lib/packing/field-notice";
import {oneLayerPalletCeilings} from "../lib/packing/pallet-height";
import {withPalletRecipe} from "../lib/packing/pallet-recipe-edit";
import {palletSpecifications} from "../lib/packing/pallet-specifications";
import type {EngineeringDocument} from "../lib/packing/engineering-checks";
import type {WeighingRecords} from "../lib/packing/weighing";
import type {OperationRecords} from "../lib/packing/operations";
import {guardFieldRevision,lockLoadedFieldPositions,readRevisionFieldRecords,readVersionFieldRecords,rememberFieldRecords,requireKnownFieldHandover,type FieldRecords} from "../lib/packing/field-records";

import {
  Box,
  Boxes,
  Copy,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  AlertTriangle,
  Container,
  Crosshair,
  Download,
  FileJson,
  FileSpreadsheet,
  Gauge,
  Layers3,
  Menu,
  Moon,
  Sun,
  LoaderCircle,
  PackageOpen,
  Settings2,
  Pause,
  Play,
  Plus,
  Search,
  Printer,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Weight,
  X,
} from "lucide-react";
import {prepareBarcodeEncoder} from "../lib/packing/code-generator";
import { parseShippingMark } from "../lib/packing/shipping-mark";
import {adoptOrderDelivery,inheritOrderDelivery,orderDelivery,copyOrderRows,importOrderRows,updateOrderQuantities,assertOrderReferences,parseOrderLine} from "../lib/packing/order-lines";
import { shapeDetails, shapeCanSupport } from "../lib/packing/cargo-shape";
import { Activity, Fragment, useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { CameraProjection, CameraView } from "../lib/packing/camera-fit";
import {
  feasibleRecommendation,
  solverOutcome,
  isObsoleteCalculation,
  resultDisplayQuantity,
  selectStrategyResult,
} from "../lib/packing/calculation-state";
import { readablePlacementLabels } from "../lib/packing/readable-placement-labels";
import { MAX_CSV_BYTES, MAX_CSV_ROWS } from "../lib/packing/spreadsheet-zip";
import { orderSheetLabels } from "../lib/packing/order-sheet-labels";
import type { SheetExample } from "../lib/packing/order-sheet-language";
import {
  calculateReverseCounts,
  combineStrategyResults,
  DEFAULT_PRACTICAL_TARGET,
  ENGINE_VERSION,
  recommendedPracticalTarget,
  retainOtherStrategy,
  validateContainerInput,
} from "../lib/packing/engine-core";
import { buildPalletPlaybackSteps, palletStepIndexForCount, summarizePackingProgress, playbackSlider } from "../lib/packing/progress";
import { detectRuntimePolicy, type SolverSchedule } from "../lib/packing/runtime-policy";
import {
  CONTAINER_PRESETS,
  DIMENSION_TEST_PRODUCTS,
  MULTI_CARTON_SET_PRODUCTS,
  REAL_WORLD_A64M_PRODUCTS,
  SAMPLE_PRODUCTS,
  TWO_CARTON_SET_PRODUCTS,
} from "../lib/packing/presets";
import { HISTORICAL_LOADING_RECORDS } from "../lib/packing/quote-estimator";
import {
  alignSetQuantities,
  inferImportedPackingMode,
  normalizedUnitsPerSet,
  selectProductsForMode,
  summarizeSetInputs,
} from "../lib/packing/set-utils";
import type {
  ContainerSpec,
  PackingMode,
  PackingRequest,
  PackingResult,
  PackingStrategy,
  ProductInput,
  WorkerResponse,
} from "../lib/packing/types";
import { exactCartonVolumeCbm, roundedCartonVolumeCbm } from "../lib/packing/volume";
import {
  fromKilograms,
  fromMillimeters,
  isLengthUnit,
  isWeightUnit,
  LENGTH_UNIT_OPTIONS,
  lengthUnitPrecision,
  editableLengthPrecision,
  toKilograms,
  toMillimeters,
  editableUnitValue,
  WEIGHT_UNIT_OPTIONS,
  weightUnitPrecision,
  type LengthUnit,
  type WeightUnit,
} from "../lib/packing/units";
import { NumericInput } from "./numeric-input";
import { finishWorkbenchLocaleGate } from "./workbench-locale-gate";
import { WorkflowTools, type WorkflowToolGroup } from "./workflow-tools";
import type { GuideTarget } from "../lib/help/topics";
import {supportsRowTrial} from "../lib/packing/row-trial";
import type {FleetSnapshot} from "../lib/packing/fleet-tail";
import { WizardGpuSlot, WizardGpuSurfaces } from "./wizard-gpu-surfaces";
import { WizardSpacePreview } from "./wizard-space-preview";
import { usePlanDraft } from "./use-plan-draft";
import type { EditorActions } from "./plan-editor-actions";
import {parseSiteExclusions} from "../lib/packing/site-exclusions";
import { SiteExclusionFrame } from "./site-exclusion-frame";
import {parseVehicleEngineering} from "../lib/packing/vehicle-engineering";
import { cartonAxisCopy } from "../lib/packing/carton-axis-copy";
import { emptyDimensionAllowance as defaultAllowance } from "../lib/packing/dimension-allowance";
import { canExpandCarton, hasCartonRates, expansionFor, cartonBackupRows, cartonsForCalculation, editableCartons, isCartonExpansionPercent, nominalForCartonTarget, withNominalCartonSizes } from "../lib/packing/carton-expansion";
import { cartonExpansionLabels } from "../lib/packing/carton-expansion-labels";
import { WorkbenchUnits } from "./workbench-units";
import {captureRevisedDecks} from "../lib/packing/revised-pallet-layout";
import {parsePreparedPalletLayout,type PreparedPalletLayout} from "../lib/packing/prepared-pallet-layout";
import { DEFAULT_PALLET_BUILD, parseLoadingWorkflow, parsePalletBuild } from "../lib/packing/loading-workflow";
import type { LoadingWorkflow, PalletBuildOptions } from "../lib/packing/types";
import {parsePalletLayerTemplates,type PalletLayerTemplate} from "../lib/packing/pallet-layer";
import {usePlanReview,useWorkbenchReleasePolicy} from "./use-plan-review";
import type { PlanReviewEvidence } from "../lib/packing/plan-review";
import { resolveReviewFocus, sharedSupports, type ReviewPick } from "../lib/packing/review-focus";
import {viewportGeometryText} from "../lib/packing/ui-viewport-review";
import {hasBlockingInternalCargoGap, hasBlockingWallVoid, transportWallScreenDepths} from "../lib/packing/transport-gaps";
import { withSetCode } from "../lib/packing/set-utils";
import { automaticGroups, placedQuantities, resolveKitQuantities, resolvePlacedQuantities } from "../lib/packing/automatic-quantities";
import { assertPlanAdoption } from "../lib/packing/optimization-source";
import { auditPackingResult } from "../lib/packing/result-audit";
import { WorkflowSteps, workflowStepLabel, type WorkflowStep } from "./workflow-steps";
import { focusResultReviewFinding } from "./review-navigation";
import { whenWorkspaceTargetReady } from "./workspace-target";
import { isSimpleStep, modeSwitchTarget, navigationMode } from "../lib/packing/workflow-navigation";
import { palletOnlyDefaults } from "../lib/packing/packaging-presets";
import { MAX_WORKSPACE_BYTES, parseWorkspaceBackup, restoreWorkspaceForEditing, serializeIssuedWorkspaceBackup, serializeWorkspaceBackup, type WorkspaceInputs } from "../lib/packing/workspace-file";
import { localizedDownloadReplacer, localizedOrderRow, localizedReleaseReason } from "../lib/packing/download-labels";
import { WorkbenchTabs } from "./workbench-tabs";
import { SceneErrorBoundary } from "./scene-error-boundary";
import { ManifestLauncher, warmManifestDialog } from "./manifest-launcher";
import { manifestCopy } from "../lib/packing/manifest-copy";
import {workspaceKind} from "../lib/packing/workspace-kind";
import { FeatureDialog } from "./feature-dialog";
import { WorkspaceFileMenu } from "./workspace-file-menu";

import { TransportPicker, transportSpaceName } from "./transport-picker";
import { LearningHub } from "./learning-hub";
import { CloudAccount } from "./cloud-account";
import {samePhysicalSlots} from "../lib/packing/result-layout-slots";
import {reviewResultLayoutStrategy, chooseCachedResultLayout, resultLayoutSnapshot, RESULT_LAYOUTS, type ResultLayout, type LayoutStrategyChecks, type LayoutCacheChoice} from "../lib/packing/result-layout-options";
import { DEFAULT_LOADING_RULES, parseLoadingRules } from "../lib/packing/loading-rules";
import { TransportProfileNote } from "./transport-profile-note";
import { previewCapacity, TRANSPORT_PRESETS } from "../lib/packing/transport-library";
import {parkManifestWorker} from "../lib/packing/manifest-client";
import {taskCopy} from "../lib/packing/workbench-task-copy";
import type {ManifestSheet} from "../lib/packing/business-manifest";
import { importSpreadsheet, PackingListImport } from "../lib/packing/spreadsheet-client";
import { parseFloorPalletConfig } from "../lib/packing/floor-pallets";
import type { FloorPalletConfig, LoadingRules } from "../lib/packing/types";
import type { IndustryCase } from "../lib/packing/industry-cases";
import {catalogName,tr, useLanguage, useInitialLocaleReady, getAppLanguage, tt, trText} from "./language";

import { deferredPanel } from "./deferred-panel";

const CenterOfGravityMap = deferredPanel(() => import(/* webpackChunkName: "workbench-review" */ "./center-of-gravity-map").then(m => m.CenterOfGravityMap), { localeStep: "review" });
const RemainingCapacity = deferredPanel(() => import(/* webpackChunkName: "workbench-review" */ "./remaining-capacity").then(m => m.RemainingCapacity), { localeStep: "review" });
const PlanReviewPanel = deferredPanel(() => import(/* webpackChunkName: "workbench-review" */ "./result-audit-panel").then(m => m.PlanReviewPanel), { localeStep: "review" });
const ResultAuditPanel = deferredPanel(() => import(/* webpackChunkName: "workbench-review" */ "./result-audit-panel").then(m => m.ResultAuditPanel), { localeStep: "review" });
const SecuringReviewSignoffPanel = deferredPanel(() => import(/* webpackChunkName: "workbench-review" */ "./result-audit-panel").then(m => m.SecuringReviewSignoffPanel), { localeStep: "review" });
const TransportGapReview = deferredPanel(() => import(/* webpackChunkName: "workbench-review" */ "./transport-gap-review").then(m => m.TransportGapReview), { localeStep: "review" });
const ReviewFocusStrip = deferredPanel(() => import(/* webpackChunkName: "workbench-review" */ "./review-focus-strip").then(m => m.ReviewFocusStrip), { localeStep: "review" });
const AutomaticPalletSummary = deferredPanel(() => import(/* webpackChunkName: "workbench-review" */ "./automatic-pallet-summary").then(m => m.AutomaticPalletSummary), { localeStep: "review" });
const ResultOverview = deferredPanel(() => import(/* webpackChunkName: "workbench-review" */ "./result-overview").then(m => m.ResultOverview), { localeStep: "review" });
const ViewportEngineeringReview = deferredPanel(() => import(/* webpackChunkName: "workbench-review" */ "./result-overview").then(m => m.ViewportEngineeringReview), { localeStep: "review" });
const SkuResultSummary = deferredPanel(() => import(/* webpackChunkName: "workbench-review" */ "./sku-result-summary").then(m => m.SkuResultSummary), { localeStep: "review" });
const ZeroLoadNotice = deferredPanel(() => import(/* webpackChunkName: "workbench-review" */ "./cargo-fit-notice").then(m => m.ZeroLoadNotice), { localeStep: "review" });
const LoadingShortfall = deferredPanel(() => import(/* webpackChunkName: "workbench-review" */ "./loading-shortfall").then(m => m.LoadingShortfall), { localeStep: "review" });
const CargoLoadingAllocation = deferredPanel(() => import(/* webpackChunkName: "workbench-cargo" */ "./cargo-loading-allocation").then(m => m.CargoLoadingAllocation), { localeStep: "cargo" });
const CartonExpansion = deferredPanel(() => import(/* webpackChunkName: "workbench-cargo" */ "./carton-expansion").then(m => m.CartonExpansion), { localeStep: "cargo" });
const CargoSpaceWarnings = deferredPanel(() => import(/* webpackChunkName: "workbench-cargo" */ "./cargo-space-warnings").then(m => m.CargoSpaceWarnings), { localeStep: "cargo" });
const SiteExclusionBody = deferredPanel(() => import(/* webpackChunkName: "workbench-regions" */ "./site-exclusion-settings").then(m => m.SiteExclusionBody));
const ContainerAccessorySettings = deferredPanel(() => import(/* webpackChunkName: "workbench-regions" */ "./container-accessory-settings").then(m => m.ContainerAccessorySettings));
const FreePalletButton = deferredPanel(() => import(/* webpackChunkName: "workbench-pallet" */ "./free-pallet-button").then(m => m.FreePalletButton), { localeStep: "cargo" });
const FieldNoticeText = deferredPanel(() => import(/* webpackChunkName: "workbench-field-notice" */ "./field-notice-text").then(m => m.FieldNoticeText));
const loadCsvTools = () => import(/* webpackChunkName: "workbench-csv" */ "../lib/packing/csv");
const loadCoordinateCsv = () => import(/* webpackChunkName: "workbench-csv" */ "../lib/packing/readable-placement-csv");
const CrewShareButton = deferredPanel(() => import(/* webpackChunkName: "workbench-export" */ "./crew-share-panel").then(m => m.CrewShareButton), { localeStep: "review" });
const ContainerAccessoryManifest = deferredPanel(() => import(/* webpackChunkName: "workbench-export" */ "./container-accessory-manifest").then(m => m.ContainerAccessoryManifest), { localeStep: "review" });
const PalletOrderConsolidationButton = deferredPanel(() => import(/* webpackChunkName: "workbench-export" */ "./pallet-order-consolidation").then(m => m.PalletOrderConsolidationButton), { localeStep: "review" });
const SavedPalletTrial = deferredPanel(() => import(/* webpackChunkName: "workbench-trials" */ "./saved-pallet-trial").then(m => m.SavedPalletTrial), { localeStep: "review" });
const PrebuiltPalletPanel = deferredPanel(() => import(/* webpackChunkName: "workbench-trials" */ "./prebuilt-pallet-panel").then(m => m.PrebuiltPalletPanel), { localeStep: "review" });
const CrateStackPreflight = deferredPanel(() => import(/* webpackChunkName: "workbench-trials" */ "./crate-stack-preflight").then(m => m.CrateStackPreflight), { localeStep: "review" });

// Keep the solver and editable draft available while specialised viewers load.
const Studio = deferredPanel(()=>import("./placement-studio").then(m => m.default), { dialog: true, localeStep: "review" });
const studioTitles={zh:"自由摆放","zh-TW":"自由擺放",en:"Free placement",de:"Freie Platzierung",fr:"Placement libre",es:"Colocación libre",pt:"Posicionamento livre",ja:"自由配置",ko:"자유 배치",ar:"ترتيب حر",ru:"Свободное размещение",it:"Posizionamento libero",pl:"Swobodne rozmieszczanie",nl:"Vrij plaatsen"};
const ProductCatalog = deferredPanel(() => Promise.all([import("./product-catalog"),prepareBarcodeEncoder()]).then(([m]) => m.ProductCatalog), { localeStep: "cargo" });
const CustomerReportPanel = deferredPanel(() => import("./product-catalog").then(m => m.CustomerReportPanel), { localeStep: "cargo" });
const DimensionScenarios = deferredPanel(() => import("./dimension-scenarios").then(m => m.DimensionScenarios), { localeStep: "cargo" });
const ArchiveLibrary = deferredPanel(() => Promise.all([import("./planning-upgrades"),prepareBarcodeEncoder()]).then(([m]) => m.ArchiveLibrary), { localeStep: "planning" });
const BearingRules = deferredPanel(() => import("./planning-upgrades").then(m => m.BearingRules), { localeStep: "planning" });
const UnloadedReasons = deferredPanel(() => import("./planning-upgrades").then(m => m.UnloadedReasons), { localeStep: "planning" });
const ManualPlan = deferredPanel(() => import("./planning-upgrades").then(m => m.ManualPlan), { localeStep: "planning" });
const FieldGuide = deferredPanel(() => import("./planning-upgrades").then(m => m.FieldGuide), { localeStep: "planning" });
const LoadMix = deferredPanel(() => import("./load-mix").then(m => m.LoadMix), { localeStep: "mix" });
const FleetPlanner = deferredPanel(() => import("./planning-upgrades").then(m => m.FleetPlanner), { localeStep: "planning" });
const PalletBuildSettings = deferredPanel(() => import("./pallet-build-settings").then(m => m.PalletBuildSettings), { localeStep: "cargo" });
const PalletManifest = deferredPanel(() => import("./pallet-manifest").then(m => m.PalletManifest), { localeStep: "review" });
const LayoutInspection = deferredPanel(() => import("./layout-inspection").then(m=>m.LayoutInspection), {localeStep:"review"});
const PlanViews = deferredPanel(() => import("./plan-views").then(m => m.PlanViews), { localeStep: "review" });
const CargoSettings = deferredPanel(() => Promise.all([import("./cargo-settings"),prepareBarcodeEncoder()]).then(([m]) => m.CargoSettings), { dialog: true, localeStep: "cargo" });
const PlanViewer = deferredPanel(() => import("./plan-viewer").then(m => m.PlanViewer), { dialog: true, localeStep: "review" });
const FloorPalletSettings = deferredPanel(() => import("./floor-pallet-settings").then(m => m.FloorPalletSettings), { localeStep: "cargo" });
const OrderCapacityTrial = deferredPanel(() => import("./order-capacity-trial").then(m => m.OrderCapacityTrial), { localeStep: "review" });
const EngineeringAnalyticsPanel = deferredPanel(() => import("./engineering-analytics-panel").then(m => m.EngineeringAnalyticsPanel), { localeStep: "tools" });
const TradeProWorkbench = deferredPanel(() => import("./trade-pro-workbench").then(m => m.TradeProWorkbench), { localeStep: "review" });
const EngineeringChecks = deferredPanel(() => import("./engineering-checks").then(m => m.EngineeringChecks), { localeStep: "tools" });
const OperationsPanel = deferredPanel(() => import("./operations-panel").then(m => m.OperationsPanel), { localeStep: "review" });
const WeighingPanel = deferredPanel(() => import("./weighing-panel").then(m => m.WeighingPanel), { localeStep: "review" });
const QualityBenchmarks = deferredPanel(() => import("./quality-benchmarks").then(m => m.QualityBenchmarks), { localeStep: "tools" });
const LoadingRuleSettings = deferredPanel(() => import("./loading-rule-settings").then(m => m.LoadingRuleSettings), { localeStep: "cargo" });
const FieldJournalPanel = deferredPanel(() => import("./field-journal-panel").then(m => m.FieldJournalPanel), { localeStep: "tools" });
const ContinuousRefill = deferredPanel(() => import("./continuous-refill").then(m => m.ContinuousRefill), { localeStep: "review" });
const TopTrialPanel = deferredPanel(() => import("./top-trial").then(m => m.TopTrialPanel), { localeStep: "review" });
const RowTrial = deferredPanel(() => import("./row-trial").then(m => m.RowTrial), { localeStep: "review" });
const DeliveryVersionPanel = deferredPanel(() => import("./delivery-version-panel").then(m => m.DeliveryVersionPanel), { localeStep: "review" });
const LongSupportPanel = deferredPanel(() => import("./long-support-panel").then(m => m.LongSupportPanel), { localeStep: "review" });
const PlacementManifest = deferredPanel(() => import("./placement-manifest").then(m => m.PlacementManifest), { localeStep: "review" });
const OrderLineEditor = deferredPanel(() => import("./order-line-editor").then(m => m.OrderLineEditor), { dialog: true, localeStep: "cargo" });
const VehicleEngineeringReview = deferredPanel(() => import("./vehicle-engineering").then(m => m.VehicleEngineeringReview));
const VehicleLimitsForm = deferredPanel(() => import("./vehicle-engineering").then(m => m.VehicleLimitsForm));
const SmartPasteImporter = deferredPanel(() => import("./smart-paste-importer").then(m => m.SmartPasteImporter), { localeStep: "cargo" });
const SkuLibraryDrawer = deferredPanel(() => Promise.all([import("./sku-library-drawer"),prepareBarcodeEncoder()]).then(([m]) => m.SkuLibraryDrawer), { localeStep: "cargo" });
const loadEditorActions = () => import(/* webpackChunkName: "workbench-editor-actions" */ "./plan-editor-actions");
const EditorActionsLoader = deferredPanel(() => loadEditorActions().then(m => m.EditorActionsLoader));
const ContainerScene = deferredPanel(() => import("./container-scene").then((module) => module.ContainerScene), {
  localeStep: "review",
  sceneBoundary: true,
  loading: () => <div className="scene-loading" role="status">{tr("正在准备三维视图…")}</div>,
});

// Keep the summary in the first layout, and keep the draft after collapse.
function VehicleEngineeringSettings({container,onChange}:{container:ContainerSpec;onChange:(next:ContainerSpec)=>void}) {
  const [opened,setOpened]=useState(false);
  return <details className="stage-options vehicle-limits" onToggle={event=>{if(event.currentTarget.open)setOpened(true);}}>
    <summary>{tr("地板载荷与配重约束","Floor loads and balance limits")}{container.engineering?` · ${container.engineering.revision}`:""}</summary>
    {opened&&<VehicleLimitsForm container={container} onChange={onChange}/>}
  </details>;
}

const STORAGE_KEY = "cargo-fit-workspace-v1";
const STORAGE_SAVE_DELAY_MS = 320;
const AUTO_CALCULATE_DELAY_MS = 280;
const PRODUCT_PAGE_SIZE = 25;
const MAX_VISIBLE_SET_SUMMARIES = 50;
const MAX_VISIBLE_SET_ITEMS = 16;
const COLORS = ["#2f7f89", "#c66a3d", "#d5a72f", "#6b72a9", "#609d62", "#a95e78", "#447ca8"];
const VALID_COLOR = /^#[0-9a-f]{6}$/i;
type DimensionField = "length" | "width" | "height";

type CalcStatus = "idle" | "working" | "done" | "error";
type StorageState = "saved" | "error";

function numberValue(value: string) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function clampNumber(value: unknown, fallback: number, min: number, max = Number.MAX_SAFE_INTEGER) {
  const parsed = typeof value === "number" ? value : Number(value);
  return Math.min(max, Math.max(min, Number.isFinite(parsed) ? parsed : fallback));
}

function clampInteger(value: unknown, fallback: number, min: number, max: number) {
  return Math.floor(clampNumber(value, fallback, min, max));
}

function safeText(value: unknown, fallback: string, maxLength: number) {
  return (typeof value === "string" ? value : fallback).slice(0, maxLength);
}

function formatNumber(value: number, digits = 0) {
  return new Intl.NumberFormat("zh-CN", { maximumFractionDigits: digits }).format(value);
}

function formatPercent(value: number) {
  return `${(value * 100).toFixed(1)}%`;
}

function downloadFile(filename: string, content: BlobPart, type: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.hidden = true;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function createProduct(index: number): ProductInput {
  return {
    id: `product-${Date.now()}-${index}`,
    sku: `SKU-${String(index + 1).padStart(3, "0")}`,
    name: tr("新产品"),
    length: 1000,
    width: 500,
    height: 300,
    weight: 25,
    quantity: 20,
    priority: 50,
    rotationPolicy: "upright",
    stackable: true,
    maxStackLayers: 0,
    mustLoad: true,
    bottomOnly: false,
    setCode: "",
    unitsPerSet: 1,
    declaredVolumeCbm: 0.15,
    color: COLORS[index % COLORS.length],
  };
}

function createSetComponent(index: number, setCode: string, componentIndex: number, cartonCount: number): ProductInput {
  return {
    ...createProduct(index),
    id: `set-${Date.now()}-${index}-${componentIndex}`,
    sku: `${setCode}-${String(componentIndex + 1).padStart(2, "0")}`,
    name: tt`${cartonCount} 箱套装 · 第 ${componentIndex + 1} 箱（请填写）`,
    quantity: 100,
    priority: 100,
    setCode,
    unitsPerSet: 1,
    mustLoad: true,
  };
}

function nextSetCode(products: ProductInput[], cartonCount: number) {
  const existing = new Set(products.flatMap((product) => {
    const setCode = product.setCode?.trim();
    return setCode ? [setCode] : [];
  }));
  let index = 1;
  let candidate = "";
  do {
    candidate = `SET-${cartonCount}BOX-${String(index).padStart(2, "0")}`;
    index += 1;
  } while (existing.has(candidate));
  return candidate;
}

function normalizeProductDraft(product: Partial<ProductInput>, index: number): ProductInput {
  const fallback = createProduct(index);
  const length = clampNumber(product.length, 0, 0);
  const width = clampNumber(product.width, 0, 0);
  const height = clampNumber(product.height, 0, 0);
  const rotationPolicy = ["fixed", "upright", "any"].includes(product.rotationPolicy ?? "")
    ? product.rotationPolicy as ProductInput["rotationPolicy"]
    : product.allowRotate === false
      ? "fixed"
      : "any";
  return {
    ...fallback,
    ...product,
    shippingMark: parseShippingMark(product.shippingMark),
    ...(product.orderLine===undefined?{}:{orderLine:parseOrderLine(product.orderLine)}),
    id: safeText(product.id, fallback.id, 120),
    sku: safeText(product.sku, fallback.sku, 80),
    name: safeText(product.name, fallback.name, 200),
    length,
    width,
    height,
    weight: clampNumber(product.weight, 0, 0),
    quantity: clampInteger(product.quantity, 0, 0, MAX_WORKSPACE_LINE_CARTONS),
    autoQuantity: product.autoQuantity === true ? true : undefined,
    priority: clampInteger(product.priority, 50, 0, 100),
    rotationPolicy,
    stackable: product.stackable !== false,
    maxStackLayers: clampInteger(product.maxStackLayers, 0, 0, 99),
    mustLoad: product.mustLoad !== false,
    bottomOnly: product.bottomOnly === true,
    setCode: safeText(product.setCode, "", 80).trim(),
    unitsPerSet: clampInteger(product.unitsPerSet, 1, 1, 99),
    declaredVolumeCbm: roundedCartonVolumeCbm({ length, width, height }),
    color: typeof product.color === "string" && VALID_COLOR.test(product.color) ? product.color : fallback.color,
  };
}

function normalizeContainerDraft(value: unknown, fallback: ContainerSpec): ContainerSpec {
  const candidate = value && typeof value === "object" ? value as Partial<ContainerSpec> : {};
  return {
    ...(candidate.engineering===undefined?{}:{engineering:parseVehicleEngineering(candidate.engineering,{length:1e6,width:1e6})}),
    ...(candidate.exclusions===undefined?{}:{exclusions:parseSiteExclusions(candidate.exclusions,candidate as ContainerSpec,true)}),
    category: candidate.category ?? fallback.category, loadingAccess: candidate.loadingAccess ?? fallback.loadingAccess, baseHeight: candidate.baseHeight ?? fallback.baseHeight, specificationNote: candidate.specificationNote ?? fallback.specificationNote,
    id: safeText(candidate.id, fallback.id, 120),
    name: safeText(candidate.name, fallback.name, 120),
    length: clampNumber(candidate.length, fallback.length, 0),
    width: clampNumber(candidate.width, fallback.width, 0),
    height: clampNumber(candidate.height, fallback.height, 0),
    doorWidth: clampNumber(candidate.doorWidth, fallback.doorWidth, 0),
    doorHeight: clampNumber(candidate.doorHeight, fallback.doorHeight, 0),
    maxWeight: clampNumber(candidate.maxWeight, fallback.maxWeight, 0),
  };
}

function normalizeProductList(products: ProductInput[]) {
  const seen = new Set<string>();
  return products.slice(0, MAX_CSV_ROWS).map((product, index) => {
    const normalized = normalizeProductDraft(product, index);
    const baseId = normalized.id || `restored-${index}`;
    let id = baseId;
    let suffix = 1;
    while (seen.has(id)) {
      id = `${baseId}-${suffix}`;
      suffix += 1;
    }
    seen.add(id);
    return { ...normalized, id };
  });
}

function Field({ label, unit, children }: { label: string; unit?: string; children: React.ReactNode }) {
  useLanguage();
  return (
    <label className="field">
      <span className="field-label">{tr(label)}</span>
      <span className="field-control">
        {children}
        {unit ? <span className="field-unit">{unit}</span> : null}
      </span>
    </label>
  );
}

type WorkbenchNotice = string | {taskFailure:"restoreUnavailable"|"panelFailed"} | {reviewFailure:"expired"} | {transferFailure:TransferFailure} | CalculationNotice | FieldCopy | {source:string;english:string;sku?:string};

export function PackingApp() {
  const language = useLanguage();
  const initialLocaleReady = useInitialLocaleReady();
  const manifestLabels=manifestCopy(language);
  const task=taskCopy(language);
  const [parsedManifest,setParsedManifest]=useState<ManifestSheet[]>();
  const [manifestFile,setManifestFile]=useState<File|null>(null);
  const manifestInput=useRef<HTMLInputElement>(null);
  const numberLocale = getLanguageMeta(language).htmlLang;
  const docLabels = exportLabels(language);
  const sheetLabels = orderSheetLabels(language);
  const [sheetExample, setSheetExample] = useState<SheetExample>("kit");
  const [floorPallets, setFloorPallets] = useState<FloorPalletConfig | undefined>();
  const [pendingFleetTail,setPendingFleetTail]=useState<FleetSnapshot|null>(null);
  const consumeFleetTail=useCallback((value:FleetSnapshot)=>setPendingFleetTail(current=>current===value?null:current),[setPendingFleetTail]);
  const [showFloorPallets, setShowFloorPallets] = useState(false);
  const [loadingRules, setLoadingRules] = useState<LoadingRules>({...DEFAULT_LOADING_RULES});
  const [activeOrderLine,setActiveOrderLine]=useState<string|null>(null);
  const orderImportRevisionRef=useRef(0);
  const orderImportActive = useRef(false);
  const [importingOrder, setImportingOrder] = useState(false);
  const [orderImportMode,setOrderImportMode]=useState<"replace"|"append"|"quantity">("replace");
  const [activeCargo, setActiveCargo] = useState<string | null>(null);
  const [showRules, setShowRules] = useState(false);
  const [showTransport, setShowTransport] = useState(false);
  const [showViewer, setShowViewer] = useState(false);
  const [guide,setGuide] = useState<string|null>(null);
  const [toolGroup,setToolGroup] = useState<WorkflowToolGroup>("projects");
  const fileMenu = useRef<HTMLDetailsElement>(null);
  const accountButton = useRef<HTMLButtonElement>(null);
  const [toolsOpen,setToolsOpen] = useState(false);
  const [toolsVisited,setToolsVisited] = useState(false);
  const [palletPreviewReady,setPalletPreviewReady]=useState(false);
  const [selectedAccessoryId,setSelectedAccessoryId] = useState<string|null>(null);
  const [resultPane,setResultPane] = useState<"view"|"review"|"optimize"|"exports">("view");
  const [viewRevision,setViewRevision] = useState(0);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("cargofit-theme");
      if (saved === "dark" || saved === "light") {
        document.documentElement.dataset.theme = saved;
        queueMicrotask(() => setTheme(saved));
      }
    } catch {}
  }, []);
  const toggleTheme = () => {
    const next = theme === "light" ? "dark" : "light";
    setTheme(next);
    document.documentElement.dataset.theme = next;
    try { window.localStorage.setItem("cargofit-theme", next); } catch {}
  };
  const [mode, setMode] = useState<PackingMode>("mixed");
  const [loadingWorkflow, setLoadingWorkflow] = useState<LoadingWorkflow>("palletized");
  const [palletBuild, setPalletBuild] = useState<PalletBuildOptions>(demoPalletBuild);
  const [preparedPalletLayout,setPreparedPalletLayout]=useState<PreparedPalletLayout>();
  const workflow: LoadingWorkflow = mode === "single" ? "single-capacity" : loadingWorkflow === "single-capacity" ? "direct" : loadingWorkflow;
  const isPalletWorkflow = workflow === "pallet-only" || workflow === "palletized";
  const hasManualPreparation=isPalletWorkflow&&!!preparedPalletLayout;
  const [strategy, setStrategy] = useState<PackingStrategy>("practical");
  const [practicalTargetPercent, setPracticalTargetPercent] = useState(
    recommendedPracticalTarget(CONTAINER_PRESETS[2]) * 100,
  );
  const [container, setContainer] = useState<ContainerSpec>({ ...CONTAINER_PRESETS[2] });
  const [clearance, setClearance] = useState(10);
  const [cartonExpansionPercent, setCartonExpansionPercent] = useState(0);
  const [products, setProducts] = useState<ProductInput[]>(() => structuredClone(DEMO_PRODUCTS));
  const [palletLayerTemplates,setPalletLayerTemplates]=useState<PalletLayerTemplate[]>([]);
  const [autoCalculate, setAutoCalculate] = useState(false);
  const [studioOpen,setStudioOpen]=useState(false);
  const [studioGroups,setStudioGroups]=useState<{planId:string;groups:Record<string,string>}>();
  const [workflowStep, setWorkflowStepRaw] = useState<WorkflowStep>(1);
  // Finish an ordinary step jump before the browser paints its new buttons.
  // A delayed smooth scroll can move a sticky action between pointerdown and
  // pointerup, particularly on narrow Firefox viewports.
  const stepScrollTarget=useRef<WorkflowStep | null>(null);
  useLayoutEffect(()=>{
    const destination=stepScrollTarget.current;
    stepScrollTarget.current=null;
    if(destination===workflowStep){
      document.getElementById("workflow-navigation")?.scrollIntoView({behavior:"instant",block:"start"});
    }
  },[workflowStep]);
  const [mixOpened,setMixOpened]=useState(false);
  const [maxReachedStep, setMaxReachedStep] = useState<WorkflowStep>(1);
  const setWorkflowStep = useCallback((next: WorkflowStep | ((prev: WorkflowStep) => WorkflowStep)) => {
    setWorkflowStepRaw((prev) => {
      const resolved = typeof next === "function" ? next(prev) : next;
      setMaxReachedStep((m) => (resolved > m ? resolved : m));
      return resolved;
    });
  }, []);
  const [simpleModePreference,setSimpleMode]=useState(false);
  const simpleMode=navigationMode(simpleModePreference,workflowStep);
  const [rolePreset,setRolePreset]=useState<"quick"|"pro"|"packaging"|"field"|"enterprise"|"developer">("pro");
  const [resultDrawer,setResultDrawer]=useState<null|"ai"|"calibration">(null);
  const [tradeEntryTab,setTradeEntryTab]=useState<"gapfill"|"compliance"|"freight">("gapfill");
  const [mobileMenuOpen,setMobileMenuOpen]=useState(false);
  const [commandOpen,setCommandOpen]=useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isCommandShortcut(e)) {
        e.preventDefault();
        if (document.getElementById("cargo-workbench-locale-gate")?.hasAttribute("data-pending")) return;
        setCommandOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const [manualRun,setManualRun]=useState(0);
  const [setupInvalid,setSetupInvalid]=useState(false);
  const [palletRecipePending,setPalletRecipePending]=useState(false);
  const [palletSetupSpec,setPalletSetupSpec]=useState("primary");
  const modePackagingDrafts=useRef<Partial<Record<"pallet-only"|"palletized",{build:PalletBuildOptions;layout?:PreparedPalletLayout}>>>({});
  const [previewRuleDraft,setPreviewRuleDraft]=useState<{rules:LoadingRules;products:ProductInput[]}|null>(null);
  const palletDraftRef=useRef<{value:FloorPalletConfig|undefined;invalid:boolean}|null>(null);
  const rulesDraftRef=useRef<{rules:LoadingRules;products:ProductInput[]}|null>(null);
  const [calculationBudget, setCalculationBudget] = useState(0);
  const [resultBundle, setResultBundle] = useState<PackingResult | null>(null);
  const resultLayoutCache = useRef<{revision:number; plans:Partial<Record<ResultLayout,PackingResult>>}>({revision:-1,plans:{}});
  const [layoutReviews,setLayoutReviews]=useState<Partial<Record<ResultLayout,LayoutStrategyChecks>>>({});
  const [layoutAdoption,setLayoutAdoption]=useState<PackingResult|null>(null);
  const trialCopies=useRef<Partial<Record<ResultLayout,PackingResult>>>({});
  const [inspection,setInspection]=useState<{layout:ResultLayout;plan:PackingResult}|null>(null);
  const [layoutTrial,setLayoutTrial]=useState<ResultLayout|null>(null);
  const [status, setStatus] = useState<CalcStatus>("idle");
  const [notice, setNotice] = useState<{text: WorkbenchNotice; status?: "done" | "error"}>(() => ({text: "参数已就绪"}));
  const setMessage = useCallback((text: WorkbenchNotice, status?: "done" | "error") => setNotice({text, status}), []);
  const [workspaceConfirmation, setWorkspaceConfirmation] = useState<(
    | { kind: "sample" | "restore"; description: string; fileName?: string; apply: () => void }
    | { kind: "tool" | "case"; description: () => string; fileName?: never; input: Pick<IndustryCase, "container" | "products"> & {onePallet?:PalletBuildOptions} }
  ) | null>(null);
  const restoreAttempt = useRef(0);
  const [dirty, setDirty] = useState(false);
  const draftReadBlocked = useRef(false);
  const measuredReviewOnce=useRef<string|null>(null);
  const [isolatedReview,setIsolatedReview]=useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [workbenchReady, setWorkbenchReady] = useState(false);
  useEffect(() => {
    if (hydrated && initialLocaleReady && language === getAppLanguage() && document.documentElement.lang === numberLocale) {
      // Next can replace the prerendered title as it hydrates the workbench.
      document.title = getLanguageMeta(language).title;
      return finishWorkbenchLocaleGate(file=>{
        setParsedManifest(undefined);
        setManifestFile(file);
      },parkManifestWorker,search=>{
        setWorkbenchReady(true);
        if (search) setCommandOpen(true);
      });
    }
  }, [hydrated, initialLocaleReady, language, numberLocale]);
  // A stored language may still be fetching its dictionary. Do not make
  // it compete with a hidden 3D scene or a file picked during startup.
  // Once mounted, keep the scene alive across later dialogs and steps.
  const [spacePreviewStarted, setSpacePreviewStarted] = useState(false);
  useEffect(() => {
    if (spacePreviewStarted || !workbenchReady || manifestFile || commandOpen || workflowStep !== 1) return;
    const frame = requestAnimationFrame(() => setSpacePreviewStarted(true));
    return () => cancelAnimationFrame(frame);
  }, [spacePreviewStarted, workbenchReady, manifestFile, commandOpen, workflowStep]);
  const [restoredLocalDraft,setRestoredLocalDraft] = useState(false);
  const [visibleProducts, setVisibleProducts] = useState<Set<string>>(new Set());
  const [customContainers, setCustomContainers] = useState<ContainerSpec[]>([]);
  const [showContainerSave, setShowContainerSave] = useState(false);
  const [customContainerName, setCustomContainerName] = useState("");
  const [targetVolumePercent, setTargetVolumePercent] = useState(85);
  const [targetWeightPercent, setTargetWeightPercent] = useState(90);
  const [lengthUnit, setLengthUnit] = useState<LengthUnit>("mm");
  const [weightUnit, setWeightUnit] = useState<WeightUnit>("kg");
  const lengthDisplay=useMemo(()=>new Intl.NumberFormat(numberLocale,{useGrouping:false,maximumFractionDigits:lengthUnitPrecision(lengthUnit)}),[numberLocale,lengthUnit]);
  const weightDisplay=useMemo(()=>new Intl.NumberFormat(numberLocale,{useGrouping:false,maximumFractionDigits:weightUnitPrecision(weightUnit)}),[numberLocale,weightUnit]);
  const showLength=(mm:number)=>lengthDisplay.format(fromMillimeters(mm,lengthUnit));
  const showWeight=(kg:number)=>weightDisplay.format(fromKilograms(kg,weightUnit));
  const showDims=(...mm:number[])=>mm.map(showLength).join(" × ")+" "+lengthUnit;
  const globalUnitPreset = ({ "in/lb":"imperial", "ft/lb":"ft_lb", "cm/kg":"cm_kg", "mm/kg":"mm_kg", "m/kg":"m_kg", "m/t":"m_t" } as Record<string,string>)[`${lengthUnit}/${weightUnit}`] ?? "custom";
  const [invalidNumericFields, setInvalidNumericFields] = useState<Set<string>>(new Set());
  const [numericResetVersion, setNumericResetVersion] = useState(0);
  const [isEditingDimensions, setIsEditingDimensions] = useState(false);
  const [pendingDimensionProducts,setPendingDimensionProducts]=useState<Set<string>>(()=>new Set());
  const [hasPendingDimensionChanges, setHasPendingDimensionChanges] = useState(false);
  const [packingProgress, setPackingProgress] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [cameraView, setCameraView] = useState<CameraView>("perspective");
  const [cameraProjection, setCameraProjection] = useState<CameraProjection>("perspective");
  const [storageState, setStorageState] = useState<StorageState>("saved");
  const [productPage, setProductPage] = useState(0);
  const [showProductRules,setShowProductRules]=useState(false);
  const [kitRows,setKitRows]=useState<Set<string>|null>(null);
  const locateFromReviewRef=useRef<((id:string)=>void)|null>(null);
  const [renderPrintViews, setRenderPrintViews] = useState(false);
  const [solverSchedule, setSolverSchedule] = useState<SolverSchedule>("parallel");
  const workersRef = useRef<Partial<Record<PackingStrategy, Worker>>>({});
  const engineeringDocumentsRef=useRef(new Map<string,EngineeringDocument>());
  const getEngineeringDocument=useCallback((key:string)=>engineeringDocumentsRef.current.get(key),[]);
  const receiveEngineeringDocument=useCallback((key:string,doc:EngineeringDocument)=>{engineeringDocumentsRef.current.set(key,doc);},[]);
  const weighingRecordsRef=useRef(new Map<string,WeighingRecords>());
  const getWeighingRecords=useCallback((key:string)=>weighingRecordsRef.current.get(key),[]);
  const receiveWeighingRecords=useCallback((key:string,records:WeighingRecords)=>{weighingRecordsRef.current.set(key,records);},[]);
  const operationRecordsRef=useRef(new Map<string,OperationRecords>());
  const getOperationRecords=useCallback((key:string)=>operationRecordsRef.current.get(key),[]);
  const receiveOperationRecords=useCallback((key:string,records:OperationRecords)=>{operationRecordsRef.current.set(key,records);},[]);
  const fieldRecordsRef=useRef(new Map<string,FieldRecords>());
  const receiveFieldRecords=useCallback((records:FieldRecords)=>{rememberFieldRecords(fieldRecordsRef.current,records,{getItem:key=>localStorage.getItem(key)});},[]);
  const getKnownFieldRecords=useCallback((plan:PackingResult)=>{const id=plan.deliveryIdentity;return id?fieldRecordsRef.current.get(`${id.planId}/${id.revisionId}`):undefined;},[]);
  const workerResultsRef = useRef<Partial<Record<PackingStrategy, PackingResult>>>({});
  const calculationTimeoutRef = useRef<number | null>(null);
  const maximumStartTimerRef = useRef<number | null>(null);
  const dimensionBlurTimerRef = useRef<number | null>(null);
  const pendingDimensionChangesRef = useRef<Map<string, Partial<Record<DimensionField, number>>>>(new Map());
  const activeRequestRef = useRef<string | null>(null);
  const activeRevisionRef = useRef<number | null>(null);
  const inputRevisionRef = useRef(0);
  const requestSequenceRef = useRef(0);
  const strategyRef = useRef<PackingStrategy>(strategy);
  const displayedPlanIdRef = useRef<string | null>(null);
  const packingProgressRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const workspaceInputRef = useRef<HTMLInputElement>(null);
  const result = useMemo(
    () => dirty ? null : selectStrategyResult(resultBundle, strategy),
    [dirty, resultBundle, strategy],
  );

  const terminateActiveWorkers = useCallback(() => {
    Object.values(workersRef.current).forEach((worker) => worker?.terminate());
    workersRef.current = {};
    if (maximumStartTimerRef.current !== null) {
      window.clearTimeout(maximumStartTimerRef.current);
      maximumStartTimerRef.current = null;
    }
    if (calculationTimeoutRef.current !== null) {
      window.clearTimeout(calculationTimeoutRef.current);
      calculationTimeoutRef.current = null;
    }
  }, []);

  const clearActiveCalculation = useCallback(() => {
    terminateActiveWorkers();
    activeRequestRef.current = null;
    activeRevisionRef.current = null;
    workerResultsRef.current = {};
  }, [terminateActiveWorkers]);

  const finishActiveCalculation = useCallback(() => {
    if (maximumStartTimerRef.current !== null) {
      window.clearTimeout(maximumStartTimerRef.current);
      maximumStartTimerRef.current = null;
    }
    if (calculationTimeoutRef.current !== null) {
      window.clearTimeout(calculationTimeoutRef.current);
      calculationTimeoutRef.current = null;
    }
    activeRequestRef.current = null;
    activeRevisionRef.current = null;
    workerResultsRef.current = {};
  }, []);

  const discardObsoleteCalculation = useCallback(() => {
    if (!isObsoleteCalculation(activeRevisionRef.current, inputRevisionRef.current)) return false;
    clearActiveCalculation();
    setIsPlaying(false);
    setStatus("idle");
    setMessage("输入已变化，旧结果已安全丢弃；请按最新参数重新计算。");
    return true;
  }, [clearActiveCalculation, setStatus, setMessage]);

  const presentPlan = useCallback((plan: PackingResult) => {
    if (displayedPlanIdRef.current === plan.id) return;
    displayedPlanIdRef.current = plan.id;
    setVisibleProducts(new Set(plan.summaries.map((item) => item.productId)));
    setPackingProgress(plan.placements.length);
    setIsPlaying(false);
    setCameraView("perspective");
    setCameraProjection("perspective");
  }, [setVisibleProducts, setPackingProgress, setCameraView]);

  const acceptResult = useCallback((nextResult: PackingResult) => {
    if (discardObsoleteCalculation()) {
      return;
    }
    const acceptedPlan = selectStrategyResult(nextResult, strategyRef.current) ?? nextResult;
    setResultBundle(nextResult);
    presentPlan(acceptedPlan);
    setStatus(acceptedPlan.validation.valid ? "done" : "error");
    setDirty(false);
    finishActiveCalculation();
    setMessage(!acceptedPlan.validation.valid ? {code:"invalid",detail:acceptedPlan.validation.errors[0]} :
      {code:acceptedPlan.metrics.loadedCount===0?"empty":"valid"});
  }, [discardObsoleteCalculation, finishActiveCalculation, presentPlan, setResultBundle, setStatus, setDirty, setMessage]);

  useEffect(() => {
    let cancelled = false;
    const hydrate = async () => {
      try {
        if(window.location.hash===MEASURED_REVIEW_HASH){
          // A review tab never reads or writes the original workspace, even on
          // stale links, failed restores, reload or the pagehide autosave path.
          draftReadBlocked.current=true;
          setIsolatedReview(true);
          try {measuredReviewOnce.current=consumeMeasuredReview(window.sessionStorage);}
          catch {measuredReviewOnce.current=null;}
          // Hydration can finish before the stored language has loaded.
          if(!measuredReviewOnce.current)setMessage({reviewFailure:"expired"},"error");
          return;
        }
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) {
          const data = JSON.parse(saved) as {
            workflow?: LoadingWorkflow;
            palletBuild?: PalletBuildOptions;
            preparedPalletLayout?: unknown;
            palletLayerTemplates?: unknown;
            floorPallets?: FloorPalletConfig;
            loadingRules?: LoadingRules;
            mode?: PackingMode;
            strategy?: PackingStrategy;
            practicalTargetPercent?: number;
            container?: ContainerSpec;
            clearance?: number;
            cartonExpansionPercent?: number;
            products?: ProductInput[];
            customContainers?: ContainerSpec[];
            targetVolumePercent?: number;
            targetWeightPercent?: number;
            lengthUnit?: LengthUnit;
            weightUnit?: WeightUnit;
          };
          if (data.products?.some(product => product?.shippingMark?.artwork)) {
            try {
              await prepareBarcodeEncoder();
            } catch {
              // Keep the original local draft intact if a lazy request failed.
              if (!cancelled) {
                draftReadBlocked.current = true;
                setStorageState("error");
                setMessage("本机草稿读取失败，已使用示例数据");
              }
              return;
            }
            if (cancelled) return;
          }
          setLoadingWorkflow(parseLoadingWorkflow(data.workflow, data.mode));
          if (data.palletLayerTemplates) setPalletLayerTemplates(parsePalletLayerTemplates(data.palletLayerTemplates));
          if (data.palletBuild) setPalletBuild(parsePalletBuild(data.palletBuild,true));
          setPreparedPalletLayout(parsePreparedPalletLayout(data.preparedPalletLayout));
          if (data.floorPallets) setFloorPallets(parseFloorPalletConfig(data.floorPallets));
          if (data.loadingRules) setLoadingRules(parseLoadingRules(data.loadingRules));
          if (data.workflow==="palletized"||data.workflow==="pallet-only") setMode("mixed");
          else if (data.mode === "single" || data.mode === "mixed") setMode(data.mode);
          if (data.strategy === "practical" || data.strategy === "maximum") setStrategy(data.strategy);
          if (typeof data.practicalTargetPercent === "number") {
            setPracticalTargetPercent(clampNumber(data.practicalTargetPercent, DEFAULT_PRACTICAL_TARGET * 100, 50, 95));
          }
          if (data.container) setContainer(normalizeContainerDraft(data.container, CONTAINER_PRESETS[2]));
          if (isCartonExpansionPercent(data.cartonExpansionPercent)) setCartonExpansionPercent(data.cartonExpansionPercent);
          if (typeof data.clearance === "number") setClearance(clampNumber(data.clearance, 10, 0, 50));
          if (Array.isArray(data.products) && data.products.length) {
            setProducts(normalizeProductList(data.products));
          }
          if (Array.isArray(data.customContainers)) {
            setCustomContainers(data.customContainers.slice(0, 100).map((item, index) =>
              normalizeContainerDraft(item, { ...CONTAINER_PRESETS[2], id: `custom-restored-${index}`, name: tt`自定义柜型 ${index + 1}` }),
            ));
          }
          if (typeof data.targetVolumePercent === "number") setTargetVolumePercent(clampInteger(data.targetVolumePercent, 85, 1, 100));
          if (typeof data.targetWeightPercent === "number") setTargetWeightPercent(clampInteger(data.targetWeightPercent, 90, 1, 100));
          if (isLengthUnit(data.lengthUnit)) setLengthUnit(data.lengthUnit);
          if (isWeightUnit(data.weightUnit)) setWeightUnit(data.weightUnit);
          setRestoredLocalDraft(true);
          setMessage("已恢复本机草稿");
        }
      } catch {
        setMessage("本机草稿读取失败，已使用示例数据");
      } finally {
        if (!cancelled) setHydrated(true);
      }
    };
    const timer = window.setTimeout(() => { void hydrate(); }, 0);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [setMessage]);

  const lastSavedDraftRef = useRef<Partial<WorkspaceInputs> & { cartonExpansionPercent?: number }>({});
  const persistDraft = useCallback((patch: Partial<WorkspaceInputs> = {}) => {
    if (!hydrated || draftReadBlocked.current) return;
    try {
      const snapshot = { palletLayerTemplates, workflow, palletBuild, preparedPalletLayout, floorPallets, loadingRules, mode, strategy, practicalTargetPercent, container, clearance, cartonExpansionPercent, products, customContainers, targetVolumePercent, targetWeightPercent, lengthUnit, weightUnit, ...patch };
      lastSavedDraftRef.current = snapshot;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
      setStorageState("saved");
    } catch {
      setStorageState("error");
      setMessage("本机草稿保存失败：浏览器存储不可用或空间不足");
    }
  }, [palletLayerTemplates,workflow,palletBuild,preparedPalletLayout,floorPallets,loadingRules, clearance, cartonExpansionPercent, container, customContainers, hydrated, lengthUnit, mode, practicalTargetPercent, products, strategy, targetVolumePercent, targetWeightPercent, weightUnit, setMessage]);

  useEffect(() => {
    if (!hydrated) return;
    lastSavedDraftRef.current = { palletLayerTemplates, workflow, palletBuild, preparedPalletLayout, floorPallets, loadingRules, mode, strategy, practicalTargetPercent, container, clearance, cartonExpansionPercent, products, customContainers, targetVolumePercent, targetWeightPercent, lengthUnit, weightUnit };
    const saveTimer = window.setTimeout(() => persistDraft(), STORAGE_SAVE_DELAY_MS);
    const saveBeforeLeaving = () => persistDraft(lastSavedDraftRef.current);
    window.addEventListener("pagehide", saveBeforeLeaving);
    return () => { window.clearTimeout(saveTimer); window.removeEventListener("pagehide", saveBeforeLeaving); };
  }, [palletLayerTemplates,hydrated, persistDraft, workflow, palletBuild, preparedPalletLayout, floorPallets, loadingRules, mode, strategy, practicalTargetPercent, container, clearance, cartonExpansionPercent, products, customContainers, targetVolumePercent, targetWeightPercent, lengthUnit, weightUnit]);

  useEffect(() => () => {
    terminateActiveWorkers();
    if (dimensionBlurTimerRef.current !== null) window.clearTimeout(dimensionBlurTimerRef.current);
  }, [terminateActiveWorkers]);

  useEffect(() => {
    const preparePrint = () => flushSync(() => setRenderPrintViews(true));
    const finishPrint = () => setRenderPrintViews(false);
    window.addEventListener("beforeprint", preparePrint);
    window.addEventListener("afterprint", finishPrint);
    return () => {
      window.removeEventListener("beforeprint", preparePrint);
      window.removeEventListener("afterprint", finishPrint);
    };
  }, []);

  useEffect(() => {
    packingProgressRef.current = packingProgress;
  }, [packingProgress]);

  useEffect(() => {
    strategyRef.current = strategy;
  }, [strategy]);

  useEffect(() => {
    if (!isPlaying || !result?.placements.length) return;
    const total = result.placements.length;
    const pb = buildPalletPlaybackSteps(result);
    if (pb.isPalletMode && pb.steps.length > 0) {
      const intervalMs = Math.max(180, Math.round(640 / Math.max(1, playbackSpeed)));
      const timer = window.setInterval(() => {
        const curStep = palletStepIndexForCount(pb, packingProgressRef.current);
        const nextStep = Math.min(pb.steps.length, curStep + 1);
        const nextCount = nextStep > 0 ? pb.steps[nextStep - 1].visibleCount : 0;
        packingProgressRef.current = nextCount;
        setPackingProgress(nextCount);
        if (nextStep >= pb.steps.length || nextCount >= total) {
          window.clearInterval(timer);
          setIsPlaying(false);
        }
      }, intervalMs);
      return () => window.clearInterval(timer);
    }
    const step = Math.max(1, Math.ceil(total / 120)) * playbackSpeed;
    const timer = window.setInterval(() => {
      const next = Math.min(total, packingProgressRef.current + step);
      packingProgressRef.current = next;
      setPackingProgress(next);
      if (next >= total) {
        window.clearInterval(timer);
        setIsPlaying(false);
      }
    }, 120);
    return () => window.clearInterval(timer);
  }, [isPlaying, playbackSpeed, result]);

  const markDirty = useCallback(() => {
    inputRevisionRef.current += 1;
    resultLayoutCache.current={revision:inputRevisionRef.current,plans:{}};
    trialCopies.current={};setInspection(null);setLayoutReviews({});
    setLayoutAdoption(null);
    setLayoutTrial(null);
    displayedPlanIdRef.current = null;
    setDirty(true);
    setIsPlaying(false);
    if (status === "working") {
      clearActiveCalculation();
      setStatus("idle");
      setMessage("输入已修改；旧计算已立即取消，正在准备最新参数重算");
    }
    else if (status === "done") setMessage("输入已修改；数量、三视图和 3D 正在实时同步");
    else if (status === "error") {
      setStatus("idle");
      setMessage("输入已修改；正在按最新有效参数重新计算");
    } else setMessage("参数已更新；正在准备实时计算");
    if (!autoCalculate || workflowStep !== 7) setMessage("输入已修改；完成货物与装载配置后，再统一计算方案。");
  }, [autoCalculate, clearActiveCalculation, status, workflowStep, setDirty, setStatus, setMessage]);

  const setNumericFieldValidity = useCallback((fieldKey: string, valid: boolean) => {
    setInvalidNumericFields((current) => {
      const hasField = current.has(fieldKey);
      if ((valid && !hasField) || (!valid && hasField)) return current;
      const next = new Set(current);
      if (valid) next.delete(fieldKey);
      else next.add(fieldKey);
      return next;
    });
    if (!valid) markDirty();
  }, [markDirty]);

  const setShoulderValidity = useCallback((valid: boolean) => {
    setNumericFieldValidity("container:shoulder",valid);
  },[setNumericFieldValidity]);

  const clearNumericDraftErrors = useCallback(() => {
    setInvalidNumericFields(new Set());
    setNumericResetVersion((current) => current + 1);
    pendingDimensionChangesRef.current.clear();
    setPendingDimensionProducts(current=>current.size?new Set():current);
    setHasPendingDimensionChanges(false);
    setIsEditingDimensions(false);
    if (dimensionBlurTimerRef.current !== null) {
      window.clearTimeout(dimensionBlurTimerRef.current);
      dimensionBlurTimerRef.current = null;
    }
  }, []);

  const switchStrategy = (nextStrategy: PackingStrategy) => {
    if (layoutTrial || strategy === nextStrategy) return;
    if(resultBundle && layoutAdoption===resultBundle &&
      !layoutReviews[loadingRules.layout]?.[nextStrategy]?.ok){
      setMessage("该算法在当前布局下未通过筛查，已保留当前方案。");
      return;
    }
    const cachedPlan = !dirty ? resultBundle?.strategyPlans?.[nextStrategy] : undefined;
    strategyRef.current = nextStrategy;
    setStrategy(nextStrategy);
    if (!cachedPlan) {
      if (result && workflowStep === 7 && status !== "working") {
        recalculatePlan();
        return;
      }
      setMessage(status === "working" ? "算法视图已切换；新快照完成后会自动显示对应方案" : "正在等待当前参数的双算法快照");
      return;
    }
    presentPlan(cachedPlan);
    setStatus(cachedPlan.validation.valid ? "done" : "error");
    setMessage(cachedPlan.validation.valid?strategyNoticeOf(cachedPlan):{code:"invalid",detail:cachedPlan.validation.errors[0]});
  };

  // Edit nominal sizes only. Solver, review and scene consumers share physical sizes.
  const nominalProducts = useMemo(() => selectProductsForMode(products, mode), [mode, products]);
  const enteredProducts = useMemo(() => cartonsForCalculation(nominalProducts, cartonExpansionPercent), [nominalProducts, cartonExpansionPercent]);
  const backupRows = useMemo(() => cartonBackupRows(products, cartonExpansionPercent), [products, cartonExpansionPercent]);
  const changeCartonExpansion = (percent: number) => {
    if (percent === cartonExpansionPercent) return;
    setCartonExpansionPercent(percent);
    // Prepared positions, including suspended workflow drafts, refer to the old geometry.
    setPreparedPalletLayout(undefined);
    for (const saved of Object.values(modePackagingDrafts.current)) if (saved) saved.layout = undefined;
    markDirty();
  };
  const expandedOrder = hasCartonRates(nominalProducts, cartonExpansionPercent);
  const expansionControls = <CartonExpansion products={nominalProducts} unit={lengthUnit} value={cartonExpansionPercent}
    onAxisChange={(id, axisPercent) => {
      setPreparedPalletLayout(undefined);
      for (const saved of Object.values(modePackagingDrafts.current)) if (saved) saved.layout = undefined;
      setProducts(rows => rows.map(p => p.id === id ? { ...p, dimensionAllowance: { ...(p.dimensionAllowance ?? defaultAllowance()), axisPercent } } : p));
      markDirty();
    }}
    onChange={changeCartonExpansion} resetToken={numericResetVersion} locked={hasManualPreparation}
    invalid={invalidNumericFields.has("carton-expansion")} onValidity={valid => setNumericFieldValidity("carton-expansion", valid)} />;
  const canAutoQuantities = mode === "mixed" && (workflow === "direct" || workflow === "palletized");
  const hasAutoQuantities = enteredProducts.some(p => p.autoQuantity);
  const specifiedProducts = useMemo(() => resolveKitQuantities(enteredProducts), [enteredProducts]);
  const autoGroups = useMemo(() => automaticGroups(specifiedProducts), [specifiedProducts]);
  const autoSetCodes = useMemo(() => new Set(autoGroups.map(group => group[0].setCode?.trim()).filter(Boolean)), [autoGroups]);
  const activeProducts = useMemo(
    () => canAutoQuantities && hasAutoQuantities && result
      ? resolvePlacedQuantities(enteredProducts, placedQuantities(result.placements))
      : enteredProducts,
    [canAutoQuantities, enteredProducts, hasAutoQuantities, result],
  );
  const cargoFitWarnings = <CargoSpaceWarnings products={activeProducts} container={container} clearance={clearance} palletBuild={workflow==="pallet-only"||workflow==="palletized"?palletBuild:undefined} includeVehicleCheck={workflow!=="pallet-only"}/>;
  const [reviewPick,setReviewPick]=useState<{planId:string;fingerprint:string;pick:ReviewPick}|null>(null);
  // A peer progress message can replace the envelope without changing this selected snapshot.
  const reviewSource=result?.strategyPlans?.[result.strategy]??result;
  const resultAudit = useMemo(() => reviewSource ? auditPackingResult(reviewSource, activeProducts) : null, [reviewSource, activeProducts]);
  const centerOfGravityReport = useMemo(()=>result?computeCenterOfGravity(result):null,[result]);
  const queuedLocate=useRef<{fingerprint:string;id:string}|null>(null);
  const [reviewEvidenceByFingerprint, setReviewEvidenceByFingerprint] = useState<Record<string, PlanReviewEvidence>>({});
  const currentPlanFingerprint = useMemo(() => computePlanFingerprint(result), [result]);
  const attachSceneLocate=useCallback((locate:((id:string)=>void)|null)=>{
    locateFromReviewRef.current=locate;
    if(!locate)return;
    const pending=queuedLocate.current;
    queuedLocate.current=null;
    if(pending && pending.fingerprint===currentPlanFingerprint)locate(pending.id);
  },[currentPlanFingerprint]);
  const requestSceneLocate=(id:string)=>{
    if(locateFromReviewRef.current){queuedLocate.current=null;locateFromReviewRef.current(id);}
    else if(currentPlanFingerprint){queuedLocate.current={fingerprint:currentPlanFingerprint,id};}
  };
  const activeReviewEvidence = currentPlanFingerprint ? reviewEvidenceByFingerprint[currentPlanFingerprint] : undefined;
  const {report:planReview,pending:reviewPending,failed:reviewUnavailable}=usePlanReview(reviewSource,activeProducts,resultAudit,activeReviewEvidence);
  const demoOrder=isDemoOrder(nominalProducts);
  const exampleOrder=demoOrder||activeProducts.length===SAMPLE_PRODUCTS.length&&activeProducts.every((p,i)=>{
    const sample=SAMPLE_PRODUCTS[i];
    return p.sku===sample.sku&&p.length===sample.length&&p.width===sample.width&&p.height===sample.height&&p.quantity===sample.quantity&&p.weight===sample.weight;
  });
  const setInputSummaries = useMemo(() => summarizeSetInputs(specifiedProducts), [specifiedProducts]);
  const skuCounts=useMemo(()=>{const map=new Map<string,number>();for(const p of activeProducts)map.set(p.sku,(map.get(p.sku)??0)+1);return map;},[activeProducts]);
  const singleSetSummary = mode === "single" ? setInputSummaries[0] : undefined;
  const isSingleProductSet = Boolean(singleSetSummary);
  const inputVolume = useMemo(
    () => activeProducts.reduce(
      (sum, item) => sum + item.length * item.width * item.height * (
        mode === "single" ? isSingleProductSet ? normalizedUnitsPerSet(item) : 1 : item.quantity
      ),
      0,
    ) / 1_000_000_000,
    [activeProducts, isSingleProductSet, mode],
  );
  const inputWeight = useMemo(
    () => activeProducts.reduce(
      (sum, item) => sum + item.weight * (
        mode === "single" ? isSingleProductSet ? normalizedUnitsPerSet(item) : 1 : item.quantity
      ),
      0,
    ),
    [activeProducts, isSingleProductSet, mode],
  );

  const reversePlan = useMemo(
    () => calculateReverseCounts(
      { floorPallets, mode, strategy: "practical", practicalTargetUtilization: practicalTargetPercent / 100, container, clearance, products: activeProducts },
      targetVolumePercent / 100,
      targetWeightPercent / 100,
    ),
    [floorPallets, activeProducts, clearance, container, mode, practicalTargetPercent, targetVolumePercent, targetWeightPercent],
  );
  const resultDisplayUnit = result?.mode === "single" && result.setSummaries.length ? "set" : "carton";
  const resultLoadedDisplay = resultDisplayQuantity(result);
  const resultPlanLimitDisplay = result?.singleCartonLimit !== undefined
    ? resultDisplayUnit === "set"
      ? Math.floor(result.singleCartonLimit / (result.setSummaries[0]?.cartonsPerSet ?? 1))
      : result.singleCartonLimit
    : null;
  const progressSummary = useMemo(
    () => result ? summarizePackingProgress(result, packingProgress) : null,
    [packingProgress, result],
  );
  const palletPlayback = useMemo(
    () => result ? buildPalletPlaybackSteps(result) : { isPalletMode: false, steps: [], totalPallets: 0 },
    [result],
  );
  const timelineProgress=playbackSlider(palletPlayback,packingProgress,result?.placements.length??0);
  const currentPalletStepIndex = useMemo(
    () => palletStepIndexForCount(palletPlayback, packingProgress),
    [palletPlayback, packingProgress],
  );
  const currentPalletStep = currentPalletStepIndex > 0 ? palletPlayback.steps[currentPalletStepIndex - 1] : undefined;
  const loadedPalletsCount = useMemo(
    () => palletPlayback.isPalletMode
      ? palletPlayback.steps.slice(0, currentPalletStepIndex).filter((s) => s.kind === "pallet").length
      : 0,
    [palletPlayback, currentPalletStepIndex],
  );
  const cachedPracticalPlan = !dirty ? resultBundle?.strategyPlans?.practical : undefined;
  const cachedMaximumPlan = !dirty ? resultBundle?.strategyPlans?.maximum : undefined;
  const strategyLabel = (target: PackingStrategy, cached?: PackingResult) => {
    const plan = cached ?? (result?.strategy === target ? result : null);
    if (plan) return calculationStrategyLabel(plan.metrics.loadedCount,
      plan.mode==="single"?plan.setSummaries[0]?.loadedSets:undefined,language);
    return result && status !== "working" ? tr("需重新计算", "Recalculate") : tr("等待计算");
  };
  const practicalPredictionDisplay = cachedPracticalPlan
    ? cachedPracticalPlan.mode === "single" && cachedPracticalPlan.setSummaries.length
      ? cachedPracticalPlan.setSummaries[0].loadedSets
      : cachedPracticalPlan.metrics.loadedCount
    : mode === "single" ? reversePlan.recommendedDisplay : null;
  const maximumPredictionDisplay = cachedMaximumPlan
    ? cachedMaximumPlan.mode === "single" && cachedMaximumPlan.setSummaries.length
      ? cachedMaximumPlan.setSummaries[0].loadedSets
      : cachedMaximumPlan.metrics.loadedCount
    : null;
  const selectedPredictionDisplay = strategy === "practical" ? practicalPredictionDisplay : maximumPredictionDisplay;
  const selectedCachedPlan = strategy === "practical" ? cachedPracticalPlan : cachedMaximumPlan;
  const selectedFeasibleRecommendation = feasibleRecommendation(reversePlan, selectedCachedPlan);
  const selectedPlanCartons = selectedCachedPlan?.metrics.loadedCount ?? selectedFeasibleRecommendation.totalCartons;
  const theoreticalGainDisplay = practicalPredictionDisplay !== null && maximumPredictionDisplay !== null
    ? maximumPredictionDisplay - practicalPredictionDisplay
    : null;
  const usesPracticalLowerBound = !!cachedMaximumPlan?.strategyComparison?.maximumUsesPracticalLowerBound;
  const maximumSharesPositions=useMemo(()=>!!cachedPracticalPlan?.placements.length&&!!cachedMaximumPlan&&
    samePhysicalSlots(cachedPracticalPlan,cachedMaximumPlan),[cachedPracticalPlan,cachedMaximumPlan]);
  const maximumIsDiagnostic = practicalPredictionDisplay !== null && maximumPredictionDisplay !== null &&
    maximumPredictionDisplay < practicalPredictionDisplay;
  const maximumResultTitle = maximumIsDiagnostic ? tr("高密度试算 · 未达标", "High-density trial · underperformed")
    : usesPracticalLowerBound ? tr("高密度参考 · 沿用现场方案", "High-density reference · practical layout")
    : maximumSharesPositions ? tr("高密度参考 · 箱位相同", "High-density reference · same positions")
    : tr("高密度参考");
  const comparisonNeedsSkuReview = !!result?.strategyComparison && result.strategyComparison.maximum.displayQuantity < result.strategyComparison.practical.displayQuantity;
  const resultPlanningDelta = result && result.mode === "single"
    ? resultLoadedDisplay - selectedFeasibleRecommendation.displayQuantity
    : 0;
  const selectedPredictionQuantities = mode === "single" && reversePlan.displayUnit === "set"
    ? activeProducts.map((item) => ({
        productId: item.id,
        sku: item.sku,
        suggestedQuantity: selectedFeasibleRecommendation.displayQuantity * normalizedUnitsPerSet(item),
      }))
    : mode !== "mixed" && selectedCachedPlan
      ? selectedCachedPlan.summaries.map((item) => ({ productId: item.productId, sku: item.sku, suggestedQuantity: item.loaded }))
      : reversePlan.quantities;

  const containerChoices = useMemo(() => [...TRANSPORT_PRESETS, ...customContainers], [customContainers]);
  const hasKnownContainer = containerChoices.some((item) => item.id === container.id);

  const updateContainer = (field: keyof ContainerSpec, value: number) => {
    setContainer(current=>{
      const next={...current,[field]:value};
      const match=containerChoices.find(p=>(["length","width","height","doorWidth","doorHeight","maxWeight"] as const).every(k=>p[k]===next[k]) && (p.loadingAccess??"rear")===(next.loadingAccess??"rear") && (p.baseHeight??0)===(next.baseHeight??0));
      return {...next,id:match?.id??"custom-draft",name:match?.name??tr("自定义柜型（未保存）")};
    });
    markDirty();
  };

  const selectPreset = (id: string) => {
    const preset = containerChoices.find((item) => item.id === id);
    if (!preset) return;
    clearNumericDraftErrors();
    setContainer({ ...preset });
    setPracticalTargetPercent(recommendedPracticalTarget(preset) * 100);
    markDirty();
  };

  const saveCustomContainer = () => {
    const name = customContainerName.trim();
    if (!name) {
      setStatus("error");
      setMessage("请先填写自定义柜型名称。");
      return;
    }
    const containerError = workflow === "pallet-only" ? null : validateContainerInput(container, clearance);
    if (containerError) {
      setStatus("error");
      setMessage(tt`无法保存柜型：${containerError}`);
      return;
    }
    if (customContainers.length >= 100) {
      setStatus("error");
      setMessage("本机最多保存 100 个自定义柜型，请先删除不再使用的柜型。");
      return;
    }
    const saved: ContainerSpec = { ...container, id: `custom-${Date.now()}`, name: name.slice(0, 120) };
    setCustomContainers((current) => [...current, saved]);
    setContainer(saved);
    setShowContainerSave(false);
    setCustomContainerName("");
    markDirty();
    setStatus("idle");
    setMessage(tt`已将“${name}”保存到本机柜型列表`);
  };

  const removeSelectedCustomContainer = () => {
    if (!container.id.startsWith("custom-") || container.id === "custom-draft") return;
    if (!window.confirm(tt`确认删除本机柜型“${container.name}”吗？`)) return;
    setCustomContainers((current) => current.filter((item) => item.id !== container.id));
    setContainer({ ...CONTAINER_PRESETS[2] });
    setPracticalTargetPercent(recommendedPracticalTarget(CONTAINER_PRESETS[2]) * 100);
    markDirty();
    setMessage("自定义柜型已删除，已切换到 40HQ 高柜");
  };

  const updateProduct = (id: string, field: keyof ProductInput, value: string | number | boolean) => {
    setProducts((current) =>
      current.map((product) => {
        if (product.id !== id) return product;
        let nextValue: string | number | boolean = value;
        if (typeof value === "string") {
          if (["length", "width", "height", "weight"].includes(field)) {
            nextValue = clampNumber(value, 0, 0);
          } else if (field === "quantity") {
            nextValue = clampInteger(value, 0, 0, MAX_WORKSPACE_LINE_CARTONS);
          } else if (field === "priority") {
            nextValue = clampInteger(value, 50, 0, 100);
          } else if (field === "maxStackLayers") {
            nextValue = clampInteger(value, 0, 0, 99);
          } else if (field === "unitsPerSet") {
            nextValue = clampInteger(value, 1, 1, 99);
          } else if (field === "sku") {
            nextValue = value.slice(0, 80);
          } else if (field === "name") {
            nextValue = value.slice(0, 200);
          } else if (field === "setCode") {
            nextValue = value.slice(0, 80);
          }
        }
        const updated = field === "setCode" ? withSetCode(product, String(nextValue)) : { ...product, [field]: nextValue };
        if (field === "quantity") return { ...updated, autoQuantity: undefined };
        return ["length", "width", "height"].includes(field)
          ? { ...updated, declaredVolumeCbm: roundedCartonVolumeCbm(updated) }
          : updated;
      }),
    );
    markDirty();
  };

  const updateAutomaticQuantity = (id: string) => {
    setProducts(current => current.map(p => p.id === id ? { ...p, quantity: 0, autoQuantity: true } : p));
    markDirty();
  };

  const quantityInput = (product: ProductInput, label: string) => <NumericInput
    showError resetToken={numericResetVersion} ariaLabel={label} value={product.quantity}
    integer max={MAX_WORKSPACE_LINE_CARTONS} empty={product.autoQuantity === true}
    placeholder={canAutoQuantities ? tr("自动", "Auto") : undefined}
    onEmpty={canAutoQuantities ? () => updateAutomaticQuantity(product.id) : undefined}
    onValueChange={value => updateProduct(product.id, "quantity", value)}
    onValidityChange={valid => setNumericFieldValidity(`product:${product.id}:quantity`, valid)}
  />;

  const duplicateOrderRow = (id: string) => {
    if (hasPendingDimensionChanges || invalidNumericFields.size) return;
    try {
      const rows = copyOrderRows(inheritOrderDelivery(products,result?.delivery),id);
      if (rows.length>MAX_CSV_ROWS) throw Error(tr("订单行超过上限","Order-line limit exceeded"));
      setProducts(rows);
      setMode("mixed");
      if(workflow==="single-capacity")setLoadingWorkflow("direct");
      setProductPage(Math.floor((rows.length-1)/PRODUCT_PAGE_SIZE));
      setActiveOrderLine(null);
      markDirty();
    } catch(e) {
      setMessage(String(e instanceof Error?e.message:e));
    }
  };

  const beginDimensionEditTransaction = useCallback(() => {
    if (pendingDimensionChangesRef.current.size === 0) {
      // A running worker still represents the previously committed dimensions.
      // Stop it once, then keep that last verified plan visible while the user
      // moves through every length/width/height field.
      inputRevisionRef.current += 1;
      clearActiveCalculation();
      setStatus((current) => current === "working" ? "idle" : current);
      setIsPlaying(false);
    }
    setHasPendingDimensionChanges(true);
    setMessage("尺寸录入中；完成所有长、宽、高并离开尺寸输入区后，统一提交完整箱规");
  }, [clearActiveCalculation, setStatus, setMessage]);

  const stageProductDimension = useCallback((id: string, field: DimensionField, value: number) => {
    beginDimensionEditTransaction();
    const current = pendingDimensionChangesRef.current.get(id) ?? {};
    pendingDimensionChangesRef.current.set(id, { ...current, [field]: value });
    setPendingDimensionProducts(ids=>ids.has(id)?ids:new Set([...ids,id]));
  }, [beginDimensionEditTransaction]);

  const setDimensionFieldValidity = useCallback((id: string, field: DimensionField, valid: boolean) => {
    const fieldKey = `product:${id}:${field}`;
    setInvalidNumericFields((current) => {
      const hasField = current.has(fieldKey);
      if ((valid && !hasField) || (!valid && hasField)) return current;
      const next = new Set(current);
      if (valid) next.delete(fieldKey);
      else next.add(fieldKey);
      return next;
    });
    if (!valid) {
      beginDimensionEditTransaction();
      if (!pendingDimensionChangesRef.current.has(id)) pendingDimensionChangesRef.current.set(id, {});
    }
  }, [beginDimensionEditTransaction]);

  const commitPendingDimensions = useCallback(() => {
    const pending = new Map(pendingDimensionChangesRef.current);
    pendingDimensionChangesRef.current.clear();
    setPendingDimensionProducts(current=>current.size?new Set():current);
    setHasPendingDimensionChanges(false);
    setIsEditingDimensions(false);
    if (!pending.size) return;

    setProducts((current) => current.map((product) => {
      const dimensions = pending.get(product.id);
      if (!dimensions || !Object.keys(dimensions).length) return product;
      const updated = { ...product, ...dimensions };
      return { ...updated, declaredVolumeCbm: roundedCartonVolumeCbm(updated) };
    }));
    markDirty();
    setMessage({source:"箱规尺寸已更新。",english:"Carton dimensions updated."});
  }, [markDirty, setMessage]);

  const applyGlobalUnitPreset = useCallback((preset: string) => {
    if (invalidNumericFields.size) { setMessage("请先完成数字输入，再切换单位。"); return; }
    commitPendingDimensions();clearNumericDraftErrors();
    if (preset === "imperial") { setLengthUnit("in"); setWeightUnit("lb"); }
    else if (preset === "ft_lb") { setLengthUnit("ft"); setWeightUnit("lb"); }
    else if (preset === "m_kg" || preset === "m_t") { setLengthUnit("m"); setWeightUnit(preset==="m_t"?"t":"kg"); }
    else if (preset === "cm_kg") { setLengthUnit("cm"); setWeightUnit("kg"); }
    else { setLengthUnit("mm"); setWeightUnit("kg"); }
  }, [invalidNumericFields, setMessage, commitPendingDimensions, clearNumericDraftErrors]);

  const handleDimensionFocusChange = useCallback((focused: boolean) => {
    if (dimensionBlurTimerRef.current !== null) {
      window.clearTimeout(dimensionBlurTimerRef.current);
      dimensionBlurTimerRef.current = null;
    }
    if (focused) {
      setIsEditingDimensions(true);
      return;
    }
    // Blur fires before the next input's focus event. Deferring one task keeps
    // tabbing/clicking across products and all three dimensions in one edit session.
    dimensionBlurTimerRef.current = window.setTimeout(() => {
      dimensionBlurTimerRef.current = null;
      commitPendingDimensions();
    }, 0);
  }, [commitPendingDimensions]);

  const addProduct = () => {
    if(hasPendingDimensionChanges||invalidNumericFields.size)return;
    setProductPage(Math.floor(activeProducts.length/PRODUCT_PAGE_SIZE));
    setProducts(current => [...current, { ...createProduct(current.length), ...(canAutoQuantities && (workflow==="direct" || !hasAutoQuantities) ? { quantity: 0, autoQuantity: true } : {}) }]);
    markDirty();
  };

  const addCartonSet = (cartonCount: number) => {
    clearNumericDraftErrors();
    const safeCount = Math.min(20, Math.max(2, Math.floor(cartonCount)));
    setProducts((current) => {
      const existing = mode === "single" ? [] : current;
      const setCode = nextSetCode(existing, safeCount);
      const components = Array.from({ length: safeCount }, (_, componentIndex) =>
        ({ ...createSetComponent(existing.length + componentIndex, setCode, componentIndex, safeCount),
          ...(canAutoQuantities && (workflow==="direct" || !hasAutoQuantities) ? { quantity: 0, autoQuantity: true } : {}) }),
      );
      return mode === "single" ? components : [...existing, ...components];
    });
    setResultBundle(null);
    markDirty();
    setStatus("idle");
    setMessage(mode === "single"
      ? tt`已将当前单品设为 1 套 ${safeCount} 箱；请逐箱填写参数，系统会自动计算最大完整套数。`
      : tr("已新增 1 套 {0} 箱结构；请逐箱填写尺寸和重量。", "Added a {0}-carton kit. Enter each carton’s dimensions and weight.", [safeCount]));
  };

  const addComponentToSet = (code: string) => {
    setProducts((current) => {
      const members = current.filter((product) => product.setCode?.trim() === code);
      const completeSets = summarizeSetInputs(members)[0]?.completeSets || 100;
      const component = createSetComponent(current.length, code, members.length, members.length + 1);
      const automatic = canAutoQuantities && members.length > 0 && members.every(p => p.autoQuantity);
      return [...current, { ...component, quantity: automatic ? 0 : Math.max(1, completeSets), autoQuantity: automatic || undefined }];
    });
    markDirty();
    setMessage(tt`已向套装 ${code} 增加一个箱型；套装箱数不设 5 箱上限。`);
  };

  const alignSet = (code: string) => {
    const summary = setInputSummaries.find((item) => item.setCode === code);
    setProducts((current) => alignSetQuantities(current, code));
    clearNumericDraftErrors();
    markDirty();
    setMessage(tt`套装 ${code} 已安全向下对齐为 ${summary?.completeSets ?? 0} 个完整套，未擅自增加订单数量。`);
  };

  const ungroupSet = (code: string) => {
    clearNumericDraftErrors();
    setProducts((current) => {
      if (mode === "single") {
        const first = current.find((product) => product.setCode?.trim() === code);
        return first ? [{ ...first, setCode: "", unitsPerSet: 1 }] : current;
      }
      return current.map((product) =>
        product.setCode?.trim() === code ? { ...product, setCode: "", unitsPerSet: 1 } : product,
      );
    });
    markDirty();
    setMessage(mode === "single"
      ? tt`已将 ${code} 恢复为单箱产品。`
      : tt`已取消 ${code} 的成套约束，相关 SKU 将按散箱计算。`);
  };

  const groupSelectedKit = () => {
    const selected=activeProducts.filter(p=>kitRows?.has(p.id));
    if(selected.length<2||hasPendingDimensionChanges||invalidNumericFields.size)return;
    const selectedCodes=new Set(selected.flatMap(p=>p.setCode?.trim()?[p.setCode.trim()]:[]));
    if(activeProducts.some(p=>!kitRows?.has(p.id)&&selectedCodes.has(p.setCode?.trim()??""))){
      setMessage({source:"请选中原套装的所有箱型，再合并。",english:"Select every carton type in the existing kit before grouping."},"error");
      return;
    }
    const cartons=selected.reduce((n,p)=>n+(p.unitsPerSet??1),0);
    const existingCode=selected[0].setCode?.trim();
    const code=existingCode&&selected.every(p=>p.setCode?.trim()===existingCode)?existingCode:nextSetCode(products,cartons);
    const hadPrepared=!!preparedPalletLayout;
    setProducts(current=>current.map(p=>kitRows?.has(p.id)?{...p,setCode:code}:p));
    setPalletBuild(current=>({...current,oneKitPerPallet:true}));
    setPreparedPalletLayout(undefined);
    setKitRows(null);
    markDirty();
    setMessage(hadPrepared
      ? tr("已合并为一套一托，请重新生成托内布置。","Grouped as one kit per pallet. Regenerate the pallet layout.")
      : tr("已合并所选箱型。打托时每托放一整套。","Selected cartons grouped. Each pallet will take one complete kit."),"done");
  };

  const removeProduct = (id: string) => {
    setInvalidNumericFields(current=>new Set([...current].filter(key=>!key.startsWith("product:"+id+":"))));
    setProducts((current) => (current.length <= 1 ? current : current.filter((item) => item.id !== id)));
    markDirty();
  };

  const revealDetails = (target: Element) => {
    let disclosure=target.closest("details");
    while(disclosure){disclosure.open=true;disclosure=disclosure.parentElement?.closest("details")??null;}
  };

  const cancelTarget = useRef<(() => void) | undefined>(undefined);
  useEffect(() => () => cancelTarget.current?.(), []);
  const visitTarget = (resolve: () => HTMLElement | null, reveal: (target: HTMLElement) => void) => {
    cancelTarget.current?.();
    cancelTarget.current = whenWorkspaceTargetReady(resolve, reveal);
  };

  const scrollTo = (id: string, focusDestination = false) => {
    if(id==="result")setResultPane("view");
    if(id==="loading-diagnosis")setResultPane("optimize");
    if(id==="plan-review"||id==="load-summary"||id==="review-heatmap")setResultPane("review");
    if(id==="coordinates"||id==="loaded-pallets")setResultPane("exports");
    const tradeDestination = id === "trade-dunnage-estimate" || id === "trade-special-container-screen" || id === "trade-freight-split";
    if (tradeDestination) setResultPane("optimize");
    visitTarget(()=>document.getElementById(id), target=>{
      revealDetails(target);
      const records=target.querySelector<HTMLDetailsElement>(":scope > details.record-disclosure");
      if(records)records.open=true;
      const focus = id === "pallet-recipe" ? document.getElementById("pallet-recipe-count")
        : id === "rating-entry" ? target.querySelector<HTMLElement>("textarea:enabled") ?? target
        : target.tagName === "DETAILS" && focusDestination ? target.querySelector<HTMLElement>(":scope > summary") ?? target
        : id === "coordinates" ? target
        : focusDestination ? target.querySelector<HTMLElement>(tradeDestination ? "h4" : "h2,h3") ?? target : null;
      if (focus) {
        if (focus.tabIndex < 0) {
          focus.tabIndex = -1;
          focus.dataset.workspaceDestination = "";
        }
        focus.focus({ preventScroll: true });
      }
      const destination=id==="result"?document.getElementById("result-navigation")??target:tradeDestination?focus??target:target;
      destination.scrollIntoView({behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth",block:tradeDestination?"center":"start"});
    });
  };

  const loadSample = () => {
    setRestoredLocalDraft(false);
    clearActiveCalculation();
    setToolsOpen(false);
    setResultPane("view");
    setPreparedPalletLayout(undefined);
    setWorkflowStep(1);modePackagingDrafts.current={};setPalletSetupSpec("primary");setFloorPallets(undefined);palletDraftRef.current=null;rulesDraftRef.current=null;
    setSetupInvalid(false);
    setPalletRecipePending(false);
    setPreviewRuleDraft(null);
    setAutoCalculate(false);
    clearNumericDraftErrors();
    setLoadingWorkflow("palletized");
    setPalletBuild(demoPalletBuild());
    setLoadingRules({...DEFAULT_LOADING_RULES});
    setMode("mixed");
    strategyRef.current = "practical";
    setStrategy("practical");
    setTargetVolumePercent(85);
    setTargetWeightPercent(90);
    setContainer({ ...CONTAINER_PRESETS[2] });
    setPracticalTargetPercent(recommendedPracticalTarget(CONTAINER_PRESETS[2]) * 100);
    setCartonExpansionPercent(0);
    setClearance(10);
    setProducts(structuredClone(DEMO_PRODUCTS));
    setProductPage(0);
    setResultBundle(null);
    setCameraView("perspective");
    setCameraProjection("perspective");
    markDirty();
    setStatus("idle");
    setMessage({source:"已载入宽托装柜示例（含有限路径搜索）",english:"Loaded the wide-pallet demo with bounded access search"});
    scrollTo("workspace", true);
  };

  const requestLoadSample=()=>{
    restoreAttempt.current+=1;
    setWorkspaceConfirmation({kind:"sample",apply:loadSample,
      description:tr("示例会替换当前箱规、柜型、打托设置和计算结果。需要保留当前工作时，可先备份工作区。","The example replaces the carton data, container, pallet settings and plan. Back up the workspace first if you want to keep your current work.")});
  };

  const requestDemoCalculation=()=>{
    if (!hydrated) return;
    restoreAttempt.current+=1;
    setWorkspaceConfirmation({kind:"sample",apply:()=>{
      loadSample();
      setWorkflowStep(7);
      setManualRun(v=>v+1);
    },description:tr("示例会替换当前箱规、柜型、打托设置和计算结果，并立即计算。需要保留当前工作时，请先备份工作区。","The demo replaces the current cargo, container, pallet settings and result, then calculates. Back up the workspace first to keep your current work.")});
  };

  const loadDimensionTest = () => {
    setRestoredLocalDraft(false);
    setPreparedPalletLayout(undefined);
    setWorkflowStep(1);modePackagingDrafts.current={};setPalletSetupSpec("primary");setFloorPallets(undefined);palletDraftRef.current=null;rulesDraftRef.current=null;
    clearNumericDraftErrors();
    setMode("mixed");
    setStrategy("practical");
    setTargetVolumePercent(85);
    setTargetWeightPercent(90);
    setContainer({ ...CONTAINER_PRESETS[2] });
    setPracticalTargetPercent(recommendedPracticalTarget(CONTAINER_PRESETS[2]) * 100);
    setCartonExpansionPercent(0);
    setClearance(10);
    setProducts(DIMENSION_TEST_PRODUCTS.map((item) => ({ ...item })));
    setResultBundle(null);
    setCameraView("perspective");
    setCameraProjection("perspective");
    markDirty();
    setStatus("idle");
    setMessage("已载入你提供的 3 组 CM 尺寸；CBM 将由外箱尺寸自动计算到小数点后两位");
  };

  const loadTwoCartonSetTest = () => {
    setRestoredLocalDraft(false);
    setWorkflowStep(1);modePackagingDrafts.current={};setPalletSetupSpec("primary");setFloorPallets(undefined);palletDraftRef.current=null;rulesDraftRef.current=null;
    clearNumericDraftErrors();
    setPreparedPalletLayout(undefined);
    setMode(isPalletWorkflow?"mixed":"single");
    if(isPalletWorkflow)setPalletBuild(current=>({...current,oneKitPerPallet:true}));
    setStrategy("practical");
    setTargetVolumePercent(85);
    setTargetWeightPercent(90);
    setContainer({ ...CONTAINER_PRESETS[2] });
    setPracticalTargetPercent(recommendedPracticalTarget(CONTAINER_PRESETS[2]) * 100);
    setCartonExpansionPercent(0);
    setClearance(10);
    setProducts(TWO_CARTON_SET_PRODUCTS.map((item) => ({ ...item })));
    setResultBundle(null);
    setCameraView("perspective");
    setCameraProjection("perspective");
    markDirty();
    setStatus("idle");
    setMessage(isPalletWorkflow?tr("已载入两箱套装，已启用一套一托。","Loaded a two-carton kit with one kit per pallet."):tr("已载入单品 1 套 2 箱：保持单品模式，自动计算最大完整套数，无需填写需求箱数"));
  };

  const loadMultiCartonSetTest = () => {
    setRestoredLocalDraft(false);
    setWorkflowStep(1);modePackagingDrafts.current={};setPalletSetupSpec("primary");setFloorPallets(undefined);palletDraftRef.current=null;rulesDraftRef.current=null;
    clearNumericDraftErrors();
    setPreparedPalletLayout(undefined);
    setMode(isPalletWorkflow?"mixed":"single");
    if(isPalletWorkflow)setPalletBuild(current=>({...current,oneKitPerPallet:true}));
    setStrategy("practical");
    setTargetVolumePercent(85);
    setTargetWeightPercent(90);
    setContainer({ ...CONTAINER_PRESETS[2] });
    setPracticalTargetPercent(recommendedPracticalTarget(CONTAINER_PRESETS[2]) * 100);
    setCartonExpansionPercent(0);
    setClearance(10);
    setProducts(MULTI_CARTON_SET_PRODUCTS.map((item) => ({ ...item })));
    setResultBundle(null);
    setCameraView("perspective");
    setCameraProjection("perspective");
    markDirty();
    setStatus("idle");
    setMessage(isPalletWorkflow?tr("已载入 120 套五箱装示例，已启用一套一托。","Loaded 120 five-carton kits with one kit per pallet."):tr("已载入单品 1 套 5 箱；保持单品模式，3 箱、4 箱及更多箱型使用同一通用算法。"));
  };

  const loadRealA64M = () => {
    setRestoredLocalDraft(false);
    setWorkflowStep(1);modePackagingDrafts.current={};setPalletSetupSpec("primary");setFloorPallets(undefined);palletDraftRef.current=null;rulesDraftRef.current=null;
    clearNumericDraftErrors();
    setMode("single");
    setStrategy("practical");
    setPracticalTargetPercent(recommendedPracticalTarget(CONTAINER_PRESETS[2]) * 100);
    setTargetVolumePercent(85);
    setTargetWeightPercent(90);
    setContainer({ ...CONTAINER_PRESETS[2] });
    setCartonExpansionPercent(0);
    setClearance(10);
    setProducts(REAL_WORLD_A64M_PRODUCTS.map((item) => ({ ...item })));
    setResultBundle(null);
    setCameraView("perspective");
    setCameraProjection("perspective");
    markDirty();
    setStatus("idle");
    setMessage("已载入真实 SLM-A64M：报价轨按已确认的 396 套展示，三维轨继续计算无重叠物理方案");
  };

  const loadSuppliedRealRecord = (model: string) => {
    setRestoredLocalDraft(false);
    setWorkflowStep(1);modePackagingDrafts.current={};setPalletSetupSpec("primary");setFloorPallets(undefined);palletDraftRef.current=null;rulesDraftRef.current=null;
    const record = HISTORICAL_LOADING_RECORDS.find((item) => item.models.includes(model));
    if (!record) return;
    clearNumericDraftErrors();
    const setCodeValue = record.cartons.length > 1 ? `REAL-${model.replaceAll(/[^A-Za-z0-9]+/g, "-")}` : "";
    setMode("single");
    setStrategy("practical");
    setContainer({ ...CONTAINER_PRESETS[2] });
    setPracticalTargetPercent(recommendedPracticalTarget(CONTAINER_PRESETS[2]) * 100);
    setTargetVolumePercent(85);
    setTargetWeightPercent(90);
    setCartonExpansionPercent(0);
    setClearance(10);
    setProducts(record.cartons.map((carton, index) => ({
      id: `real-supplied-${index}-${carton.length}-${carton.width}-${carton.height}`,
      sku: record.cartons.length > 1 ? `REAL-${index + 1}` : "REAL-1CTN",
      name: `${tr(model)}${record.cartons.length > 1 ? tt` · 第 ${index + 1} 箱` : ""}`,
      ...carton,
      quantity: 1000,
      priority: 100,
      rotationPolicy: "upright",
      stackable: true,
      maxStackLayers: 0,
      mustLoad: true,
      bottomOnly: false,
      setCode: setCodeValue,
      unitsPerSet: 1,
      color: COLORS[index % COLORS.length],
    })));
    setResultBundle(null);
    setCameraView("perspective");
    setCameraProjection("perspective");
    markDirty();
    setStatus("idle");
    setMessage(tt`已载入 ${tr(model)}；40HQ 历史实装 ${record.loadingSets["40hq"]} 套，计算后将同时显示历史预测与无重叠三维方案。`);
  };

  const validateInputs = useCallback(():WorkbenchNotice|null => {
    if (invalidNumericFields.size) return "有数字输入尚未完成，请填写后再计算。";
    if (!enteredProducts.length) return "请至少添加一个产品。";
    if (workflow==="palletized" && automaticGroups(resolveKitQuantities(enteredProducts)).length>1)
      return {source:"一次只留空一个产品或一整套，其余填写数量或填 0 跳过。",english:"Leave just one product or kit blank. Enter quantities or 0 to skip other rows."};
    if (mode === "mixed" && hasAutoQuantities && !canAutoQuantities) {
      return {source:"仅打托模式请填写实际箱数。选择先打托再装柜可留空反算。",english:"Enter actual quantities for pallet-only mode. Use palletized loading for auto-fill."};
    }
    if (mode === "mixed" && !enteredProducts.some(p => p.quantity > 0 || p.autoQuantity)) {
      return {source:"请至少留空一个箱型用于自动测算，或填写大于 0 的需求箱数。",english:"Leave at least one quantity blank for auto-fill, or enter a positive carton quantity."};
    }
    const containerError = workflow === "pallet-only" ? null : validateContainerInput(container, clearance);
    if (containerError) return containerError;
    const invalid = enteredProducts.find(
      (item) =>
        !item.sku.trim() ||
        ![item.length, item.width, item.height, item.weight, item.quantity, item.priority, item.maxStackLayers].every(Number.isFinite) ||
        item.length <= 0 ||
        item.width <= 0 ||
        item.height <= 0 ||
        item.weight < 0 ||
        !Number.isInteger(item.maxStackLayers) || item.maxStackLayers < 0 || item.maxStackLayers > 99 ||
        !Number.isInteger(item.priority) || item.priority < 0 || item.priority > 100 ||
        !["fixed", "upright", "any"].includes(item.rotationPolicy) ||
        (Boolean(item.setCode?.trim()) && (!Number.isInteger(item.unitsPerSet) || !item.unitsPerSet || item.unitsPerSet < 1 || item.unitsPerSet > 99)) ||
        (mode === "mixed" && (!Number.isInteger(item.quantity) || item.quantity < 0 || item.quantity > MAX_WORKSPACE_LINE_CARTONS)),
    );
    return invalid ? {source:"{0} 的尺寸、重量或数量不完整。",english:"Dimensions, weight or quantity are incomplete for {0}.",sku:invalid.sku} : null;
  }, [workflow, enteredProducts, canAutoQuantities, hasAutoQuantities, clearance, container, invalidNumericFields, mode]);

  const submitPacking = useCallback((payload: PackingRequest, workingMessage: string|{code:"working";limit?:{count:number;unit:"set"|"carton"}} = {code:"working"}, layoutPreview?: (next:PackingResult|null)=>void) => {
    if (activeRequestRef.current) clearActiveCalculation();
    if(!layoutPreview){
      resultLayoutCache.current={revision:inputRevisionRef.current,plans:{}};
      setLayoutAdoption(null);
      trialCopies.current={};setInspection(null);setLayoutReviews({});
      setLayoutTrial(null);
    }
    requestSequenceRef.current += 1;
    const requestId = `request-${inputRevisionRef.current}-${requestSequenceRef.current}`;
    activeRequestRef.current = requestId;
    activeRevisionRef.current = inputRevisionRef.current;
    workerResultsRef.current = {};
    const finishedStrategies = new Set<PackingStrategy>();
    const failedStrategies = new Map<PackingStrategy,string>();
    const runtimePolicy = { ...detectRuntimePolicy(), ...(calculationBudget ? { calculationTimeoutMs: calculationBudget * 1000 } : {}) };
    setSolverSchedule(runtimePolicy.schedule);
    setStatus("working");
    setMessage(typeof workingMessage==="string" ? workingMessage :
      {...workingMessage,sequential:!layoutPreview&&runtimePolicy.schedule==="practical-first"});

    const failCalculation = (message: CalculationNotice) => {
      if (requestId !== activeRequestRef.current) return;
      clearActiveCalculation();
      if(layoutPreview){layoutPreview(null);return;}
      setStatus("error");
      setMessage(message);
    };

    const completeWithAvailablePlan = (cause: CalculationNotice) => {
      if (requestId !== activeRequestRef.current) return false;
      if(layoutPreview){clearActiveCalculation();layoutPreview(null);return true;}
      const plans: NonNullable<PackingResult["strategyPlans"]> = {
        ...(workerResultsRef.current.practical?.validation.valid ? { practical: workerResultsRef.current.practical } : {}),
        ...(workerResultsRef.current.maximum?.validation.valid ? { maximum: workerResultsRef.current.maximum } : {}),
      };
      const selected = plans[strategyRef.current] ?? plans.practical ?? plans.maximum;
      if (!selected) return false;
      clearActiveCalculation();
      if (!plans[strategyRef.current]) {
        strategyRef.current = selected.strategy;
        setStrategy(selected.strategy);
      }
      setResultBundle({ ...selected, strategyPlans: plans });
      presentPlan(selected);
      setDirty(false);
      setStatus(selected.validation.valid ? "done" : "error");
      setMessage(selected.validation.valid
        ? {code:"retained",cause}
        : {code:"invalid",detail:selected.validation.errors[0]});
      return true;
    };

    const armCalculationTimeout = () => {
      if (calculationTimeoutRef.current !== null) window.clearTimeout(calculationTimeoutRef.current);
      calculationTimeoutRef.current = window.setTimeout(() => {
        const timeout={code:"timeout" as const,seconds:Math.round(runtimePolicy.calculationTimeoutMs / 1000)};
        if (completeWithAvailablePlan(timeout)) return;
        failCalculation(timeout);
      }, runtimePolicy.calculationTimeoutMs);
    };

    const startStrategyWorker = (solverStrategy: PackingStrategy, attempt = 0) => {
      if (requestId !== activeRequestRef.current) return;
      let worker = workersRef.current[solverStrategy];
      if (!worker) {
        try {
          worker = new Worker(new URL("../lib/packing/packing.worker.ts", import.meta.url), { type: "module" });
        } catch {
          failCalculation({code:"unavailable"});
          return;
        }
        workersRef.current[solverStrategy] = worker;
      }
      let settled = false;

      const retryOrFail = (message: string) => {
        if (settled || requestId !== activeRequestRef.current || workersRef.current[solverStrategy] !== worker) return;
        settled = true;
        worker.terminate();
        delete workersRef.current[solverStrategy];
        if (attempt < 1) {
          if(!layoutPreview)setMessage({code:"retry"});
          startStrategyWorker(solverStrategy, attempt + 1);
          return;
        }
        failedStrategies.set(solverStrategy,message);
        if(solverOutcome(finishedStrategies,failedStrategies,workerResultsRef.current)!=="waiting"){
          const failure={code:"failed" as const,detail:message};
          if (completeWithAvailablePlan(failure)) return;
          failCalculation(failure);return;
        }
        if(!layoutPreview)setMessage({code:"working",cause:{code:"failed"}});
        if(runtimePolicy.schedule==='practical-first'&&solverStrategy==='practical'){armCalculationTimeout();startStrategyWorker('maximum');}
      };

      worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
        const response = event.data;
        if (settled || response.requestId !== requestId || requestId !== activeRequestRef.current) return;
        if (response.type === "error") {
          retryOrFail(response.message);
          return;
        }
        if (response.strategy !== solverStrategy) {
          retryOrFail("计算线程返回了不匹配的策略结果。");
          return;
        }
        if(response.type === "progress") {
          if(layoutPreview)return;
          workerResultsRef.current[solverStrategy]=response.payload;
          setResultBundle({...response.payload,strategyPlans:{...workerResultsRef.current}});
          setDirty(false);
          if(strategyRef.current===solverStrategy)presentPlan(response.payload);
          setMessage({code:"ready"});
          return;
        }
        settled = true;
        finishedStrategies.add(solverStrategy);
        workerResultsRef.current[solverStrategy] = response.payload;
        const other=solverStrategy==='practical'?'maximum':'practical';
        if(failedStrategies.has(other)){
          if(discardObsoleteCalculation())return;
          completeWithAvailablePlan({code:"failed"});return;
        }
        const practicalResult = workerResultsRef.current.practical;
        const maximumResult = workerResultsRef.current.maximum;
        if (!practicalResult || !maximumResult || !finishedStrategies.has("practical") || !finishedStrategies.has("maximum")) {
          if (discardObsoleteCalculation()) return;
          const partialBundle: PackingResult = {
            ...response.payload,
            strategyPlans: { ...workerResultsRef.current },
          };
          if(!layoutPreview){
            setResultBundle(partialBundle);
            setDirty(false);
            if (strategyRef.current === solverStrategy) presentPlan(response.payload);
          }
          setStatus("working");
          if(!layoutPreview)setMessage({code:"ready"});
          if (runtimePolicy.schedule === "practical-first" && solverStrategy === "practical") {
            armCalculationTimeout();
            maximumStartTimerRef.current = window.setTimeout(() => {
              maximumStartTimerRef.current = null;
              if (requestId !== activeRequestRef.current) return;
              if(!layoutPreview)setMessage({code:"ready"});
              startStrategyWorker("maximum");
            }, runtimePolicy.maximumStartDelayMs);
          }
          return;
        }
        const combined = combineStrategyResults(practicalResult, maximumResult, strategyRef.current);
        if(layoutPreview){
          if(discardObsoleteCalculation())return;
          finishActiveCalculation();
          layoutPreview(combined);
          return;
        }
        acceptResult(combined);
      };
      worker.onerror = () => retryOrFail("计算线程加载或执行失败。");
      worker.postMessage({ type: "pack-strategy", requestId, strategy: solverStrategy, payload });
    };

    armCalculationTimeout();
    startStrategyWorker("practical");
    if (runtimePolicy.schedule === "parallel") startStrategyWorker("maximum");
  }, [acceptResult, calculationBudget, clearActiveCalculation, discardObsoleteCalculation, finishActiveCalculation, presentPlan, setMessage]);

  const calculate = useCallback(() => {
    if (orderImportActive.current) return;
    if (isEditingDimensions || hasPendingDimensionChanges) {
      setMessage("尺寸尚未提交；完成所有长、宽、高并离开尺寸输入区后再统一计算");
      return;
    }
    const error = validateInputs();
    if (error) {
      clearActiveCalculation();
      setStatus("error");
      setMessage(error);
      return;
    }
    if (mode === "single" && reversePlan.recommendedTotal <= 0) {
      clearActiveCalculation();
      setStatus("error");
      setMessage("当前目标利用率无法倒推出有效装载量，请检查产品尺寸、重量与柜型。");
      return;
    }
    submitPacking({
      workflow, palletBuild: isPalletWorkflow ? palletBuild : undefined,
      accessConfig: demoOrder&&workflow==="palletized"?DEMO_ACCESS:undefined,
      preparedPalletLayout: isPalletWorkflow ? preparedPalletLayout : undefined,
      floorPallets: isPalletWorkflow ? undefined : floorPallets, loadingRules,
      mode,
      strategy: "practical",
      practicalTargetUtilization: practicalTargetPercent / 100,
      singleCartonLimit: mode === "single" ? reversePlan.recommendedTotal : undefined,
      container,
      clearance,
      products: enteredProducts,
    }, {code:"working",limit:mode==="single"?{count:reversePlan.recommendedDisplay,unit:reversePlan.displayUnit}:undefined});
  }, [workflow,palletBuild,preparedPalletLayout,isPalletWorkflow,floorPallets,loadingRules, enteredProducts, demoOrder, clearance, clearActiveCalculation, container, hasPendingDimensionChanges, isEditingDimensions, mode, practicalTargetPercent, reversePlan, submitPacking, validateInputs, setStatus, setMessage]);

  useEffect(() => {
    if (workflowStep !== 7 || manualRun || importingOrder || status === "working" || !autoCalculate || !hydrated || isEditingDimensions || hasPendingDimensionChanges) return;
    if (!dirty && resultBundle) return;
    const timer = window.setTimeout(calculate, AUTO_CALCULATE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [workflowStep, manualRun, status, autoCalculate, calculate, dirty, hasPendingDimensionChanges, importingOrder, hydrated, isEditingDimensions, resultBundle]);

  useEffect(()=>{
    if (!manualRun || importingOrder || isEditingDimensions || hasPendingDimensionChanges) return;
    // Run after the step-2 draft transaction has committed, so workers receive
    // the complete configuration rather than the previous render's payload.
    const timer=window.setTimeout(()=>{setManualRun(0);calculate();},0);
    return ()=>window.clearTimeout(timer);
  },[manualRun,importingOrder,isEditingDimensions,hasPendingDimensionChanges,calculate]);

  const applyReversePlan = () => {
    if (reversePlan.recommendedTotal <= 0) {
      setStatus("error");
      setMessage("当前目标利用率无法倒推出有效箱数，请检查产品尺寸、重量与柜型。");
      return;
    }
    if (mode === "single") {
      calculate();
      return;
    }
    const suggestedByProduct = new Map(reversePlan.quantities.map((item) => [item.productId, item.suggestedQuantity]));
    const nextProducts = nominalProducts.map((product) => ({
      ...product,
      quantity: suggestedByProduct.get(product.id) ?? 0,
      autoQuantity: undefined,
    }));
    setProducts(nextProducts);
    rulesDraftRef.current=null;
    clearNumericDraftErrors();
    setMode("mixed");
    markDirty();
    setMessage(tt`已应用 ${reversePlan.recommendedTotal.toLocaleString()} 箱建议数量；请确认配置后开始计算。`);
  };

  const togglePackingPlayback = () => {
    const total = result?.placements.length ?? 0;
    if (!total) return;
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }
    if (packingProgress >= total) setPackingProgress(0);
    setIsPlaying(true);
  };

  const movePackingProgress = (delta: number) => {
    const total = result?.placements.length ?? 0;
    if (!total) return;
    setIsPlaying(false);
    if (palletPlayback.isPalletMode && palletPlayback.steps.length > 0) {
      setPackingProgress((current) => {
        const curStep = palletStepIndexForCount(palletPlayback, current);
        const nextStep = Math.min(palletPlayback.steps.length, Math.max(0, curStep + delta));
        return nextStep > 0 ? palletPlayback.steps[nextStep - 1].visibleCount : 0;
      });
      return;
    }
    setPackingProgress((current) => Math.min(total, Math.max(0, current + delta)));
  };

  const printPlan = () => {
    if (!canExport) return;
    flushSync(() => {
      setIsPlaying(false);
      setToolsOpen(false);
      setWorkflowStep(7);
      setRenderPrintViews(true);
    });
    window.requestAnimationFrame(() => window.print());
  };

  const backupWorkspace = () => {
    if (hasPendingDimensionChanges || invalidNumericFields.size) {
      setMessage("请先完成数字和尺寸录入，再备份工作区。", "error");
      return;
    }
    const contents = serializeWorkspaceBackup(
      { palletLayerTemplates, workflow, palletBuild, preparedPalletLayout, floorPallets, loadingRules, mode, strategy, practicalTargetPercent, container, clearance, ...backupRows, customContainers,
        targetVolumePercent, targetWeightPercent, lengthUnit, weightUnit }, ENGINE_VERSION, dirty?null:result, resultBundle?.strategyPlans,
      localizedDownloadReplacer(language,true),
    );
    const kind=workspaceKind[language][!dirty&&result?.validation.valid?1:0];
    const base=tt`装柜工作区_${new Date().toISOString().slice(0, 10)}.json`;
    downloadFile(base.replace(/\.json$/i,"_"+kind+".json"), contents, "application/json");
    setMessage(tr("备份工作区","Back up workspace")+" · "+kind, "done");
  };

  const restoreWorkspace = async (file: File, measuredReview=false) => {
    const attempt = ++restoreAttempt.current;
    const revision = inputRevisionRef.current;
    setWorkspaceConfirmation(null);
    try {
      if (file.size > MAX_WORKSPACE_BYTES) throw new Error(tt`工作区备份不能超过 ${MAX_WORKSPACE_BYTES / 1024 / 1024} MB。`);
      // The encoder validates saved marks. Retry a rejected download once
      // without reading the file twice or applying an unvalidated workspace.
      const validation = prepareBarcodeEncoder().then(()=>true,async()=>{
        await new Promise<void>(resolve=>window.setTimeout(resolve,350));
        if(attempt!==restoreAttempt.current)return false;
        return prepareBarcodeEncoder().then(()=>true,()=>false);
      });
      const [contents,ready] = await Promise.all([file.text(),validation]);
      if(!ready){
        if(attempt===restoreAttempt.current)setMessage({taskFailure:"restoreUnavailable"},"error");
        return;
      }
      if (attempt !== restoreAttempt.current) return;
      const {inputs:restored,plan:restoredPlan,discardedMeasuredDeckCoordinates}=restoreWorkspaceForEditing(contents);
      if(measuredReview&&(!draftReadBlocked.current||!restoredPlan||restoredPlan.deliveryIdentity||
        !restoredPlan.pallets?.length||restoredPlan.pallets.some(p=>!p.measuredEnvelope))){
        setMessage({reviewFailure:"expired"},"error");
        return;
      }
      if (revision !== inputRevisionRef.current || pendingDimensionChangesRef.current.size > 0) {
        throw new Error(tr("读取文件期间输入发生变化，请完成录入后重新选择备份。"));
      }
      const missingContacts=tr("历史方案有箱底未接触实测面板，只恢复输入，不恢复箱位。请核对底座后重新计算。","Archived cartons lack contact with the measured deck. Only inputs will be restored. Review the base and recalculate.");
      const description=tt`恢复包含 ${restored.products.length} 个箱型的工作区？当前输入将被替换。${restoredPlan ? tr("已保存箱位通过当前规则校验，将一并恢复。") : discardedMeasuredDeckCoordinates ? missingContacts : tr("恢复输入后，请核对配置并重新计算。","After restoring the inputs, review the configuration and calculate again.")}`;
      const apply=()=>{
      if(revision!==inputRevisionRef.current||pendingDimensionChangesRef.current.size>0){setMessage("当前输入已变化，请重新选择需要恢复的工作区。", "error");return;}
      setRestoredLocalDraft(false);
      clearActiveCalculation();
      clearNumericDraftErrors();
      palletDraftRef.current = null;
      rulesDraftRef.current = null;
      setSetupInvalid(false);
      setPalletRecipePending(false);
      setPreviewRuleDraft(null);
      setToolsOpen(false);
        setResultPane("view");
      modePackagingDrafts.current={};
      setPalletSetupSpec("primary");
      setLoadingWorkflow(parseLoadingWorkflow(restored.workflow,restored.mode));
      setPalletLayerTemplates(restored.palletLayerTemplates??[]);
      setPalletBuild(restored.palletBuild ?? structuredClone(DEFAULT_PALLET_BUILD));
      setPreparedPalletLayout(restored.preparedPalletLayout);
      setFloorPallets(restored.floorPallets);
      setLoadingRules(restored.loadingRules ?? {...DEFAULT_LOADING_RULES});
      setMode(restored.mode);
      strategyRef.current = restored.strategy;
      setStrategy(restored.strategy);
      setPracticalTargetPercent(restored.practicalTargetPercent);
      setContainer(restored.container);
      setClearance(restored.clearance);
      setCartonExpansionPercent(restored.cartonExpansion?.percent ?? 0);
      setProducts(normalizeProductList(editableCartons(restored)));
      setCustomContainers(restored.customContainers);
      setTargetVolumePercent(restored.targetVolumePercent);
      setTargetWeightPercent(restored.targetWeightPercent);
      setLengthUnit(restored.lengthUnit);
      setWeightUnit(restored.weightUnit);
      setProductPage(0);
      setResultBundle(null);
      markDirty();
      setStatus("idle");
      if (restoredPlan) {
        setAutoCalculate(false);
        strategyRef.current=restoredPlan.strategy;
        setStrategy(restoredPlan.strategy);
        setWorkflowStep(7);
        setResultBundle(restoredPlan);
        setDirty(false);
        presentPlan(restoredPlan);
        setStatus("done");
        setMessage("已恢复并重新校验历史箱位、锁定标记与输入参数；自动重算已暂停。");
        scrollTo("result", true);
      } else {
        setAutoCalculate(false);
        setWorkflowStep(1);
        setMessage(discardedMeasuredDeckCoordinates ? missingContacts : tr("已恢复工作区输入，请确认货物与装载配置后计算。"), "done");
        scrollTo("workspace", true);
      }
      };
      if(measuredReview){setReviewEvidenceByFingerprint({});apply();}
      else setWorkspaceConfirmation({kind:"restore",description,fileName:file.name,apply});
    } catch (error) {
      if (attempt !== restoreAttempt.current) return;
      setMessage(error instanceof SyntaxError
        ? tr("文件无法解析。请选择有效的工作区备份 JSON。","The file could not be read. Choose a valid workspace backup JSON.")
        : error instanceof FieldEventError ? error.fieldCopy : error instanceof Error ? error.message : tr("工作区恢复失败，当前输入未修改。"), "error");
    }
  };

  // Use the current workspace callbacks without re-running an already
  // consumed review when the user edits the draft.
  const restoreMeasuredReview = useEffectEvent((data: string) => {
    void restoreWorkspace(new File([data],"measured-review.json",{type:"application/json"}),true);
  });
  useEffect(()=>{
    if(!isolatedReview||!hydrated||!initialLocaleReady||!measuredReviewOnce.current)return;
    const data=measuredReviewOnce.current;
    measuredReviewOnce.current=null;
    restoreMeasuredReview(data);
  },[isolatedReview,hydrated,initialLocaleReady]);

  const exportJson = () => {
    if (!canExport || !result) return;
    const selectedPlanOnly = {
      ...result,
      strategyPlans: undefined,
      releaseStatus: {
        tier: releasePolicy.tier,
        draftStamp: releasePolicy.draftStamp,
        canFormalRelease: releasePolicy.canFormalRelease,
        planFingerprint: releasePolicy.planFingerprint,
        ...localizedReleaseReason(language, releasePolicy.formalBlockReasonZh, releasePolicy.formalBlockReasonEn),
      },
    };
    downloadFile(
      humanExportFilename(language,"plan",[result.container.id,new Date().toISOString().slice(0,10)].join(" - "),releasePolicy.draftStamp),
      JSON.stringify(selectedPlanOnly, localizedDownloadReplacer(language), 2),
      "application/json",
    );
  };

  // A slow first download may overlap an edit, strategy switch, or a new
  // engineering review. Never issue coordinates using a stale release gate.
  const coordinateRevision = useRef(0);
  const downloadCsv = async (fileName: string, make: () => Promise<string>, coordinates = false) => {
    const planRevision = coordinateRevision.current;
    const revision = inputRevisionRef.current;
    try {
      const csv = await make();
      if (getAppLanguage() !== language) {
        setMessage({taskFailure:"panelFailed"}, "error");
        return;
      }
      if (revision !== inputRevisionRef.current || (coordinates &&
          (planRevision !== coordinateRevision.current || pendingDimensionChangesRef.current.size > 0))) {
        setMessage(tr("输入已修改，重新计算后可导出。", "Recalculate after editing to export the plan."), "error");
        return;
      }
      downloadFile(fileName, "\uFEFF" + csv, "text/csv;charset=utf-8");
    } catch {
      setMessage({taskFailure:"panelFailed"}, "error");
    }
  };

  const exportCsv = () => {
    if (!canExport || !result) return;
    return downloadCsv(
      humanExportFilename(language,"coordinates",result.container.id+" - "+tr("数据","Data"),releasePolicy.draftStamp),
      async () => {
        const [{buildPlacementCsv}, {localizePlacementCsv}] = await Promise.all([loadCsvTools(), loadCoordinateCsv()]);
        return localizePlacementCsv(buildPlacementCsv(result, releasePolicy.draftStamp), result, language, demoOrder);
      },
      true,
    );
  };

  const exportReadableCsv = () => {
    if (!canExport || !result) return;
    return downloadCsv(
      humanExportFilename(language,"coordinates",result.container.id,releasePolicy.draftStamp),
      async () => (await loadCoordinateCsv()).buildReadablePlacementCsv(result, language, releasePolicy.draftStamp,demoOrder),
      true,
    );
  };
  const [readableCsvLabel, fixedCsvLabel] = readablePlacementLabels(language);

  const downloadTemplate = () => downloadCsv("CargoFit-" + sheetLabels[sheetExample] + ".csv",
    async () => (await loadCsvTools()).buildOrderTemplateCsv(language, sheetExample, lengthUnit, weightUnit));
  const downloadOrderCsv = (rows: ProductInput[]) => downloadCsv("CargoFit-" + sheetLabels.order + ".csv",
    async () => (await loadCsvTools()).buildOrderRowsCsv(rows.map(p=>localizedOrderRow(p,language)), language));

  const importCsv = async (file: File) => {
    if (orderImportActive.current) return;
    if (file.size > MAX_CSV_BYTES) {
      setMessage(tt`CSV / Excel 文件不能超过 ${Math.round(MAX_CSV_BYTES / 1024 / 1024)} MB。`, "error");
      return;
    }
    orderImportActive.current = true;
    setImportingOrder(true);
    setMessage({source:"正在导入订单…",english:"Importing order…"});
    const importRevision = inputRevisionRef.current,importActionRevision=orderImportRevisionRef.current;
    try {
      const excel=file.name.toLowerCase().endsWith(".xlsx");
      const parsed=orderImportMode==="quantity"?undefined:excel?await importSpreadsheet(file,COLORS):(await loadCsvTools()).parseProductsCsv(await file.text(),COLORS);
      const updates=orderImportMode!=="quantity"?undefined:excel?await (await import("../lib/packing/spreadsheet")).parseSpreadsheetQuantities(await file.arrayBuffer()):(await loadCsvTools()).parseOrderQuantityCsv(await file.text());
      if (importRevision !== inputRevisionRef.current || importActionRevision!==orderImportRevisionRef.current || pendingDimensionChangesRef.current.size > 0) throw new Error(tr("导入期间输入发生变化，请完成录入后重新导入。"));
      const inherited=inheritOrderDelivery(products,result?.delivery);
      const next=updates?updateOrderQuantities(inherited,updates):importOrderRows(inherited,parsed!,orderImportMode as "replace"|"append");
      assertOrderReferences(next,palletBuild,container);
      const importedMode = orderImportMode==="replace"&&!isPalletWorkflow?inferImportedPackingMode(next):"mixed";
      clearNumericDraftErrors();
      if(importedMode==="mixed"&&workflow==="single-capacity")setLoadingWorkflow("direct");
      if(orderImportMode==="replace") setCartonExpansionPercent(0);
      setProducts(next);
      setMode(importedMode);
      setResultBundle(null);
      markDirty();
      setStatus("idle");
      setMessage(orderImportMode==="quantity"?tr("已按稳定 ID 更新数量，箱规、客户、批次和包装规则保留。","Quantities updated by stable ID; dimensions, customer, batch and packaging rules are preserved."):orderImportMode==="append"?tr("已追加新订单行并生成新 ID，请核对数量和套装编码。","New order rows appended with new IDs; review quantities and kit codes."):tt`已导入 ${next.length} 个 SKU，请检查后计算`, "done");
    } catch (error) {
      if(error instanceof PackingListImport){
        if(importRevision===inputRevisionRef.current&&importActionRevision===orderImportRevisionRef.current&&!pendingDimensionChangesRef.current.size){
          setParsedManifest(error.sheets);setManifestFile(file);setMessage(manifestLabels.title);
        }else setMessage(tr("导入期间输入发生变化，请完成录入后重新导入。"),"error");
        return;
      }
      setMessage(error instanceof Error ? error.message : tr("CSV 读取失败，请检查文件后重试。"), "error");
    } finally {
      orderImportActive.current = false;
      setImportingOrder(false);
    }
  };

  const toggleProductVisibility = (id: string) => {
    setVisibleProducts((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectOrthographicView = (view: "top" | "side" | "door") => {
    setCameraProjection("orthographic");
    setCameraView(view);
  };

  useEffect(() => {
    const selector = 'details:is([name="workspace-menus"],[name="order-menus"],.plan-calculation-menu)[open]';
    const dismissOutside = (event: Event) => {
      if (!(event.target instanceof Node)) return;
      for (const menu of document.querySelectorAll<HTMLDetailsElement>(selector)) {
        if (!menu.contains(event.target)) menu.open = false;
      }
    };
    const dismissOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || !(event.target instanceof Element)) return;
      const menu = event.target.closest<HTMLDetailsElement>(selector);
      if (!menu) return;
      event.preventDefault();
      menu.open = false;
      menu.querySelector("summary")?.focus({preventScroll:true});
    };
    document.addEventListener("pointerdown",dismissOutside);
    document.addEventListener("focusin",dismissOutside);
    document.addEventListener("keydown",dismissOnEscape);
    return () => {
      document.removeEventListener("pointerdown",dismissOutside);
      document.removeEventListener("focusin",dismissOutside);
      document.removeEventListener("keydown",dismissOnEscape);
    };
  }, []);
  const stopCalculation = () => {
    if(layoutTrial){
      clearActiveCalculation();
      setLayoutTrial(null);
      setStatus(result?.validation.valid?"done":"idle");
      setMessage("已停止布局试算，原方案未改变。");
      return;
    }
    const plans = { ...workerResultsRef.current };
    const selected = plans[strategyRef.current] ?? plans.practical ?? plans.maximum;
    const currentRevision = activeRevisionRef.current === inputRevisionRef.current;
    clearActiveCalculation();
    setAutoCalculate(false);
    if (selected && currentRevision && selected.validation.valid) {
      strategyRef.current = selected.strategy;
      setStrategy(selected.strategy);
      setResultBundle({ ...selected, strategyPlans: plans });
      presentPlan(selected);
      setDirty(false);
      setStatus("done");
      setMessage({code:"retained"});
    } else {
      setStatus("idle");
      setMessage({code:"stopped"});
    }
  };
  const replaceProductInputs = (nextProducts: ProductInput[]) => {
    clearNumericDraftErrors();
    setProducts(normalizeProductList(nextProducts));
    setProductPage(0);
    markDirty();
  };
  const workspaceBackup = useMemo(() => serializeWorkspaceBackup({palletLayerTemplates,workflow,palletBuild,preparedPalletLayout,floorPallets,loadingRules,mode,strategy,practicalTargetPercent,container,clearance,...backupRows,customContainers,targetVolumePercent,targetWeightPercent,lengthUnit,weightUnit},ENGINE_VERSION,dirty?null:result,resultBundle?.strategyPlans), [palletLayerTemplates,workflow,palletBuild,preparedPalletLayout,floorPallets,loadingRules,mode,strategy,practicalTargetPercent,container,clearance,backupRows,customContainers,targetVolumePercent,targetWeightPercent,lengthUnit,weightUnit,dirty,result,resultBundle?.strategyPlans]);
  const upgradesDisabled = importingOrder || hasPendingDimensionChanges || isEditingDimensions || invalidNumericFields.size > 0 || status === "working";
  const capacityRequest: PackingRequest = {workflow,palletBuild:isPalletWorkflow?palletBuild:undefined,floorPallets:isPalletWorkflow?undefined:floorPallets,loadingRules,mode,strategy,practicalTargetUtilization:practicalTargetPercent/100,container,clearance,products:activeProducts};
  const applyCapacityStock=(next:ProductInput[])=>{if(result?.deliveryIdentity||hasManualPreparation)return;clearActiveCalculation();setAutoCalculate(false);setProducts(next);clearNumericDraftErrors();rulesDraftRef.current=null;markDirty();setToolsOpen(false);setResultPane("view");setWorkflowStep(7);setManualRun(value=>value+1);};
  const applyPalletBuildTrial=(next:PalletBuildOptions)=>{if(result?.deliveryIdentity||hasManualPreparation)return;clearActiveCalculation();setAutoCalculate(false);setPalletBuild(next);persistDraft({palletBuild:next});clearNumericDraftErrors();palletDraftRef.current=null;rulesDraftRef.current=null;markDirty();setToolsOpen(false);setResultPane("view");setWorkflowStep(7);setManualRun(value=>value+1);};
  const palletPreviewRequest = workflow==="palletized" && hasAutoQuantities
    ? {...capacityRequest,products:enteredProducts,loadingRules:previewRuleDraft?.rules??loadingRules}
    : previewRuleDraft ? {...capacityRequest, loadingRules:previewRuleDraft.rules, products:cartonsForCalculation(selectProductsForMode(previewRuleDraft.products,mode),cartonExpansionPercent)} : capacityRequest;
  const changePreparedLayout=(layout:PreparedPalletLayout|undefined)=>{
    setPreparedPalletLayout(layout);
    markDirty();
    persistDraft({preparedPalletLayout:layout});
    if(layout)setMessage({source:"已采用托内布置，开始计算时将使用这些箱位。",english:"Pallet layout applied. Calculation will use these carton positions."});
  };
  const changePalletBuild=(next:PalletBuildOptions)=>{
    setPalletBuild(next);
    if(preparedPalletLayout&&(!!next.oneKitPerPallet!==!!palletBuild.oneKitPerPallet||JSON.stringify(next.looseQuantities)!==JSON.stringify(palletBuild.looseQuantities))){
      setPreparedPalletLayout(undefined);
      setMessage({source:"货物分配或每托套数已更改，请重新生成托内布置。",english:"Cargo allocation or kit rule changed. Regenerate the pallet layout."});
    }
    markDirty();
  };
  const adoptDeliveryVersion=(next:PackingResult)=>{
    if(!canFormalRelease){setMessage(tr(releasePolicy.formalBlockReasonZh ?? "当前方案未通过正式签发门禁，禁止登记正式交付版本。", releasePolicy.formalBlockReasonEn ?? "Formal release gate not passed; cannot issue a formal delivery version."), "error");return;}
    if(result?.deliveryIdentity&&next.deliveryIdentity?.planId===result.deliveryIdentity.planId){const id=result.deliveryIdentity,known=fieldRecordsRef.current.get(`${id.planId}/${id.revisionId}`)??readVersionFieldRecords(id,localStorage),prior=id.previousRevisionId?(fieldRecordsRef.current.get(`${id.planId}/${id.previousRevisionId}`)??readRevisionFieldRecords({planId:id.planId,revisionId:id.previousRevisionId},localStorage)):null;requireKnownFieldHandover(result,known,prior);guardFieldRevision(result,next,known);}
    const inputs=parseWorkspaceBackup(workspaceBackup);
    const backup=serializeIssuedWorkspaceBackup(inputs,ENGINE_VERSION,next,localizedDownloadReplacer(language,true));
    downloadFile(downloadName(tr("交付版本","Delivery revision"),"json",next.deliveryIdentity!.planId+"-v"+next.deliveryIdentity!.revision),backup,"application/json");
    clearActiveCalculation();setAutoCalculate(false);setResultBundle(next);setDirty(false);presentPlan(next);setStatus("done");
    setMessage({source:"交付版本已登记并发起下载；请确认文件已保存，或显示版本备份文本。修改后重新发布版本。",english:"Delivery version issued and download started. Confirm the file was saved, or show the version backup text. Issue a new revision after edits."});
  };
  const adoptManualPlan=(next:PackingResult)=>{assertPlanAdoption(next,activeProducts,workflow);resultLayoutCache.current={revision:inputRevisionRef.current,plans:{}};trialCopies.current={};setInspection(null);setLayoutReviews({});const rows=adoptOrderDelivery(products,next.delivery??result?.delivery);setProducts(rows);next={...next,cargoDetails:Object.fromEntries(rows.filter(p=>next.summaries.some(s=>s.productId===p.id)).map(p=>[p.id,shapeDetails(p)])),delivery:orderDelivery(rows.filter(p=>next.summaries.some(s=>s.productId===p.id)),next.delivery??result?.delivery),accessConfig:next.accessConfig??result?.accessConfig,handlingTasks:next.handlingTasks??result?.handlingTasks};clearActiveCalculation();setAutoCalculate(false);setResultBundle(next);setDirty(false);presentPlan(next);setStatus("done");setMessage("已采用手动方案，三维、指标和导出已同步；自动重算已暂停。");};
  const adoptLoadedLocks=(records:FieldRecords)=>{if(!result)return;const id=result.deliveryIdentity!,prior=id.previousRevisionId?(fieldRecordsRef.current.get(`${id.planId}/${id.previousRevisionId}`)??readRevisionFieldRecords({planId:id.planId,revisionId:id.previousRevisionId},localStorage)):null;requireKnownFieldHandover(result,records,prior);const next=lockLoadedFieldPositions(result,records,activeProducts);clearActiveCalculation();setAutoCalculate(false);setResultBundle(next);setDirty(false);presentPlan(next);setStatus("done");setMessage({source:"已锁定已装箱位；可调整其余货物，登记下一版后明确迁移现场记录。",english:"Loaded positions locked. Edit the remaining cargo, issue the next revision, then explicitly carry over field records."});};

  const adoptSceneEdit=(next:PackingResult)=>adoptManualPlan(result ? retainOtherStrategy(result,next) : next);
  const [editorActions,setEditorActions]=useState<EditorActions|null>(null);
  const previewHasCargo = workflowStep===7 && resultPane==="view" && !!result?.placements.length;
  useEffect(()=>{
    if (!previewHasCargo || editorActions) return;
    // Fetch alongside PlanViews. The mounted panel owns errors and retry.
    void loadEditorActions().catch(()=>undefined);
  },[previewHasCargo,editorActions]);
  const planEditor=usePlanDraft(editorActions,result,activeProducts,upgradesDisabled||!result?.validation.valid||result.metrics.loadedCount!==result.placements.length,adoptSceneEdit);
  const gapReport=planReview?.transportGaps;
  const blockingCargoGap=hasBlockingInternalCargoGap(gapReport);
  const blockingWallVoid=hasBlockingWallVoid(gapReport);
  const wallScreenDepths=gapReport?transportWallScreenDepths(gapReport):null;
  const layoutSnapshots=useMemo(()=>[result,...Object.values(resultBundle?.strategyPlans??{})]
    .filter((p):p is PackingResult=>!!p),[result,resultBundle]);
  const sameStop=useMemo(()=>new Set(enteredProducts.filter(p=>p.quantity>0)
    .flatMap(p=>layoutSnapshots.map(plan=>p.orderLine?.stop??plan.delivery?.[p.id]?.stop??0))).size<=1,[enteredProducts,layoutSnapshots]);
  const layoutRestriction=workflow!=="direct"||mode!=="mixed"||hasAutoQuantities||floorPallets
    ? tr("当前只支持从结果页比较固定数量、无底托的直装订单。","Result-page comparison currently supports fixed-quantity direct loading without floor pallets.")
    : layoutSnapshots.some(plan=>plan.deliveryIdentity||plan.placements.some(p=>p.locked))
      ? tr("已登记或锁定箱位的方案不能在此替换。","Issued plans or plans with locked positions cannot be replaced here.")
      : !sameStop||layoutSnapshots.some(plan=>plan.accessConfig?.maneuver||plan.handlingTasks?.length)
        ? tr("多站或设有装卸任务的方案不能在此自动替换。","Plans with multiple stops or configured handling tasks cannot be replaced here.")
        : null;
  const compareLayouts=(target?:ResultLayout)=>{
    if(layoutRestriction||upgradesDisabled||dirty||!resultBundle||activeRequestRef.current)return;
    const revision=inputRevisionRef.current;
    const sourceBundle=resultBundle;
    if(resultLayoutCache.current.revision!==revision){resultLayoutCache.current={revision,plans:{}};trialCopies.current={};}
    const plans=resultLayoutCache.current.plans;
    const sourceLayout=loadingRules.layout;
    const currentStrategy=strategyRef.current;
    const inspect=(bundle:PackingResult|null, layout:ResultLayout):LayoutStrategyChecks=>({
      practical:reviewResultLayoutStrategy(resultLayoutSnapshot(bundle,"practical")??null,layout,enteredProducts,"practical"),
      maximum:reviewResultLayoutStrategy(resultLayoutSnapshot(bundle,"maximum")??null,layout,enteredProducts,"maximum"),
    });
    // Recheck the original before caching it; restored plans are not trusted based on a label.
    trialCopies.current[sourceLayout]=sourceBundle;
    const sourceCheck=layoutReviews[sourceLayout]??inspect(sourceBundle,sourceLayout);
    if(sourceCheck.practical.ok||sourceCheck.maximum.ok)plans[sourceLayout]=sourceBundle;
    const reviewedLayouts={...layoutReviews,[sourceLayout]:sourceCheck};
    setLayoutReviews(old=>({...old,[sourceLayout]:sourceCheck}));
    const adopt=(choice:LayoutCacheChoice,layout:ResultLayout)=>{
      if(inputRevisionRef.current!==revision||choice.action!=="adopt")return;
      const next={...loadingRules,layout};
      setLoadingRules(next);
      persistDraft({loadingRules:next});
      setResultPane("view");
      setLayoutAdoption(choice.bundle);
      setResultBundle(choice.bundle);
      presentPlan(choice.bundle);
      setStatus("done");
      setMessage("布局已切换。排布筛查通过不等于允许运输，仍须核对承载与固定。");
    };
    if(target===sourceLayout)return;
    const trialCheck=target&&reviewedLayouts[target]?.[currentStrategy];
    if(target&&trialCheck&&!trialCheck.ok&&!trialCheck.issues.includes("incomplete")){
      const copy=resultLayoutSnapshot(trialCopies.current[target],currentStrategy);
      if(copy){setInspection({layout:target,plan:copy});return;}
    }
    const existing=target ? plans[target] : undefined;
    if(target&&existing){
      const choice=chooseCachedResultLayout(existing,layoutReviews[target]??inspect(existing,target),currentStrategy);
      if(choice.action==="adopt"){adopt(choice,target);return;}
      // A missing read-only copy can be rebuilt by retrying this layout.
      // A legacy or interrupted run may have saved only the other strategy.
    }
    const todo=target?[target]:RESULT_LAYOUTS.map(x=>x.id).filter(layout=>layout!==sourceLayout&&
      (!layoutReviews[layout]||layoutReviews[layout]?.[currentStrategy].issues.includes("incomplete")));
    if(!todo.length)return;
    let delivery: PackingRequest["delivery"];
    try {delivery=orderDelivery(enteredProducts,sourceBundle.delivery??result?.delivery);}
    catch {setMessage("订单与方案的站次资料不一致，已保留当前方案。","error");return;}
    const testNext=()=>{
      if(inputRevisionRef.current!==revision)return;
      const layout=todo.shift();
      if(!layout){setLayoutTrial(null);setStatus(sourceBundle.validation.valid?"done":"error");
        setMessage("布局试算已完成；只有通过筛查的布局可以切换。");return;}
      setLayoutTrial(layout);
      submitPacking({...capacityRequest,delivery,accessConfig:result?.accessConfig,products:enteredProducts,loadingRules:{...loadingRules,layout}},
        "正在试算布局，原方案和导出坐标保持不变。",(bundle)=>{
          if(inputRevisionRef.current!==revision)return;
          const checks=inspect(bundle,layout);
          const oldPlans=plans[layout],oldChecks=reviewedLayouts[layout];
          const screenedPlans:NonNullable<PackingResult["strategyPlans"]>={};
          const peers=Object.entries(plans).filter(([key])=>key!==layout);
          for(const name of ["practical","maximum"] as const){
            const previous=resultLayoutSnapshot(oldPlans,name);
            if(previous&&oldChecks?.[name].ok){
              // Retry only the missing strategy; don't replace a cached safe layout's coordinates.
              checks[name]=oldChecks[name];
              screenedPlans[name]=previous;
              continue;
            }
            const next=resultLayoutSnapshot(bundle,name);
            if(!checks[name].ok||!next)continue;
            if(peers.some(([key,other])=>{
              const review=reviewedLayouts[key as ResultLayout];
              const prev=resultLayoutSnapshot(other,name);
              return !!prev&&!!review?.[name].ok&&samePhysicalSlots(prev,next);
            }))checks[name]={...checks[name],ok:false,issues:["duplicate"]};
            else screenedPlans[name]=next;
          }
          trialCopies.current[layout]=bundle??undefined;
          reviewedLayouts[layout]=checks;
          setLayoutReviews(old=>({...old,[layout]:checks}));
          const base=screenedPlans[currentStrategy]??screenedPlans.practical??screenedPlans.maximum;
          const screened=base?{...base,strategyPlans:screenedPlans}:null;
          if(screened)plans[layout]=screened;
          if(!target){testNext();return;}
          setLayoutTrial(null);
          if(screened){
            const choice=chooseCachedResultLayout(screened,checks,currentStrategy);
            if(choice.action==="adopt"){adopt(choice,layout);return;}
          }
          setStatus(sourceBundle.validation.valid?"done":"error");
          const copy=resultLayoutSnapshot(bundle,currentStrategy);
          if(copy&&!checks[currentStrategy].issues.includes("incomplete"))setInspection({layout,plan:copy});
          setMessage("该布局未通过筛查，现有方案和导出坐标未改变。");
        });
    };
    testNext();
  };

  const bridges=useMemo(()=>result && gapReport?.complete && gapReport.supportReview?.spanning
    ?sharedSupports(result.placements):[],[result,gapReport]);
  const markerDisabled=!!planEditor?.enabled||upgradesDisabled||dirty;
  const reviewFocus=reviewPick&&reviewPick.planId===result?.id&&reviewPick.fingerprint===currentPlanFingerprint&&
      !markerDisabled&&!isPlaying&&packingProgress===result.placements.length&&
      result.placements.every(b=>visibleProducts.has(b.productId))
    ?resolveReviewFocus(gapReport,bridges,reviewPick.pick):undefined;
  const locateReview=(pick:ReviewPick|null,scroll=true)=>{
    if(!pick){setReviewPick(null);return;}
    if(!result||markerDisabled||!currentPlanFingerprint)return;
    const next=resolveReviewFocus(gapReport,bridges,pick);
    if(!next)return;
    setReviewPick({planId:result.id,fingerprint:currentPlanFingerprint,pick});
    setIsPlaying(false);
    setPackingProgress(result.placements.length);
    setVisibleProducts(new Set(result.placements.map(box=>box.productId)));
    requestSceneLocate(next.kind==="gap"?next.gap.cartonId:next.bridge.box.id);
    setViewRevision(v=>v+1);
    if(scroll)scrollTo("result");
  };
  const fleetRequest: PackingRequest = {delivery:orderDelivery(activeProducts,Object.fromEntries(Object.entries(result?.delivery??{}).filter(([id])=>activeProducts.some(p=>p.id===id&&!p.orderLine)))),accessConfig:result?.accessConfig??(demoOrder&&workflow==="palletized"?DEMO_ACCESS:undefined), floorPallets, loadingRules, mode, strategy, practicalTargetUtilization: practicalTargetPercent / 100, container, clearance, products: activeProducts };

  const downloadExcelTemplate = async () => {
    setMessage(sheetLabels.progress);
    try {
      const { createSpreadsheetTemplate } = await import("../lib/packing/spreadsheet");
      const bytes = await createSpreadsheetTemplate(language, sheetExample, lengthUnit, weightUnit);
      downloadFile(`CargoFit-${sheetLabels[sheetExample]}.xlsx`, bytes as BlobPart, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      setMessage(orderSheetLabels(getAppLanguage()).done, "done");
    } catch {
      setMessage(orderSheetLabels(getAppLanguage()).error, "error");
    }
  };
  const downloadPackingListExcel = async () => {
    if (!canExport || !result) return;
    setMessage(tr("正在生成标准外贸装箱单 Excel…", "Generating commercial Packing List Excel…"));
    const exportLanguage=getAppLanguage();
    try {
      const { createPackingListWorkbook } = await import("../lib/packing/packing-list-export");
      const bytes = await createPackingListWorkbook(result, activeProducts, {
        draftStamp: releasePolicy.draftStamp,
        locale: exportLanguage, localizedSheetNames: true,
      });
      const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = humanExportFilename(exportLanguage,"packingList",result.container.id,releasePolicy.draftStamp);
      document.body.appendChild(a);
      a.click();
      a.remove();
      setMessage(tr("外贸装箱单已导出。", "Commercial Packing List exported."), "done");
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : tr("装箱单导出失败。", "Packing List export failed."), "error");
    }
  };
  const downloadPdf = async () => { if(!canExport||!result)return;setExportingPdf(true);try{const {downloadPdfGuide}=await import("../lib/packing/pdf-guide");await downloadPdfGuide(result,getAppLanguage(),activeProducts,{draftStamp:releasePolicy.draftStamp,reasonZh:releasePolicy.formalBlockReasonZh,reasonEn:releasePolicy.formalBlockReasonEn},{lengthUnit,weightUnit});}catch(e){setMessage(e instanceof Error?e.message:tr("PDF 导出失败。","The PDF could not be exported."), "error");}finally{setExportingPdf(false);} };
  const loadIndustryCase = (example: Pick<IndustryCase, "container" | "products"> & {onePallet?:PalletBuildOptions}, step: WorkflowStep = 1) => {
    setRestoredLocalDraft(false);setToolsOpen(false);setPreparedPalletLayout(undefined);setWorkflowStep(step);modePackagingDrafts.current={};setPalletSetupSpec("primary");palletDraftRef.current=null;rulesDraftRef.current=null;clearNumericDraftErrors();setMode("mixed");setLoadingWorkflow(example.onePallet?"pallet-only":"direct");if(example.onePallet)setPalletBuild(example.onePallet);setContainer({...example.container});setProducts(example.products.map(p=>({...p})));setFloorPallets(undefined);setLoadingRules({...DEFAULT_LOADING_RULES});setCartonExpansionPercent(0);setClearance(example.onePallet?0:10);setProductPage(0);setAutoCalculate(false);setPracticalTargetPercent(recommendedPracticalTarget(example.container)*100);markDirty();scrollTo("workspace");
  };

  // Both the public demo link and the in-app case library replace a persisted draft.
  const confirmIndustryCase = useCallback((input: Pick<IndustryCase, "container" | "products"> & {onePallet?:PalletBuildOptions}) => {
    setWorkspaceConfirmation({
      kind: "case",
      input,
      // A preset can open before the saved locale has finished loading.
      description: () => tr("载入案例将替换本机当前草稿；取消可继续原工作。", "Loading this case replaces the current draft. Cancel to continue your current work."),
    });
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    const url = new URL(window.location.href);
    const source = url.searchParams.get("transfer");
    const token = url.searchParams.get("token");
    const example = url.searchParams.get("demo") ?? url.searchParams.get("preset");
    if (!source && !example) return;
    const timer = window.setTimeout(() => {
      url.searchParams.delete("transfer");
      url.searchParams.delete("token");
      url.searchParams.delete("demo");
      url.searchParams.delete("preset");
      window.history.replaceState(window.history.state, "", url);
      if (example) {
        if (Object.hasOwn(PUBLIC_WORKBENCH_CASES, example)) {
          confirmIndustryCase(PUBLIC_WORKBENCH_CASES[example]);
        } else {
          setMessage(tr("未找到对应案例「{0}」，已保留当前草稿。", "Unknown case preset \"{0}\"; current draft preserved.", [example]), "error");
        }
        return;
      }
      if (!source) return;
      try {
        const consumedRaw = sessionStorage.getItem(TOOL_TRANSFER_CONSUMED_KEY);
        const consumed: string[] = consumedRaw ? (JSON.parse(consumedRaw) as string[]) : [];
        const stored = sessionStorage.getItem(TOOL_TRANSFER_KEY);
        const parsed = parseToolTransferDetailed(stored, source, token, consumed);
        if (!parsed.ok) {
          setMessage({transferFailure:parsed.reason}, "error");
          return;
        }
        sessionStorage.removeItem(TOOL_TRANSFER_KEY);
        if (token) {
          try {
            sessionStorage.setItem(TOOL_TRANSFER_CONSUMED_KEY, JSON.stringify([...consumed.slice(-19), token]));
          } catch {}
        }
        const transfer = parsed.transfer;
        const target = TRANSPORT_PRESETS.find((preset) => preset.id === transfer.containerId) ?? TRANSPORT_PRESETS[0];
        if (!target) throw new Error("Invalid container preset");
        const boxMeta = transfer.boxType ? ` [${transfer.boxType}]` : "";
        const isPallet=source==="pallet-stacking-calculator";
        const onePallet=isPallet?onePalletHandoff(transfer.onePallet,transfer.quantity):null;
        if(isPallet&&!onePallet)throw Error("Pallet parameters unavailable");
        const product = {
          ...createProduct(0),
          ...(onePallet?{rotationPolicy:"upright" as const, stackable:true, maxStackLayers:0}:{}),
          sku: transfer.sku || createProduct(0).sku,
          name: (transfer.name || tr("计算器导入纸箱", "Carton from calculator")) + boxMeta,
          length: transfer.length,
          width: transfer.width,
          height: transfer.height,
          quantity: transfer.quantity,
          weight: transfer.weight,
          declaredVolumeCbm: undefined,
        };
        setWorkspaceConfirmation({
          kind: "tool",
          description: () => onePallet && transfer.onePallet ? onePalletSummary(getAppLanguage(),transfer.onePallet,product.sku,[transfer.length,transfer.width,transfer.height].join(" × "),transfer.weight,transfer.quantity) : quickTransferSummary(getAppLanguage(),target,product),
          input: { container: target, products: [product], ...(onePallet?{onePallet}:{}) },
        });
      } catch {
        setMessage({transferFailure:"invalid"}, "error");
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [hydrated, setMessage, confirmIndustryCase]);

  const receivePalletDraft=useCallback((value:FloorPalletConfig|undefined,invalid:boolean)=>{
    const previous=palletDraftRef.current;
    if(previous && (JSON.stringify(previous.value)!==JSON.stringify(value)||previous.invalid!==invalid)) markDirty();
    palletDraftRef.current={value,invalid};setSetupInvalid(invalid);
  },[markDirty]);
  const receiveRulesDraft=useCallback((rules:LoadingRules,nextProducts:ProductInput[])=>{
    const previous=rulesDraftRef.current;
    if(previous && (JSON.stringify(previous.rules)!==JSON.stringify(rules)||JSON.stringify(previous.products)!==JSON.stringify(nextProducts))) markDirty();
    rulesDraftRef.current={rules,products:nextProducts};
    if (isPalletWorkflow) setPreviewRuleDraft(current=>current?.rules===rules&&current.products===nextProducts?current:{rules,products:nextProducts});
  },[isPalletWorkflow,markDirty]);
  const commitSetup=()=>{
    const base=palletDraftRef.current;
    const rules=rulesDraftRef.current;
    if(base?.invalid){setMessage("托盘参数尚未完成，请先修正。");return false;}
    const patch={floorPallets:base?base.value:floorPallets,loadingRules:rules?.rules??loadingRules,products:rules?.products??products};
    setFloorPallets(patch.floorPallets);setLoadingRules(patch.loadingRules);setProducts(patch.products);persistDraft(patch);
    return true;
  };
  const selectWorkflow=(next:LoadingWorkflow)=>{
    if(workflow===next)return;
    commitPendingDimensions();
    clearNumericDraftErrors();
    palletDraftRef.current=null;
    setSetupInvalid(false);
    if(workflow==="palletized"||workflow==="pallet-only")modePackagingDrafts.current[workflow]={build:palletBuild,layout:preparedPalletLayout};
    if(next==="palletized"||next==="pallet-only"){
      if(next==="pallet-only"&&!modePackagingDrafts.current.palletized&&workflow!=="pallet-only")modePackagingDrafts.current.palletized={build:palletBuild};
      const saved=modePackagingDrafts.current[next];
      const shared=palletBuild;
      setPalletBuild(saved?.build??(next==="pallet-only"?palletOnlyDefaults(shared):shared));
      setPreparedPalletLayout(saved?.layout);
    }
    setLoadingWorkflow(next);
    setMode(next==="single-capacity"?"single":"mixed");
    markDirty();
  };
  const mixEligible=mode==="mixed"&&(workflow==="direct"||workflow==="palletized");
  const canMix=mixEligible&&!!result&&!dirty&&status!=="working"&&!resultAudit?.hasErrors&&!hasPendingDimensionChanges&&!invalidNumericFields.size;
  const maxUnlockedStep = canMix ? 8 : Math.min(7,Math.max(workflowStep, maxReachedStep, result ? 7 : 1)) as WorkflowStep;
  const goToStep=(step:WorkflowStep,anchor?:string,focusDestination=false)=>{
    if (orderImportActive.current) return false;
    setToolsOpen(false);
    const maxAllowedStep = Math.max(maxUnlockedStep, simpleMode && workflowStep === 1 ? 3 : workflowStep + 1);
    if(step===8&&!canMix)return false;
    if(step===8)setMixOpened(true);
    if(step>maxAllowedStep){
      setMessage({source:"请按顺序完成当前步骤。",english:"Complete the steps in order."});
      return false;
    }
    if(step===7&&step!==workflowStep)setResultPane("view");
    if(step===workflowStep){
      if(anchor) window.requestAnimationFrame(()=>scrollTo(anchor,focusDestination));
      return true;
    }
    if(step===7&&!result){setMessage({source:"请在「核对计算」开始计算。",english:"Start the calculation in Review."});return false;}
    if(step>workflowStep&&invalidNumericFields.size){setMessage({source:"请先修正标红的输入。",english:"Correct the highlighted inputs to continue."});return false;}
    if(step>workflowStep){
      if(workflowStep===1&&workflow!=="pallet-only"){
        const issue=validateContainerInput(container,clearance);
        if(issue){setMessage(issue,"error");return false;}
      }
      if(workflowStep===3){
        const issue=validateInputs();
        if(issue){setMessage(issue,"error");return false;}
      }
      if(workflowStep===4&&isPalletWorkflow&&(palletRecipePending||!palletPreviewReady)){
        setMessage({source:"请先完成并核对打托预览。",english:"Complete and check the pallet preview first."});
        return false;
      }
    }
    if(workflowStep>=2&&workflowStep<=5){
      if(!palletDraftRef.current?.invalid)commitSetup();
      else if(step>workflowStep){setMessage({source:"请先修正底层托盘参数。",english:"Correct the floor pallet settings to continue."});return false;}
    }
    if(step!==7&&status==="working"){
      clearActiveCalculation();
      setLayoutTrial(null);
      setStatus(layoutTrial&&result?.validation.valid?"done":"idle");
      setMessage(layoutTrial?"已停止布局试算，原方案未改变。":tr("已暂停计算，可继续修改配置。"));
    }
    if(step<workflowStep&&invalidNumericFields.size)clearNumericDraftErrors();
    palletDraftRef.current=null;rulesDraftRef.current=null;setSetupInvalid(false);setPreviewRuleDraft(null);
    if(step===4)setPalletPreviewReady(false);
    if(workflowStep===3)setKitRows(null);
    if(simpleMode&&!isSimpleStep(step))setSimpleMode(false);
    stepScrollTarget.current=anchor?null:step;
    setWorkflowStep(step);
    if(anchor) window.requestAnimationFrame(()=>scrollTo(anchor,focusDestination));
    return true;
  };
  const toggleSimpleMode=()=>{
    if(simpleMode){setSimpleMode(false);return;}
    const target=modeSwitchTarget(simpleMode,workflowStep);
    if(target!==workflowStep){
      if(invalidNumericFields.size||hasPendingDimensionChanges||setupInvalid||palletRecipePending||palletDraftRef.current?.invalid){
        setMessage({source:"请先完成当前输入或打托预览，再切换模式。",english:"Finish the current inputs or pallet preview before switching modes."});return;
      }
      if(!goToStep(target))return;
    }
    setSimpleMode(true);
  };
  const tutorialAction = (target: GuideTarget): string|undefined => {
    if(target==="files"||target==="account"){
      window.requestAnimationFrame(()=>{
        if(target==="account") accountButton.current?.click();
        else if(fileMenu.current) {
          fileMenu.current.open = true;
          fileMenu.current.querySelector("summary")?.focus();
        }
      });
      return;
    }
    if(target==="projects"||target==="loading"||target==="delivery"){
      setToolGroup(target);
      setToolsOpen(true);setToolsVisited(true);
      scrollTo("workflow-tools",true);
      return;
    }
    if(workflowStep===4&&palletRecipePending){
      return tr("请先在「布置预览」采用或取消本次打托预览。","Apply or cancel the pending pallet preview in Layout first.");
    }
    if((target==="recipe"||target==="packaging"||target==="pallet-preview")&&!isPalletWorkflow){
      return tr("请先在「选柜型」选择「先打托再装柜」或「只打托」。","Choose Palletize then load or Palletize only under Container first.");
    }
    if(target==="planning-targets"&&workflow==="pallet-only"){
      return tr("在第1步「装载方式」选择包含装柜的装载方式后，可设置体积和载重目标。","Choose a container loading method under Workflow to set volume and payload targets.");
    }
    const destinations = {
      products:[3,"products"], setup:[1,"workspace"], recipe:[4,preparedPalletLayout?"pallet-build-preview":"pallet-recipe"],
      "pallet-preview":[4,"pallet-build-preview"],
      packaging:[2,"packaging-settings"], rules:[5,"loading-rules"], "planning-targets":[5,"planning-targets"], review:[7,"result"],
      checks:[7,"plan-review"], pallets:[7,"loaded-pallets"], coordinates:[7,"coordinates"],
    } as const;
    const [step,anchor] = destinations[target];
    if(step===7&&(!result||target==="pallets"&&!result.pallets?.length&&!result.palletization?.looseQuantities)){
      return target==="pallets"
        ? tr("先计算包含托盘的方案，再打开整托清单。","Calculate a plan with pallet loads first.")
        : tr("先在「核对计算」计算方案，再查看结果。","Calculate the load plan in Review first.");
    }
    if(!goToStep(step,anchor,true)) return tr("请先完成工作区内待修正的输入。","Complete the highlighted workspace inputs first.");
  };
  const startExpressCalculation=()=>{
    if (orderImportActive.current) return;
    if(palletRecipePending){setMessage({source:"请先采用或取消本次打托预览。",english:"Apply or cancel the pending pallet preview first."});return;}
    if(!commitSetup())return;
    const error=validateInputs();
    if(error){setStatus("error");setMessage(error);return;}
    setResultPane("view");setWorkflowStep(7);setAutoCalculate(false);setManualRun(v=>v+1);
    window.requestAnimationFrame(()=>document.getElementById("workflow-navigation")?.scrollIntoView({behavior:"smooth",block:"start"}));
  };
  const applyRoleWorkbench=(role:"quick"|"pro"|"packaging"|"field"|"enterprise"|"developer")=>{
    setRolePreset(role);
    setToolsOpen(false);
    if(role==="quick"){
      setSimpleMode(true);
      selectWorkflow("direct");
      setWorkflowStep(1);
    }else if(role==="pro"){
      setSimpleMode(false);
      selectWorkflow("palletized");
      setWorkflowStep(1);
    }else if(role==="packaging"){
      setSimpleMode(false);
      selectWorkflow("palletized");
      setWorkflowStep(2);
    }else if(role==="field"){
      setSimpleMode(false);
      if(result){
        setWorkflowStep(7);
        setResultPane("exports");
      }else{
        startExpressCalculation();
      }
    }else if(role==="enterprise"){
      setSimpleMode(false);
      if(result){
        setWorkflowStep(7);
        setResultPane("exports");
      }else{
        startExpressCalculation();
      }
    }else if(role==="developer"){
      setSimpleMode(false);
      if(result){setWorkflowStep(7);setResultPane("exports");}else{startExpressCalculation();}
    }
  };
  const quickStartScenario=(presetId:string,nextWorkflow:"direct"|"palletized",targetStep:WorkflowStep)=>{
    const preset=TRANSPORT_PRESETS.find(item=>item.id===presetId);
    if(preset){selectPreset(preset.id);}
    selectWorkflow(nextWorkflow);
    if(!isSimpleStep(targetStep))setSimpleMode(false);
    setWorkflowStep(targetStep);
  };
  const startConfiguredCalculation=()=>{
    if(workflowStep!==6||orderImportActive.current)return;
    if(palletRecipePending){setMessage({source:"请先采用或取消本次打托预览。",english:"Apply or cancel the pending pallet preview first."});return;}
    if(!commitSetup())return;
    const error=validateInputs();
    if(error){setStatus("error");setMessage(error);return;}
    setResultPane("view");setWorkflowStep(7);setAutoCalculate(false);setManualRun(v=>v+1);
    window.requestAnimationFrame(()=>document.getElementById("workflow-navigation")?.scrollIntoView({behavior:"smooth",block:"start"}));
  };
  const releasePolicy = useWorkbenchReleasePolicy(result, resultAudit, planReview ?? null, dirty, hasPendingDimensionChanges, importingOrder);
  const canExport = releasePolicy.canExportDraft && !reviewPending && !reviewUnavailable;
  useEffect(() => {
    coordinateRevision.current++;
  }, [result, canExport, releasePolicy.draftStamp]);
  const activeReview=reviewPending||reviewUnavailable||dirty||hasPendingDimensionChanges||importingOrder ? undefined : planReview ?? undefined;
  const canFormalRelease = releasePolicy.canFormalRelease;
  const printDraftStamp = result && releasePolicy.canExportDraft && !canFormalRelease && releasePolicy.tier === "draft-only"
    && (releasePolicy.draftStamp === "DRAFT_REVIEW_FAILED" || releasePolicy.draftStamp === "DRAFT_UNVERIFIED")
    ? releasePolicy.draftStamp
    : undefined;
  const planDownloadBlock = canExport ? undefined
    : importingOrder ? tr("订单正在导入，完成后可重新计算。","Wait for the order to finish importing before calculating again.")
    : status==="working" ? tr("方案正在计算，完成后可打印或导出。", "The plan is calculating. Print and export become available when it is ready.")
    : reviewPending || reviewUnavailable ? tr("本方案的工程复核尚未完成，暂不可导出。","Engineering review for this plan is incomplete; export is unavailable.")
    : !result ? tr("先计算装柜方案，即可打印或导出。", "Calculate a load plan to print or export it.")
    : dirty || hasPendingDimensionChanges ? tr("输入已修改，重新计算后可导出。", "Recalculate after editing to export the plan.")
    : tr("方案通过校验且有装入货物后可导出。", "Export is available for a validated plan with loaded cargo.");
  const noticeStatus = notice.status ?? status;
  const message = notice.text;
  const noticeText = typeof message==="string"?trText(message)
    : "taskFailure" in message ? task(message.taskFailure)
    : "reviewFailure" in message ? reviewTabText(language)[message.reviewFailure]
    : "transferFailure" in message ? transferWarning(message.transferFailure,language)
    : "source" in message
      ? translateUi(message.source,language,message.english).replace("{0}",()=>{
          const sku=message.sku?.trim()||tr("未命名产品");
          return language==="ar"?`\u2068${sku}\u2069`:sku;
        })
      : "kind" in message ? <FieldNoticeText message={message}/> : renderCalculationNotice(message,language);
  const workStatus = <section className="status-strip" data-status={noticeStatus} aria-live="polite">
    <div className={`status-dot status-${noticeStatus}`} />
    <span>{noticeText}</span>
    {noticeStatus === "working" ? <LoaderCircle size={16} className="spin" /> : noticeStatus === "done" ? <CheckCircle2 size={16} /> : noticeStatus === "error" ? <CircleAlert size={16} /> : null}
  </section>;
  const needsPalletRecipe = mode==="mixed"&&workflow==="palletized"&&!preparedPalletLayout&&!dirty&&!result?.deliveryIdentity&&!result?.pallets?.some(p=>p.measuredEnvelope)&&
    oneLayerPalletCeilings(capacityRequest,result).some(s=>palletSpecifications(palletBuild).some(spec=>spec.id===s.id));
  const reviewPalletRecipe=()=>{
      setResultPane("optimize");
      setMessage({source:"当前尺寸只能放一层。请在下方确认打托预览，再点击“采用此打托并重新计算”。",english:"Current dimensions allow only one layer. Review the pallet preview below and apply it to recalculate."});
      scrollTo("pallet-recipe",true);
  };
  const recalculatePlan=()=>{
    if(orderImportActive.current||palletRecipePending||!commitSetup())return;
    const error=validateInputs();
    if(error){setStatus("error");setMessage(error);return;}
    setManualRun(v=>v+1);
  };
  const capacityTrial=mode==="mixed"&&workflow!=="pallet-only"?<OrderCapacityTrial request={capacityRequest} plan={dirty?null:result} measuredEnvelope={!!result?.pallets?.some(p=>p.measuredEnvelope)} volume={targetVolumePercent/100} weight={targetWeightPercent/100} disabled={upgradesDisabled||setupInvalid} canApply={!result?.deliveryIdentity&&!hasManualPreparation}
    adoptionBlockedReason={hasManualPreparation?tr("当前使用人工托内布置。恢复自动打托后可采用试算结果。","The manual pallet layout is active. Return to automatic palletizing to adopt trial results."):undefined}
    onApply={next=>applyCapacityStock(expandedOrder ? withNominalCartonSizes(next,products) : next)} onApplyBuild={applyPalletBuildTrial} onRecalculateCurrent={()=>setManualRun(v=>v+1)} onDesignPallet={(specId,patch)=>{
    if(hasManualPreparation)return;
    if(patch){const next=withPalletRecipe(palletBuild,specId,patch,activeProducts);setPalletBuild(next);persistDraft({palletBuild:next});markDirty();}
    setPalletSetupSpec(specId);
    goToStep(4,"pallet-recipe");
  }}/>:null;
  const canOpenFleet=mode==="mixed"&&workflow!=="pallet-only"&&!upgradesDisabled&&!setupInvalid;
  const openFleet=()=>{
    setToolGroup("loading");setToolsOpen(true);setToolsVisited(true);setMobileMenuOpen(false);
    visitTarget(()=>document.querySelector<HTMLDetailsElement>(".fleet-workspace"),panel=>{
      revealDetails(panel);
      panel.querySelector("summary")?.focus({preventScroll:true});
      panel.scrollIntoView({block:"start"});
    });
  };
  const openTrial=capacityTrial&&!result?.deliveryIdentity&&!hasManualPreparation?()=>scrollTo("loading-diagnosis",true):undefined;
  const openLoadDiagnosis=()=>{
    if(result?.palletization&&capacityTrial){scrollTo("loading-diagnosis");return;}
    setToolGroup("loading");
    setToolsOpen(true);setToolsVisited(true);
    scrollTo("unloaded-reasons",true);
  };

  function adoptDeckLayout(next:PackingResult){
    const layout=captureRevisedDecks(next,activeProducts);
    adoptManualPlan(next);
    if(layout){setPreparedPalletLayout(layout);persistDraft({preparedPalletLayout:layout});}
  }
  const resultAngles=useMemo(()=>!result||dirty?[]:[...new Set([...(result.pallets??[]),...result.placements]
    .flatMap(item=>hasTilt(item)?[poseLabel(item)]:item.yawDeg?[item.yawDeg+"°"]:[]))].sort((a,b)=>a.localeCompare(b,"en",{numeric:true})),[result,dirty]);
  const openStudio=<button type="button" data-testid="free-placement" className="button studio-entry" disabled={!workbenchReady||upgradesDisabled||studioOpen}
    onClick={()=>{setIsPlaying(false);setStudioOpen(true);}}><Move3d size={17} aria-hidden="true"/>{studioTitles[language]}</button>;
  function finishStudio(doc:StudioState,plan?:PackingResult){
    const {request,nominal,expansion}=doc;
    const workflow=plan?.workflow??request.workflow??"direct";
    const build=plan?.palletBuild??request.palletBuild;
    if(plan)assertPlanAdoption(plan,request.products,workflow);
    setStudioGroups(plan?{planId:plan.id,groups:Object.fromEntries(doc.items.flatMap(i=>!i.staged&&i.group&&i.kind==="box"&&!i.palletIds?.length?[[i.id,i.group]]:[]))}:undefined);
    const inputs={products:nominal,mode:request.mode,workflow,container:request.container,clearance:request.clearance,
      cartonExpansionPercent:expansion,floorPallets:plan?.floorPallets??request.floorPallets,
      preparedPalletLayout:plan?captureRevisedDecks(plan,request.products)??(doc.source?.palletization?preparedPalletLayout:undefined):undefined,
      palletBuild:build??DEFAULT_PALLET_BUILD,strategy:plan?.strategy??strategy};
    clearActiveCalculation();setAutoCalculate(false);clearNumericDraftErrors();
    inputRevisionRef.current+=1;resultLayoutCache.current={revision:inputRevisionRef.current,plans:{}};
    trialCopies.current={};setInspection(null);setLayoutReviews({});setLayoutAdoption(null);setLayoutTrial(null);
    setLoadingWorkflow(workflow);setProducts(nominal);setMode(inputs.mode);setCartonExpansionPercent(expansion);
    setFloorPallets(inputs.floorPallets);setPreparedPalletLayout(inputs.preparedPalletLayout);setPalletBuild(inputs.palletBuild);
    setStrategy(inputs.strategy);strategyRef.current=inputs.strategy;
    palletDraftRef.current=null;rulesDraftRef.current=null;modePackagingDrafts.current={};
    setToolsOpen(false);setResultPane("view");setStudioOpen(false);
    persistDraft(inputs);setResultBundle(plan??null);setDirty(!plan);setWorkflowStep(plan?7:3);
    if(plan){
      displayedPlanIdRef.current=null;presentPlan(plan);setStatus("done");
      setMessage("已采用手动方案，三维、指标和导出已同步；自动重算已暂停。");
    }else {setStatus("idle");setMessage("");}
    requestAnimationFrame(()=>window.scrollTo(0,0));
  }

  return (
    <WorkbenchUnits.Provider value={{lengthUnit,weightUnit}}>
    <WizardGpuSurfaces>
    <main className="app-shell compact-workspace cargo-workbench" data-workflow-step={workflowStep} data-loading-workflow={workflow} data-print-draft-stamp={printDraftStamp} aria-busy={!workbenchReady}>
      {studioOpen&&<Studio catalog={isPalletWorkflow?palletBuild:undefined} request={fleetRequest} source={workflowStep===7&&!dirty&&result?result:undefined}
        groups={workflowStep===7&&!dirty&&result&&studioGroups?.planId===result.id?studioGroups.groups:undefined}
        locked={!!result&&!dirty&&(!!result.deliveryIdentity||!!result.handlingTasks?.length||result.placements.some(i=>i.locked)||!!result.pallets?.some(i=>i.locked))}
        templates={<><button type="button" data-testid="studio-template-csv" onClick={downloadTemplate}>{sheetLabels.download.replace("%","CSV")}</button>
          <button type="button" data-testid="studio-template-xlsx" onClick={()=>void downloadExcelTemplate()}>{sheetLabels.download.replace("%","Excel")}</button></>}
        nominal={nominalProducts} expansion={cartonExpansionPercent} sample={demoOrder} colors={COLORS}
        onClose={()=>setStudioOpen(false)} onApply={finishStudio} onTable={doc=>{if(doc)finishStudio(doc);else {setStudioOpen(false);goToStep(3);}}}/>}
      <input hidden ref={manifestInput} type="file" accept=".xlsx" onChange={event=>{const file=event.target.files?.[0];if(file){setParsedManifest(undefined);setManifestFile(file);}event.target.value="";}}/>
      {manifestFile&&<ManifestLauncher file={manifestFile} parsed={parsedManifest} lengthUnit={lengthUnit} weightUnit={weightUnit} showLength={showLength} showWeight={showWeight} clearance={clearance} onClose={()=>{setManifestFile(null);setParsedManifest(undefined);}} download={downloadFile}/>}
      {inspection&&!dirty&&<LayoutInspection layout={inspection.layout} plan={inspection.plan} products={enteredProducts}
        onClose={()=>setInspection(null)}/>}
      {/* Keep a file selected during startup in front of pending link actions. */}
      {!manifestFile && workspaceConfirmation && <FeatureDialog
        title={workspaceConfirmation.kind==="restore" ? tr("确认恢复工作区") : workspaceConfirmation.kind==="tool" ? tr("导入计算器参数？", "Import calculator parameters?") : workspaceConfirmation.kind==="case" ? tr("载入行业案例？", "Load industry case?") : tr("载入示例？", "Load the example?")}
        onClose={()=>setWorkspaceConfirmation(null)}
        footer={<>
          <button type="button" className="button" data-dialog-autofocus onClick={()=>setWorkspaceConfirmation(null)}>{workspaceConfirmation.kind==="restore" ? tr("取消恢复") : tr("取消")}</button>
          <button type="button" className="button primary" onClick={()=>{
            setWorkspaceConfirmation(null);
            if ("input" in workspaceConfirmation) {
              clearActiveCalculation();
              setResultBundle(null);
              setStatus("idle");
              loadIndustryCase(workspaceConfirmation.input, 3);
              setMessage({source:"参数已导入，请核对箱规后计算。",english:"Parameters imported. Review the carton data before calculating."}, "done");
            } else {
              workspaceConfirmation.apply();
            }
          }}>{workspaceConfirmation.kind==="restore" ? tr("确认恢复") : workspaceConfirmation.kind==="tool" ? tr("导入参数", "Import parameters") : workspaceConfirmation.kind==="case" ? tr("载入案例", "Load case") : tr("载入示例")}</button>
        </>}>
        {workspaceConfirmation.fileName && <p className="workspace-confirm-file">{workspaceConfirmation.fileName}</p>}
        <p className="workspace-confirm-description">{typeof workspaceConfirmation.description === "function"
          ? workspaceConfirmation.description() : workspaceConfirmation.description}</p>
      </FeatureDialog>}
      <div className="app-main">
        <header className="topbar">
          <div className="workspace-brand"><span className="brand-mark"><Container size={22} aria-hidden="true"/></span>
            <h1>{tr("装柜智算")}</h1>
          </div>
          <button type="button" className="button ghost mobile-topbar-toggle" aria-expanded={mobileMenuOpen} aria-label={tr("展开或收起顶部菜单","Toggle topbar menu")} onClick={()=>setMobileMenuOpen(v=>!v)}>
            {mobileMenuOpen ? <X size={16} aria-hidden="true"/> : <Menu size={16} aria-hidden="true"/>}
            <span>{mobileMenuOpen ? tr("收起","Close") : tr("菜单","Menu")}</span>
          </button>
          <div className={`top-actions${mobileMenuOpen ? " is-mobile-open" : ""}`}>
            {isolatedReview?<span className="save-state is-dirty" data-testid="isolated-review">{reviewTabText(language).banner}</span>:
            <span className={`save-state ${dirty || hasPendingDimensionChanges ? "is-dirty" : ""} ${storageState === "error" ? "is-error" : ""}`} title={storageState === "error" ? tr("草稿未能保存","Draft could not be saved") : hasPendingDimensionChanges ? tr("尺寸录入中 · 尚未提交","Dimensions pending commit") : dirty ? tr("草稿自动保存 · 待重算","Draft saved · Recalculation pending") : tr("本机草稿已保存","Draft saved locally")}><Save size={15} />{storageState === "error" ? tr("草稿未能保存") : hasPendingDimensionChanges ? tr("尺寸录入中 · 尚未提交") : dirty ? tr("草稿自动保存 · 待重算") : tr("本机草稿已保存")}</span>}
            <WorkspaceFileMenu menuRef={fileMenu}
              backupBlocked={importingOrder || hasPendingDimensionChanges || invalidNumericFields.size > 0}
              restoreBlocked={importingOrder || hasPendingDimensionChanges}
              planBlockReason={planDownloadBlock}
              hasCoordinates={!dirty&&!!result?.validation.valid}
              onBackUp={backupWorkspace}
              onRestore={()=>workspaceInputRef.current?.click()}
              onPrint={printPlan}
              onExport={exportJson}
              onSample={requestLoadSample}
            />
            <input ref={workspaceInputRef} type="file" accept=".json,application/json" aria-label={tr("选择工作区备份文件")} hidden onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (file) void restoreWorkspace(file);
            }} />
            <CloudAccount buttonRef={accountButton} backup={workspaceBackup} disabled={upgradesDisabled}
              deferLink={!!manifestFile || !!workspaceConfirmation} onRestore={payload => {
              void restoreWorkspace(new File([payload], "CargoFit-cloud-workspace.json", { type: "application/json" }));
            }}/>
            <button type="button" className="button ghost topbar-cmd-btn topbar-compact-action" aria-haspopup="dialog" aria-expanded={commandOpen} aria-label={tr("打开命令搜索 (Ctrl+K)","Open command palette (Ctrl+K)")} title={tr("打开命令搜索 (Ctrl+K)","Open command palette (Ctrl+K)")} onClick={()=>setCommandOpen(true)}><Search size={14} aria-hidden="true"/><span>Ctrl+K</span></button>
            <button type="button" className="button ghost workspace-tools-entry topbar-laptop-action" title={tr("方案工具")} aria-expanded={toolsOpen} onClick={()=>{
              setToolsOpen(!toolsOpen);
              if(!toolsOpen){setToolsVisited(true);scrollTo("workflow-tools");}
            }}><Settings2 size={16}/>{tr("方案工具")}</button>
        <select className="topbar-unit-select" aria-label={tr("全局单位制","Global unit system")} title={tr("全局单位制","Global unit system")} value={globalUnitPreset} onChange={e=>applyGlobalUnitPreset(e.target.value)}>
              <option value="mm_kg">mm/kg</option>
              <option value="cm_kg">cm/kg</option>
              <option value="m_kg">m/kg</option>
              <option value="m_t">m/t</option>
              <option value="imperial">in/lb</option>
              <option value="ft_lb">ft/lb</option>
              {globalUnitPreset==="custom"&&<option value="custom" disabled>{lengthUnit}/{weightUnit}</option>}
            </select>
            <details className="workspace-other-menu workspace-units-menu" name="workspace-menus">
              <summary className="button ghost">{tr("更多单位","More units")}<ChevronDown size={14} aria-hidden="true"/></summary>
              <div className="workspace-file-panel workspace-compact-menu">
                <div className="unit-toolbar" role="group" aria-label={tr("自定义全局单位","Custom global units")}>
            <div>
              <strong>{tr("长度与重量","Length and weight")}</strong>
              <small>{tr("包装和标尺可输入当地小数格式；不要输入千位分隔符。","Packaging and ruler inputs accept local decimals. Enter numbers without thousands separators.")}</small>
            </div>
            <label>
              <span>{tr("长度")}</span>
              <select aria-label={tr("长度单位")} value={lengthUnit} onChange={(event) => {
                if (!isLengthUnit(event.target.value)) return;
                if(invalidNumericFields.size){setMessage("请先完成数字输入，再切换单位。");return;}
                commitPendingDimensions();clearNumericDraftErrors();
                setLengthUnit(event.target.value);
              }}>
                {LENGTH_UNIT_OPTIONS.map((option) => <option key={option.value} value={option.value}>{tr(option.label)}</option>)}
              </select>
            </label>
            <label>
              <span>{tr("重量")}</span>
              <select aria-label={tr("重量单位")} value={weightUnit} onChange={(event) => {
                if (!isWeightUnit(event.target.value)) return;
                if(invalidNumericFields.size){setMessage("请先完成数字输入，再切换单位。");return;}
                commitPendingDimensions();clearNumericDraftErrors();
                setWeightUnit(event.target.value);
              }}>
                {WEIGHT_UNIT_OPTIONS.map((option) => <option key={option.value} value={option.value}>{tr(option.label)}</option>)}
              </select>
            </label>
          </div>
              </div>
            </details>
            <button type="button" className="button ghost topbar-theme-btn" onClick={toggleTheme} aria-label={tr("切换深浅色主题","Toggle light/dark theme")} title={theme === "dark" ? tr("切换浅色模式","Switch to light mode") : tr("切换深色模式","Switch to dark mode")}>{theme === "dark" ? <Sun size={15}/> : <Moon size={15}/>}</button>
            <details className="workspace-other-menu workspace-role-menu" name="workspace-menus">
              <summary className="button ghost topbar-compact-action" title={tr("工作台","Workbench")}><Layers3 size={16} aria-hidden="true"/>{tr("工作台","Workbench")}<ChevronDown size={14} aria-hidden="true"/></summary>
              <div className="workspace-file-panel workspace-compact-menu" role="group" aria-label={tr("选择工作角色","Select role")}>
                {([
                  ["quick","快速测算","Quick Estimate"],["pro","专业装柜","Pro Loading"],
                  ["packaging","包装工程","Packaging Eng"],["field","现场执行","Field Execution"],
                  ["enterprise","企业管理","Enterprise"],["developer","开发者中心","Developer"],
                ] as const).map(([id,zh,en])=><button key={id} type="button" className="workspace-file-action"
                  aria-pressed={rolePreset===id} onClick={event=>{
                    const menu=event.currentTarget.closest("details");
                    if(menu){menu.open=false;menu.querySelector("summary")?.focus({preventScroll:true});}
                    applyRoleWorkbench(id);
                  }}>
                  <span>{tr(zh,en)}</span>{rolePreset===id&&<CheckCircle2 size={15} aria-hidden="true"/>}
                </button>)}
              </div>
            </details>
            <details className="workspace-other-menu workspace-resources" name="workspace-menus">
              <summary className="button ghost">{tr("资源","Resources")}<ChevronDown size={14} aria-hidden="true"/></summary>
              <nav className="workspace-file-panel workspace-compact-menu" aria-label={tr("装柜资源","Planning resources")}>
                <Link className="workspace-file-action" href="/tools"><PackageOpen size={16} aria-hidden="true"/>{tr("免费装柜工具","Free planning tools")}</Link>
                <Link className="workspace-file-action" href="/benchmarks" data-testid="ext-link-benchmarks"><Gauge size={16} aria-hidden="true"/>{tr("公开基准","Public benchmarks")}</Link>
                <Link className="workspace-file-action" href="/integrations" data-testid="ext-link-integrations"><FileJson size={16} aria-hidden="true"/>{tr("开发者中心与 API","Developer center and API")}</Link>
              </nav>
            </details>
        <div className="workspace-other-entry"/>
        <LearningHub guide={guide} onGuideChange={setGuide} onCase={confirmIndustryCase} onStep={tutorialAction} integration={()=>JSON.stringify({schema:"cargo-fit-integration-v1",units:{length:"mm",weight:"kg",volume:"mm3"},runtime:"local-web-worker",request:fleetRequest,result:result?{...result,strategyPlans:undefined}:null},null,2)}/>
          </div>
        </header>


        <CommandPalette open={commandOpen} onClose={()=>setCommandOpen(false)} items={[
          { id: "cmd-role-quick", group: tr("角色工作台","Workbench"), label: tr("切换角色：快速测算（极简 3 步 + 散箱）","Role: Quick Estimate (Simple 3-Step)"), keywords: "role quick simple fast 角色 快速", run: ()=>applyRoleWorkbench("quick") },
          { id: "cmd-role-pro", group: tr("角色工作台","Workbench"), label: tr("切换角色：专业装柜（专家 7 步 + 托盘）","Role: Pro Loading (Expert 7-Step)"), keywords: "role pro expert pallet 角色 专业", run: ()=>applyRoleWorkbench("pro") },
          { id: "cmd-role-packaging", group: tr("角色工作台","Workbench"), label: tr("切换角色：包装工程（直达包装与打托）","Role: Packaging Engineering (Step 2)"), keywords: "role packaging carton 角色 包装", run: ()=>applyRoleWorkbench("packaging") },
          { id: "cmd-role-field", group: tr("角色工作台","Workbench"), label: tr("切换角色：现场执行（装柜指导与交付）","Role: Field Execution (Step 7 Guide)"), keywords: "role field warehouse guide 角色 现场", run: ()=>applyRoleWorkbench("field") },
          { id: "cmd-role-enterprise", group: tr("角色工作台","Workbench"), label: tr("切换角色：企业管理", "Role: Enterprise Management"), keywords: "role enterprise manager 角色 企业 管理", run: ()=>applyRoleWorkbench("enterprise") },
          { id: "cmd-role-developer", group: tr("角色工作台","Workbench"), label: tr("切换角色：开发者中心（API / MCP / 自动化集成）","Role: Developer Center (API / MCP / Integration)"), keywords: "role developer api mcp integration 角色 开发", run: ()=>applyRoleWorkbench("developer") },
          { id: "cmd-demo", group: tr("快捷操作","Quick"), label: tr("一键示例出 3D 图","1-Click Demo 3D Plan"), keywords: "demo 3d example 示例 演示", disabled: !hydrated, run: requestDemoCalculation },
          {id:"cmd-step1",group:tr("向导步骤","Steps"),label:`1 · ${workflowStepLabel(1,workflow)}`,
            keywords:"container workflow step 1 柜型 选柜 装载方式",run:()=>goToStep(1)},
          {id:"cmd-step2",group:tr("向导步骤","Steps"),label:`2 · ${workflowStepLabel(2,workflow)}`,
            keywords:"floor packaging pallet step 2 底托 包装 打托",disabled:simpleMode||maxUnlockedStep<2,run:()=>goToStep(2)},
          {id:"cmd-step3",group:tr("向导步骤","Steps"),label:`${simpleMode?2:3} · ${workflowStepLabel(3,workflow)}`,
            keywords:"cargo sku step 3 货物 录入",disabled:maxUnlockedStep<3,run:()=>goToStep(3)},
          {id:"cmd-step7",group:tr("向导步骤","Steps"),label:`${simpleMode?3:7} · ${workflowStepLabel(7,workflow)}`,
            keywords:"results plan step 7 结果 方案",disabled:!result,run:()=>goToStep(7)},
          { id: "cmd-space", group: tr("工具与设置","Tools"), label: tr("打开装载空间库","Open Space Library"), keywords: "space library 40hq 20gp 空间 库", run: ()=>setShowTransport(true) },
          { id: "cmd-tools", group: tr("工具与设置","Tools"), label: tr("打开方案工具与算法基准","Open Plan Tools & Benchmarks"), keywords: "tools benchmark 工具 基准", run: ()=>{ setToolsOpen(true); setToolsVisited(true); } },
          { id: "cmd-theme", group: tr("工具与设置","Tools"), label: theme==="dark"?tr("切换浅色模式","Switch to Light Mode"):tr("切换深色模式","Switch to Dark Mode"), keywords: "theme dark light 深色 浅色 主题", run: toggleTheme },
          { id: "cmd-simple", group: tr("工具与设置","Tools"), label: simpleMode?tr("切换至专家 7 步模式","Switch to Expert 7-Step"):tr("切换至极简 3 步模式","Switch to Simple 3-Step"), keywords: "simple expert mode 极简 专家 模式", run: toggleSimpleMode },
          { id: "cmd-mm", group: tr("全局单位制","Units"), label: tr("切换单位为 mm / kg","Set Units: mm / kg"), keywords: "unit mm kg 单位 毫米 千克", run: ()=>applyGlobalUnitPreset("mm_kg") },
          { id: "cmd-cm", group: tr("全局单位制","Units"), label: tr("切换单位为 cm / kg","Set Units: cm / kg"), keywords: "unit cm kg 单位 厘米 千克", run: ()=>applyGlobalUnitPreset("cm_kg") },
          { id: "cmd-in", group: tr("全局单位制","Units"), label: tr("切换单位为 in / lb（英制）","Set Units: in / lb (Imperial)"), keywords: "unit imperial in lb 单位 英制 英寸 磅", run: ()=>applyGlobalUnitPreset("imperial") },
          { id: "cmd-export", group: tr("文件与导出","Export"), label: tr("导出方案 JSON","Export Plan JSON"), keywords: "export json 导出 方案", disabled: !canExport, run: exportJson },
        ] as CommandItem[]} />
        {showTransport && <TransportPicker selected={container} customContainers={customContainers} onCustomChange={spaces=>{setCustomContainers(spaces);persistDraft({customContainers:spaces});}} onSelect={space=>{persistDraft({container:space,practicalTargetPercent:recommendedPracticalTarget(space)*100});clearNumericDraftErrors();setContainer(space);setPracticalTargetPercent(recommendedPracticalTarget(space)*100);markDirty();}} onClose={()=>setShowTransport(false)}/>}
        {showFloorPallets && <FloorPalletSettings config={floorPallets} container={container} clearance={clearance} customSpaces={customContainers} onClose={()=>setShowFloorPallets(false)} onSave={next=>{persistDraft({floorPallets:next});setFloorPallets(next);markDirty();}}/>}
        {showRules && <LoadingRuleSettings rules={loadingRules} products={products} onSave={(rules,next)=>{persistDraft({loadingRules:rules,products:next});setLoadingRules(rules);setProducts(next);markDirty();}} onClose={()=>setShowRules(false)}/>}
        {activeOrderLine&&products.find(p=>p.id===activeOrderLine)&&<OrderLineEditor key={activeOrderLine} product={products.find(p=>p.id===activeOrderLine)!} delivery={result?.delivery} onSave={line=>{setProducts(current=>current.map(p=>p.id===activeOrderLine?{...p,orderLine:line}:p));setActiveOrderLine(null);markDirty();}} onCopy={()=>duplicateOrderRow(activeOrderLine)} onClose={()=>setActiveOrderLine(null)}/>}
        {activeCargo && products.find(p=>p.id===activeCargo) && <CargoSettings product={products.find(p=>p.id===activeCargo)!} mode={mode} lengthUnit={lengthUnit} weightUnit={weightUnit} container={container} clearance={clearance} strategy={strategy} onSave={product=>{if(product.cargoType !== products.find(p=>p.id===product.id)?.cargoType) product = {...product,minimumSupportRatio:loadingRules.supportByType?.[product.cargoType ?? "carton"]};persistDraft({products:products.map(p=>p.id===product.id?product:p)});clearNumericDraftErrors();setProducts(current=>current.map(p=>p.id===product.id?product:p));markDirty();}} onClose={()=>setActiveCargo(null)}/>}
        {showViewer && result && <PlanViewer plans={[result]} exportsBlocked={!canExport} release={{ draftStamp: releasePolicy.draftStamp, reasonZh: releasePolicy.formalBlockReasonZh, reasonEn: releasePolicy.formalBlockReasonEn }} onClose={()=>setShowViewer(false)}/>}

        <div className="workspace-flow" hidden={toolsOpen}>
        <WorkflowSteps
          workflow={workflow}
          current={workflowStep}
          maxUnlocked={maxUnlockedStep}
          onSelect={goToStep}
          simpleMode={simpleMode}
          onToggleSimpleMode={toggleSimpleMode}
        />

                {!toolsOpen && workStatus}

        {result ? (
          <header className="print-report-title">
            {printDraftStamp&&<style>{printDraftStyle(language)}</style>}
            <div><span>{docLabels.kicker}</span><h1>{docLabels.title}</h1>
              {printDraftStamp&&<p className="print-draft-label"><strong>{draftStampLabel(printDraftStamp,language)} · {docLabels.warning}</strong></p>}
            </div>
            <dl><div><dt>{docLabels.plan}</dt><dd><bdi dir="ltr">{result.id}</bdi></dd></div><div><dt>{docLabels.vehicle}</dt><dd>{transportSpaceName(result.container)}</dd></div><div><dt>{docLabels.generated}</dt><dd><time dateTime={result.createdAt}>{new Date(result.createdAt).toLocaleString(numberLocale)}</time></dd></div></dl>
          </header>
        ) : null}

        {workflowStep===1 && <section id="workspace" className="wizard-page" aria-label={tr("第一步：装载空间","Step 1: Load space")}>
          <div className="wizard-page-heading">
            <div><h2>{tr("选柜型和装载方式","Choose a container and loading method")}</h2><p>{workflow==="pallet-only"?tr("只打托时可直接进入包装设置。","Continue to packaging selection for pallet-only work."):tr("请选择集装箱或车辆，并确认货物是否先打托。","Select a container or vehicle and choose how to prepare the cargo.")}</p></div>
            <div className="manifest-entry">
              <button type="button" className="button primary" data-testid="quick-manifest" disabled={!hydrated||importingOrder}
                onPointerEnter={warmManifestDialog} onFocus={warmManifestDialog} onClick={()=>manifestInput.current?.click()}>
                <FileSpreadsheet size={18} aria-hidden="true"/>{task("quick")}
              </button>
              <small>{task("hint")}</small>
            </div>
          </div>
          <div className="quick-start-strip" role="region" aria-label={tr("新手快捷通道","Quick start")}>
            {openStudio}
            <span className="quick-start-label"><Sparkles size={15} aria-hidden="true"/>{tr("新手快捷通道","Quick start")}</span>
            <div className="quick-start-actions">
              <button type="button" className="quick-start-pill" onClick={()=>quickStartScenario("40hq","direct",3)}><Box size={14} aria-hidden="true"/>{tr("40HQ 散箱直装（跳至录货）","40HQ Loose (Skip to Cargo)")}</button>
              <button type="button" className="quick-start-pill" onClick={()=>quickStartScenario("20gp","direct",3)}><Box size={14} aria-hidden="true"/>{tr("20GP 散箱直装（跳至录货）","20GP Loose (Skip to Cargo)")}</button>
              <button type="button" className="quick-start-pill" onClick={()=>quickStartScenario("40hq","palletized",2)}><Layers3 size={14} aria-hidden="true"/>{tr("40HQ 先打托再装柜","40HQ Palletized")}</button>
              <button type="button" className="quick-start-pill is-accent" disabled={!hydrated||setupInvalid||invalidNumericFields.size>0||status==="working"} onClick={requestDemoCalculation}><Play size={14} aria-hidden="true"/>{tr("一键示例出 3D 图","1-Click Demo 3D Plan")}</button>
            </div>
          </div>
          <WorkspaceDraftNotice visible={restoredLocalDraft&&!demoOrder} cartons={activeProducts.reduce((sum,p)=>sum+p.quantity,0)} demoCartons={DEMO_PRODUCTS.reduce((sum,p)=>sum+p.quantity,0)} disabled={hasPendingDimensionChanges||invalidNumericFields.size>0||status==="working"} onSample={requestLoadSample}/>
          <div className={`space-stage-grid${workflow==="pallet-only"?" is-pallet-only":""}`}>
            <div className="panel space-stage-form"><div id="vehicle-setup" className="vehicle-config" hidden={workflow==="pallet-only"}><article className="panel">
              <div className="panel-head"><h3>{tr("柜型或车辆","Container or vehicle")}</h3><button className="button small space-library-button" onClick={()=>setShowTransport(true)}><Container size={15}/>{tr("装载空间库","Space library")}</button></div>
              <label className="select-wrap">
                <span>{tr("柜型预设")}</span>
                <select value={hasKnownContainer ? container.id : "custom-draft"} onChange={(event) => selectPreset(event.target.value)}>
                  {([
                    [tr("常用海运柜型"), /^(20|40|45)/],
                    [tr("航空集装器","Air cargo ULDs"), /^air-/],
                    [tr("公路车辆","Road vehicles"), /^(truck-|us-|eu-)/],
                    [tr("铁路与船舱","Rail and ship holds"), /^(rail-|bulk-)/],
                  ] as const).map(([label,pattern])=><optgroup key={label} label={label}>
                    {TRANSPORT_PRESETS.filter(item=>item.category!=="pallet" && pattern.test(item.id)).map((item) => <option key={item.id} value={item.id}>{tr(item.name)}</option>)}
                  </optgroup>)}
                  {customContainers.length ? (
                    <optgroup label={tr("我的自定义柜型")}>
                      {customContainers.map((item) => <option key={item.id} value={item.id}>{transportSpaceName(item)}</option>)}
                    </optgroup>
                  ) : null}
                  {!hasKnownContainer ? <option value="custom-draft">{tr("自定义柜型（未保存）")}</option> : null}
                </select>
                <ChevronDown size={16} />
              </label>
              <TransportProfileNote space={container} resetToken={numericResetVersion}
                onValid={setShoulderValidity}
                onChange={next=>{setContainer(next);markDirty();}}/>
              <details className="stage-options">
                <summary>{tr("柜内尺寸、门洞与净载重","Interior, door and payload")}</summary>
              <div className="field-grid three">
                <Field label={tr("内长")} unit={lengthUnit}><NumericInput numberLocale={numberLocale} key={`c-len-${lengthUnit}`} showError min={fromMillimeters(1,lengthUnit)} resetToken={numericResetVersion} ariaLabel={tr("柜体内长")} value={editableUnitValue(container.length, fromMillimeters(container.length, lengthUnit), n => toMillimeters(n, lengthUnit))} expandPrecisionOnFocus precision={editableLengthPrecision(lengthUnit)} onValueChange={(value) => updateContainer("length", toMillimeters(value, lengthUnit))} onValidityChange={(valid) => setNumericFieldValidity("container:length", valid)} /></Field>
                <Field label={tr("内宽")} unit={lengthUnit}><NumericInput numberLocale={numberLocale} key={`c-wid-${lengthUnit}`} showError min={fromMillimeters(1,lengthUnit)} resetToken={numericResetVersion} ariaLabel={tr("柜体内宽")} value={editableUnitValue(container.width, fromMillimeters(container.width, lengthUnit), n => toMillimeters(n, lengthUnit))} expandPrecisionOnFocus precision={editableLengthPrecision(lengthUnit)} onValueChange={(value) => updateContainer("width", toMillimeters(value, lengthUnit))} onValidityChange={(valid) => setNumericFieldValidity("container:width", valid)} /></Field>
                <Field label={tr("内高")} unit={lengthUnit}><NumericInput numberLocale={numberLocale} key={`c-hei-${lengthUnit}`} showError min={fromMillimeters(1,lengthUnit)} resetToken={numericResetVersion} ariaLabel={tr("柜体内高")} value={editableUnitValue(container.height, fromMillimeters(container.height, lengthUnit), n => toMillimeters(n, lengthUnit))} expandPrecisionOnFocus precision={editableLengthPrecision(lengthUnit)} onValueChange={(value) => updateContainer("height", toMillimeters(value, lengthUnit))} onValidityChange={(valid) => setNumericFieldValidity("container:height", valid)} /></Field>
                <Field label={tr("门宽")} unit={lengthUnit}><NumericInput numberLocale={numberLocale} key={`c-dw-${lengthUnit}`} showError min={fromMillimeters(1,lengthUnit)} resetToken={numericResetVersion} ariaLabel={tr("柜门宽度")} value={editableUnitValue(container.doorWidth, fromMillimeters(container.doorWidth, lengthUnit), n => toMillimeters(n, lengthUnit))} expandPrecisionOnFocus precision={editableLengthPrecision(lengthUnit)} onValueChange={(value) => updateContainer("doorWidth", toMillimeters(value, lengthUnit))} onValidityChange={(valid) => setNumericFieldValidity("container:doorWidth", valid)} /></Field>
                <Field label={tr("门高")} unit={lengthUnit}><NumericInput numberLocale={numberLocale} key={`c-dh-${lengthUnit}`} showError min={fromMillimeters(1,lengthUnit)} resetToken={numericResetVersion} ariaLabel={tr("柜门高度")} value={editableUnitValue(container.doorHeight, fromMillimeters(container.doorHeight, lengthUnit), n => toMillimeters(n, lengthUnit))} expandPrecisionOnFocus precision={editableLengthPrecision(lengthUnit)} onValueChange={(value) => updateContainer("doorHeight", toMillimeters(value, lengthUnit))} onValidityChange={(valid) => setNumericFieldValidity("container:doorHeight", valid)} /></Field>
                <Field label={tr("最大净载重","Maximum payload")} unit={weightUnit}><NumericInput numberLocale={numberLocale} key={`c-mw-${weightUnit}`} showError min={fromKilograms(.1,weightUnit)} resetToken={numericResetVersion} ariaLabel={tr("柜体最大载重")} value={editableUnitValue(container.maxWeight, fromKilograms(container.maxWeight, weightUnit), n => toKilograms(n, weightUnit))} expandPrecisionOnFocus precision={weightUnitPrecision(weightUnit)} onValueChange={(value) => updateContainer("maxWeight", toKilograms(value, weightUnit))} onValidityChange={(valid) => setNumericFieldValidity("container:maxWeight", valid)} /></Field>
              </div>
              <p className="payload-note">{tr("净载重为柜内货物、包装与附件合计。预设为参考值，装运时按实际铭牌与线路限重核对。","Payload covers cargo, packaging and accessories in the container. Verify the equipment plate and route limits for the shipment.")}</p>
              <div className="clearance-row">
                <div><strong>{tr("安全间隙")}</strong><span>{tr("自动从有效柜内空间扣除")}</span></div>
                <div className="range-control"><input aria-label={tr("安全间隙")} type="range" min="0" max="50" step="5" value={clearance} onChange={(event) => { setClearance(numberValue(event.target.value)); markDirty(); }} /><output>{showLength(clearance)} {lengthUnit}</output></div>
              </div>
              <div className="clearance-row">
                <div><strong>{tr("尾门预留净空","Rear door clearance")}</strong><span>{tr("用于绑带与顺利关门","Buffer for lashing & doors")}</span></div>
                <div className="range-control"><input aria-label={tr("尾门预留净空","Rear door clearance")} type="range" min="0" max="300" step="25" value={container.rearDoorClearanceMm ?? 0} onChange={(event) => { setContainer(c => ({ ...c, rearDoorClearanceMm: numberValue(event.target.value) })); markDirty(); }} /><output>{showLength(container.rearDoorClearanceMm ?? 0)} {lengthUnit}</output></div>
              </div>
              <div className="clearance-row">
                <div><strong>{tr("目的地公路限重一键套用","Destination road payload preset")}</strong><span>{tr("美国 IPI / 欧盟 40T 合规限重","US IPI / EU 40T compliance")}</span></div>
                <select aria-label={tr("目的地公路限重预设","Road payload preset")} defaultValue="" onChange={(e) => { if (!e.target.value) return; const limit = recommendedPayloadLimitKg(container, e.target.value as RoadWeightPreset["id"]); updateContainer("maxWeight", limit); e.target.value = ""; }}>
                  <option value="">{tr("选择限重标准…","Select road limit…")}</option>
                  {ROAD_WEIGHT_PRESETS.map((pr) => <option key={pr.id} value={pr.id}>{tr(pr.labelZh, pr.labelEn)} ({showWeight(recommendedPayloadLimitKg(container, pr.id))} {weightUnit})</option>)}
                </select>
              </div>
              <div className="container-save-actions">
                <button className="button ghost small" onClick={() => { setShowContainerSave((current) => !current); setCustomContainerName(container.id === "custom-draft" ? "" : transportSpaceName(container)); }}><Save size={14} />{tr("另存为自定义柜型")}</button>
                {container.id.startsWith("custom-") && container.id !== "custom-draft" ? <button className="button text-danger small" onClick={removeSelectedCustomContainer}><Trash2 size={14} />{tr("删除当前柜型")}</button> : null}
              </div>
              {showContainerSave ? (
                <div className="container-save-row">
                  <input aria-label={tr("自定义柜型名称")} maxLength={120} placeholder={tr("例如：45HQ 客户专用柜")} value={customContainerName} onChange={(event) => setCustomContainerName(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") saveCustomContainer(); }} />
                  <button className="button primary small" onClick={saveCustomContainer}>{tr("保存")}</button>
                  <button className="icon-button" aria-label={tr("取消保存柜型")} onClick={() => setShowContainerSave(false)}><X size={16} /></button>
                </div>
              ) : null}
              </details>
            </article></div>
          <article className="stage-mode">
            <h3>{tr("货物怎么装？","How will you load the cargo?")}</h3>
            <div className="loading-workflow-options" role="group" aria-label={tr("装载方式", "Loading workflow")}>
              {([["palletized","先打托再装柜","Palletize then load","支持全部打托，也可按货物指定散箱混装","Palletize all cargo or mix pallets with selected loose cartons"],
                ["direct","散箱直接装柜","Load loose cartons","按订单直接摆放纸箱","Place ordered cartons directly in the container"],
                ["pallet-only","只打托","Palletize only","计算每托摆放和总托数","Plan pallet contents and total units"],
                ["single-capacity","单品容量测算","Single-product capacity","估算一个产品最多能装多少","Estimate capacity for one product"]] as const)
                .map(([value,zh,en,hint,hintEn])=><button key={value} type="button" aria-pressed={workflow === value} className={workflow===value?"active":""} onClick={()=>selectWorkflow(value)}>
                  <strong>{tr(zh,en)}</strong><small>{tr(hint,hintEn)}</small>
                </button>)}
            </div>
          </article>
            </div>
            <div className="panel space-stage-preview" hidden={workflow==="pallet-only"}>
              <div className="space-overview"><strong>{transportSpaceName(container)}</strong><span>{showDims(container.length,container.width,container.height)}</span><span>{showWeight(container.maxWeight)} {weightUnit} {tr("最大净载重","max. payload")}</span></div>
              <WizardGpuSlot id="space"><WizardSpacePreview space={container} started={spacePreviewStarted}/></WizardGpuSlot>
            </div>
          </div>
          {(workflow!=="pallet-only"||!!container.exclusions?.length)&&<SiteExclusionFrame Editor={SiteExclusionBody}
            container={container} clearance={clearance} only={workflow==="pallet-only"} invalid={invalidNumericFields.size>0}
            resetToken={numericResetVersion} activeAccessoryId={selectedAccessoryId} onSelectAccessory={setSelectedAccessoryId}
            onValidityChange={setNumericFieldValidity} onChange={next=>{setContainer(next);markDirty();}}
            accessoryEditor={<ContainerAccessorySettings
              container={container} products={activeProducts} only={workflow==="pallet-only"} prebuilt={workflow==="palletized"}
              invalid={invalidNumericFields.size>0} resetToken={numericResetVersion} activeId={selectedAccessoryId} onSelect={setSelectedAccessoryId}
              onValidityChange={setNumericFieldValidity} onChange={next=>{setContainer(next);markDirty();}}/>}
          />}

          {workflow!=="pallet-only"&&<VehicleEngineeringSettings key={JSON.stringify([container.id,container.engineering])} container={container} onChange={next=>{setContainer(next);markDirty();}}/>}
        </section>}
        {workflowStep===2 && <section className="wizard-page" aria-label={workflowStepLabel(2,workflow)}>
          <div className="wizard-page-heading"><div><h2>{isPalletWorkflow?tr("选择打托包装","Choose pallet packaging"):tr("选用底层托盘","Optional floor pallets")}</h2><p>{workflow==="pallet-only"?tr("只打托","Palletize only"):transportSpaceName(container)}</p></div>
          </div>

          {isPalletWorkflow
            ? <PalletBuildSettings chooseOnly initialSpecId={palletSetupSpec} onSelectSpec={setPalletSetupSpec} resetToken={numericResetVersion} value={palletBuild} only={workflow==="pallet-only"} onChange={changePalletBuild} onValidityChange={setNumericFieldValidity}/>
            : <FloorPalletSettings inline config={floorPallets} container={container} clearance={clearance} customSpaces={customContainers} onDraftChange={receivePalletDraft} onSave={()=>{}} onClose={()=>{}}/>}
        </section>}
        {workflowStep===3 && <section id="cargo-layout" className="wizard-page" aria-label={tr("第三步：录入货物","Step 3: Cargo")}>
          <div className="wizard-page-heading"><div><h2>{tr("录入货物","Enter cargo")}</h2>
            <p>{mode === "single" ? tr("无需填写需求箱数；系统按箱规测算可装数量。","Capacity is calculated from carton specifications; no order quantity is needed.") : tr("填写外箱尺寸、单箱毛重和订单箱数。","Enter each carton's outside dimensions, gross weight and quantity.")}</p></div></div>
          {invalidNumericFields.size>0&&<p className="workflow-field-status" role="status">{tr("还有输入需要修正。","Some inputs still need correction.")} <button type="button" className="button small" onClick={()=>{
            const key=[...invalidNumericFields][0];
            const id=key.startsWith("pallet-build:")?"packaging-settings":key.startsWith("target:")?"loading-rules":"products";
            scrollTo(id);
            window.requestAnimationFrame(()=>{
              const field=document.querySelector<HTMLElement>(`#${id} [aria-invalid="true"]`);
              if(field){revealDetails(field);field.focus();}
            });
          }}>{tr("定位输入","Find input")}</button></p>}
        <section id="products" className="panel product-panel">
          <div className="panel-head">
            <h3>{tr("订单箱规","Order cartons")}</h3>
            <div className="panel-actions">
              <button type="button" className="button primary" onPointerEnter={warmManifestDialog} onFocus={warmManifestDialog} title={task("hint")} data-testid="business-manifest" disabled={!hydrated||importingOrder} onClick={()=>manifestInput.current?.click()}><FileSpreadsheet size={15}/>{manifestLabels.title}</button>
              {mode==="mixed"&&workflow!=="pallet-only"&&<button type="button" className="button order-fleet" disabled={!canOpenFleet} onClick={openFleet}>{manifestLabels.fleet}</button>}
              <input ref={fileInputRef} hidden type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(event) => { const file = event.target.files?.[0]; if (file) void importCsv(file); event.currentTarget.value = ""; }} />
                <button className="button small" disabled={importingOrder||hasPendingDimensionChanges||invalidNumericFields.size>0} onClick={() => fileInputRef.current?.click()}><Upload size={15} />{tr("导入 CSV / Excel")}</button>
              {mode === "mixed" && <button className="button small" disabled={hasPendingDimensionChanges||invalidNumericFields.size>0} onClick={addProduct}><Plus size={15} />{tr("添加 SKU")}</button>}
              <details className="product-files-menu" name="order-menus">
                <summary className="button small"><FileSpreadsheet size={15}/>{tr("表格选项","Spreadsheet options")}</summary>
                <div className="product-files-panel">
                  <label className="spreadsheet-import-mode">{tr("导入时处理现有订单","When importing into the current order")}<select aria-label={tr("订单行导入方式","Order-row import action")} value={orderImportMode} disabled={importingOrder} onChange={e=>{setOrderImportMode(e.target.value as typeof orderImportMode);orderImportRevisionRef.current+=1;}}><option value="replace">{tr("替换订单","Replace order")}</option><option value="append">{tr("追加为新行","Append as new rows")}</option><option value="quantity">{tr("按 ID 只更新数量","Update quantities by ID")}</option></select></label>
                  <label className="spreadsheet-import-mode">{sheetLabels.example}
                    <select value={sheetExample} onChange={event => setSheetExample(event.target.value as SheetExample)}>
                      {(["kit", "batch", "blank"] as const).map(key => <option key={key} value={key}>{sheetLabels[key]}</option>)}
                    </select>
                  </label>
                  <button className="button ghost small" disabled={!hydrated} onClick={() => void downloadExcelTemplate()}><FileSpreadsheet size={15}/>{sheetLabels.download.replace("%", "Excel")}</button>
                  <button className="button ghost small" onClick={downloadTemplate}><Download size={15} />{sheetLabels.download.replace("%", "CSV")}</button>
                  <button className="button ghost small" disabled={hasPendingDimensionChanges||invalidNumericFields.size>0} onClick={()=>downloadOrderCsv(inheritOrderDelivery(products,result?.delivery))}>{tr("导出订单行 CSV","Export order-row CSV")}</button>
                </div>
              </details>
              <details className="product-examples-menu" name="order-menus"><summary className="button small"><Sparkles size={14}/>{tr("示例与真实记录")}</summary><div className="product-examples-panel">
              <select className="real-record-select" aria-label={tr("载入用户提供的真实装柜记录")} value="" onChange={(event) => loadSuppliedRealRecord(event.target.value)}>
                <option value="" disabled>{tr("载入真实记录…")}</option>
                {HISTORICAL_LOADING_RECORDS.filter((record) => record.models[0].startsWith("实装记录·")).map((record) => (
                  <option key={record.models[0]} value={record.models[0]}>{tr(record.models[0])} · HQ {record.loadingSets["40hq"]}{tr(" 套")}</option>
                ))}
              </select>
              <button className="button ghost small real-data-button" onClick={loadRealA64M}><CheckCircle2 size={15} />{tr("载入真实 A64M")}</button>
              <button className="button ghost small" onClick={loadDimensionTest}><PackageOpen size={15} />{tr("载入尺寸测试")}</button>
              <button className="button ghost small" onClick={loadTwoCartonSetTest}><Boxes size={15} />{tr("载入 1 套 2 箱")}</button>
              <button className="button ghost small" onClick={loadMultiCartonSetTest}><Boxes size={15} />{tr("载入 1 套 5 箱")}</button>
              </div></details>
              <button className="button small" aria-pressed={showProductRules} disabled={invalidNumericFields.size>0} onClick={()=>setShowProductRules(v=>!v)}>{showProductRules?tr("收起详细规则"):tr("显示详细规则")}</button>
            </div>
          </div>
          {expansionControls}
          {cargoFitWarnings}
          {demoOrder&&<p className="helper-text">{tr("此演示使用 1200 × 2300 mm 宽托、1800 mm 货物限高及有限装卸路径搜索。承重资料和运输固定仍须现场核验。","This demo uses 1200 × 2300 mm pallets, 1800 mm cargo ceilings and bounded access search. Bearing evidence and transport securing still require on-site verification.")}</p>}
          {exampleOrder&&<p className="example-order-note">{tr("当前显示示例订单。可编辑下表，或用 Excel / CSV 导入自己的订单。","This is a sample order. Edit the rows or import your own order with Excel or CSV.")}</p>}
          {(() => {
            // Single-capacity mode asks what fits; a previous order quantity is not demand.
            const auditRows = mode === "single"
              ? specifiedProducts.map(p=>({...p,quantity:isSingleProductSet ? normalizedUnitsPerSet(p) : 1}))
              : specifiedProducts;
            const orderAudit = auditOrderInputs(auditRows, container, clearance);
            if (orderAudit.healthy) return null;
            return (
              <details className="order-audit-banner" open={orderAudit.errorCount > 0}>
                <summary>
                  <strong>{tr("订单数据健康体检：发现 {0} 项待核对异常", "Order Data Audit: {0} issue(s) detected", [orderAudit.issues.length])}</strong>
                  <span>{orderAudit.errorCount > 0 ? tr("{0} 项错误 · {1} 项提醒", "{0} error(s) · {1} warning(s)", [orderAudit.errorCount, orderAudit.warnCount]) : tr("{0} 项提醒", "{0} warning(s)", [orderAudit.warnCount])}</span>
                </summary>
                <ul>
                  {orderAudit.issues.map((iss) => (
                    <li key={iss.id} className={iss.severity === "error" ? "is-error" : "is-warn"}>
                      {tr(...iss.template)}
                    </li>
                  ))}
                </ul>
              </details>
            );
          })()}
          {(() => {
            if (mode === "single") return <section className="live-capacity-bar" aria-label={tr("单品容量测算","Single-product capacity")}>
              <div className="live-cap-head"><strong><Gauge size={15} aria-hidden="true"/>{tr("单品容量测算","Single-product capacity")} · {transportSpaceName(container)}</strong>
                <span className="live-cap-badge">{tr("自动测算可装数量","Calculate capacity automatically")}</span>
              </div>
            </section>;
            const totalCartons = specifiedProducts.reduce((s, p) => s + Math.max(0, p.quantity), 0);
            const totalCbm = specifiedProducts.reduce((s, p) => s + (p.length * p.width * p.height * Math.max(0, p.quantity)) / 1e9, 0);
            const totalKg = specifiedProducts.reduce((s, p) => s + p.weight * Math.max(0, p.quantity), 0);
            const capacity = previewCapacity(container);
            if (capacity===null) return <p role="alert">{tr("请在选柜步骤核对尺寸和预留区。","Check dimensions and reserved zones in the first step.")}</p>;
            const capCbm = Math.max(0.1, capacity);
            const capKg = Math.max(1, container.maxWeight);
            const volPct = (totalCbm / capCbm) * 100;
            const wtPct = (totalKg / capKg) * 100;
            const over = totalCbm > capCbm || totalKg > capKg;
            const hint = over
              ? tr("预计超出单柜上限", "May exceed single container")
              : totalCbm <= 28
                ? tr("体积初筛 ≤ 28 CBM，待核对装载", "Volume screen ≤ 28 CBM; packing unverified")
                : tr("体积与重量初筛未超限，待计算", "Volume / weight screen only; calculate to verify");
            return (
              <section className="live-capacity-bar" aria-label={tr("实时装柜预估", "Live capacity estimate")}>
                <div className="live-cap-head">
                  <strong><Gauge size={15} aria-hidden="true"/>{tr("实时装柜预估", "Live capacity estimate")} · {transportSpaceName(container)}</strong>
                  <span className={`live-cap-badge${over ? " is-warn" : ""}`}>{hint}</span>
                </div>
                <div className="live-cap-metrics">
                  <div className="live-cap-item">
                    <span>{tr("总箱数", "Total cartons")}</span>
                    <strong>{formatNumber(totalCartons)}</strong>
                  </div>
                  <div className="live-cap-item">
                    <span>{tr("总体积", "Gross volume")} · {totalCbm.toFixed(2)} / {capCbm.toFixed(1)} CBM ({volPct.toFixed(0)}%)</span>
                    <div className="live-cap-track" role="progressbar" aria-valuenow={Math.min(100,Math.round(volPct))} aria-valuemin={0} aria-valuemax={100}>
                      <div className={`live-cap-fill${volPct > 95 ? " is-warn" : ""}`} style={{ width: `${Math.min(100, volPct)}%` }} />
                    </div>
                  </div>
                  <div className="live-cap-item">
                    <span>{tr("总毛重", "Gross weight")} · {showWeight(totalKg)} / {showWeight(capKg)} {weightUnit} ({wtPct.toFixed(0)}%)</span>
                    <div className="live-cap-track" role="progressbar" aria-valuenow={Math.min(100,Math.round(wtPct))} aria-valuemin={0} aria-valuemax={100}>
                      <div className={`live-cap-fill${wtPct > 95 ? " is-warn" : ""}`} style={{ width: `${Math.min(100, wtPct)}%` }} />
                    </div>
                  </div>
                </div>
              </section>
            );
          })()}
          <p className="helper-text">{tr("箱规单位跟随顶部设置","Carton dimensions follow the topbar units")} · {lengthUnit}/{weightUnit}</p>
          <details className="stage-options cargo-kits">
            <summary>{tr("多箱套装","Multi-carton kits")}{setInputSummaries.length>0&&<span>{setInputSummaries.length} {tr("组","groups")}</span>}</summary>
          <section className={`set-builder ${!setInputSummaries.length?"set-builder-unconfigured":""}`} aria-label={mode === "single" ? tr("单品多箱包装助手") : tr("多箱套装助手")}>
              <div className="set-builder-head">
                <div>
                  <strong>{mode === "single" ? tr("单品多箱包装") : tr("多箱套装助手")}</strong>
                  <small>{mode === "single"
                    ? tr("一个产品可由 2 箱、3 箱或更多箱组成；仍按单品最大装柜计算，不会进入拼柜模式")
                    : tr("按整套原子装载；支持不同箱规、1:n 比例、多个套装同时拼柜")}</small>
                </div>
                <div className="set-quick-actions" aria-label={tr("新建套装箱数")}>
                  {[2, 3, 4, 5].map((count) => <button key={count} onClick={() => addCartonSet(count)}><Plus size={13} />{count}{tr(" 箱套装")}</button>)}
                  {mode==="mixed"&&activeProducts.length>1&&<button type="button" onClick={()=>setKitRows(new Set())}>{tr("勾选已有箱型","Select existing cartons")}</button>}
                </div>
              </div>
              {setInputSummaries.length>1&&setInputSummaries.every(set=>set.componentCount===1)&&<p className="helper-text">
                {tr("当前每个套装编码只有一种箱规。属于同一产品的箱型，请勾选后合并。","Each current kit code contains one carton type. Select and group the cartons that belong to the same product.")}
              </p>}
              {setInputSummaries.length ? (
                <div className="set-builder-grid">
                  {setInputSummaries.slice(0, MAX_VISIBLE_SET_SUMMARIES).map((summary) => (
                    <article key={summary.setCode} className={mode === "single" || summary.quantitiesAligned ? "aligned" : "misaligned"}>
                      <div className="set-builder-card-main">
                        <span>{summary.setCode}</span>
                        <strong>{summary.componentCount}{tr(" 种箱规 · ")}{summary.cartonsPerSet}{tr(" 箱/套")}</strong>
                        <small>{mode === "single"
                          ? tr("单品最大装柜会自动求完整套数，无需录入需求箱数")
                          : autoSetCodes.has(summary.setCode) ? tr("按剩余空间自动测算完整套数", "Calculate complete kits from remaining space")
                          : tt`当前可完整组成 ${formatNumber(summary.completeSets)} 套${summary.looseCartons ? tt` · 另有 ${formatNumber(summary.looseCartons)} 个比例外箱` : ""}`}</small>
                      </div>
                      <div className="set-ratio-list" aria-label={tt`${summary.setCode} 套内比例`}>
                        {summary.items.slice(0, MAX_VISIBLE_SET_ITEMS).map((item) => <span key={item.productId}><b>{item.sku}</b>× {item.unitsPerSet}</span>)}
                        {summary.items.length > MAX_VISIBLE_SET_ITEMS ? <span>{tr("另有 ")}{formatNumber(summary.items.length - MAX_VISIBLE_SET_ITEMS)}{tr(" 种箱规")}</span> : null}
                      </div>
                      <div className="set-builder-card-actions">
                        <b className={mode === "single" || summary.quantitiesAligned ? "status-ok" : "status-warning"}>{mode === "single" ? tr("单品整套测算") : autoSetCodes.has(summary.setCode) ? tr("自动补装", "Auto-fill") : summary.quantitiesAligned ? tr("数量比例已对齐") : tr("需求比例未对齐")}</b>
                        {mode === "mixed" && !summary.quantitiesAligned ? <button onClick={() => alignSet(summary.setCode)}><CheckCircle2 size={13} />{tr("向下对齐")}</button> : null}
                        <button onClick={() => addComponentToSet(summary.setCode)}><Plus size={13} />{tr("增加箱型")}</button>
                        <button className="danger" onClick={() => ungroupSet(summary.setCode)}>{mode === "single" ? tr("恢复单箱") : tr("取消套装")}</button>
                      </div>
                    </article>
                  ))}
                  {setInputSummaries.length > MAX_VISIBLE_SET_SUMMARIES
                    ? <div className="set-builder-overflow">{tr("套装概览仅显示前 ")}{MAX_VISIBLE_SET_SUMMARIES}{tr(" 组；全部 ")}{formatNumber(setInputSummaries.length)}{tr(" 组仍可在下方分页表格中编辑并参与计算。")}</div>
                    : null}
                </div>
              ) : (
                <div className="set-builder-empty">{mode === "single"
                  ? tr("当前为单箱产品。若一个产品分成多箱包装，可一键改为 2–5 箱，并继续增加第 6 箱及更多箱型。")
                  : tr("尚未设置套装。可一键创建 2–5 箱结构，也可在创建后继续增加第 6 箱及更多箱型。")}</div>
              )}
          </section>
          </details>
          {mode==="mixed"&&kitRows&&<div className="kit-row-selection">
            <span role="status">{tr("勾选属于同一个产品的箱型。","Select the carton types for one product.")} · {kitRows.size} {tr("行已选","rows selected")}</span>
            <button className="button primary small" type="button" disabled={kitRows.size<2||hasPendingDimensionChanges||invalidNumericFields.size>0} onClick={groupSelectedKit}>{tr("合并为一套 · 一套一托","Group as one kit per pallet")}</button>
            <button className="button small" type="button" onClick={()=>setKitRows(null)}>{tr("取消选择","Cancel selection")}</button>
          </div>}
          <div style={{ marginBottom: 10 }}>
            <SmartPasteImporter existingCount={products.length} disabled={hasPendingDimensionChanges||invalidNumericFields.size>0} onImport={(items, importMode) => {
              const next = importMode === "replace" ? items : [...products, ...items];
              if(importMode==="replace") setCartonExpansionPercent(0);
              replaceProductInputs(next);
              setMessage(tr("已智能导入 {0} 行货物。", "Imported {0} cargo rows.", [items.length]), "done");
            }} />
          </div>
          <SkuLibraryDrawer currentProducts={nominalProducts} onAppendProducts={(rows)=>{const next=[...products,...rows];setProducts(next);persistDraft({products:next});clearNumericDraftErrors();markDirty();}}/>
          {workflow==="palletized" ? <p className="helper-text">{tr("留空一个产品或一整套的需求箱数，按每托配方自动试算还能补几托。先装指定数量，填 0 跳过。","Leave one product or a whole kit blank to try additional full pallets after fixed cargo. Enter 0 to skip.")}</p> : canAutoQuantities && <p className="helper-text">{tr("需求箱数留空即自动补装，填 0 跳过。整套自动测算时，各组成箱型都留空；同一套装只填写部分箱型时，空白箱型按已填写箱型的套内比例补齐。", "Leave quantities blank to auto-fill or enter 0 to skip. Leave every component blank to calculate a kit. If only some components have quantities, the blank rows follow the entered kit ratio.")}</p>}
          <div className="mobile-cargo-cards" aria-label={tr("移动端货物卡片列表","Mobile cargo cards")}>
            {nominalProducts.map((product) => (
              <div key={`mc-${product.id}`} className="mobile-cargo-line">
              <details className={`mobile-cargo-card ${mode==="mixed"&&!product.autoQuantity&&product.quantity===0?"is-zero-qty":""}`}>
                <summary>
                  <span className="mobile-cargo-dot" style={{ background: product.color }} />
                  <strong>{product.sku || tr("未命名SKU","Unnamed SKU")}</strong>
                  <small>{`${showDims(product.length,product.width,product.height)} · ${showWeight(product.weight)} ${weightUnit}${mode==="mixed"?product.autoQuantity?` · ${tr("自动","Auto")}`:` · ${product.quantity} ${tr("箱","ctns")}`:""}`}</small>
                </summary>
                <div className="mobile-cargo-card-body">
                  <div className="v1-grid-2">
                    <label>{tr("外箱长","Length")} ({lengthUnit})<NumericInput numberLocale={numberLocale} ariaLabel={`${product.sku} ${tr("外箱长","Length")}`} resetToken={numericResetVersion} showError min={fromMillimeters(.001,lengthUnit)} max={fromMillimeters(100000,lengthUnit)} onValidityChange={valid => setDimensionFieldValidity(product.id, "length", valid)} onFocusChange={handleDimensionFocusChange} value={fromMillimeters(product.length, lengthUnit)} precision={editableLengthPrecision(lengthUnit)} onValueChange={(v) => stageProductDimension(product.id, "length", toMillimeters(v, lengthUnit))} /></label>
                    <label>{tr("外箱宽","Width")} ({lengthUnit})<NumericInput numberLocale={numberLocale} ariaLabel={`${product.sku} ${tr("外箱宽","Width")}`} resetToken={numericResetVersion} showError min={fromMillimeters(.001,lengthUnit)} max={fromMillimeters(100000,lengthUnit)} onValidityChange={valid => setDimensionFieldValidity(product.id, "width", valid)} onFocusChange={handleDimensionFocusChange} value={fromMillimeters(product.width, lengthUnit)} precision={editableLengthPrecision(lengthUnit)} onValueChange={(v) => stageProductDimension(product.id, "width", toMillimeters(v, lengthUnit))} /></label>
                    <label>{tr("外箱高","Height")} ({lengthUnit})<NumericInput numberLocale={numberLocale} ariaLabel={`${product.sku} ${tr("外箱高","Height")}`} resetToken={numericResetVersion} showError min={fromMillimeters(.001,lengthUnit)} max={fromMillimeters(100000,lengthUnit)} onValidityChange={valid => setDimensionFieldValidity(product.id, "height", valid)} onFocusChange={handleDimensionFocusChange} value={fromMillimeters(product.height, lengthUnit)} precision={editableLengthPrecision(lengthUnit)} onValueChange={(v) => stageProductDimension(product.id, "height", toMillimeters(v, lengthUnit))} /></label>
                    <label>{tr("毛重","Gross")} ({weightUnit})<NumericInput numberLocale={numberLocale} ariaLabel={`${product.sku} ${tr("毛重","Gross")}`} resetToken={numericResetVersion} value={fromKilograms(product.weight, weightUnit)} precision={weightUnitPrecision(weightUnit)} onValueChange={(v) => updateProduct(product.id, "weight", toKilograms(v, weightUnit))} /></label>
                    {mode === "mixed" && <label>{tr("需求箱数","Cartons")}{quantityInput(product, `${product.sku} ${tr("需求箱数","Cartons")}`)}</label>}
                  </div>
                  <div className="v1-actions">
                    {mode === "mixed" && activeProducts.length > 1 && <button type="button" className="button ghost small" onClick={() => removeProduct(product.id)}><Trash2 size={14} />{tr("删除","Delete")}</button>}
                  </div>
                </div>
              </details>
              <button type="button" className="button small cargo-settings-button" disabled={hasPendingDimensionChanges||invalidNumericFields.size>0}
                onClick={()=>setActiveCargo(product.id)} aria-label={product.sku+" "+tr("朝向与规则", "Orientation & rules")}>
                <span>{tr("摆放方向")}</span>
                <bdi dir="ltr">{product.allowedOrientations?.length??(product.rotationPolicy==="fixed"?1:product.rotationPolicy==="upright"?2:6)}/6</bdi>
              </button>
              </div>
            ))}
          </div>
          <ExcelDataGrid searchResetKey={`${mode}:${enteredProducts.length}`} rows={cargoEntryRows(nominalProducts)} columns={cargoEntryColumns(lengthUnit,weightUnit,mode==="mixed",isSingleProductSet)} exportColumns={cargoEntryExportColumns(lengthUnit,weightUnit)} exportWorkbook={async()=>{const {createOrderSpreadsheet}=await import("../lib/packing/spreadsheet");return createOrderSpreadsheet(nominalProducts, language);}} label={tr("货物清单表格","Cargo Manifest Table")} searchPlaceholder={tr("搜索 SKU、套装或订单行","Search SKU, Kit or Order Row")} fileName={`CargoFit-${sheetLabels.order}.xlsx`} tableClassName="product-table compact-cargo-table" scrollClassName="product-table-wrap" className="cargo-entry-grid" pageSize={PRODUCT_PAGE_SIZE} pageIndex={productPage} onPageChange={setProductPage} exportDisabled={hasPendingDimensionChanges||invalidNumericFields.size>0} navigationDisabled={invalidNumericFields.size>0} renderRow={product=>{
                  const rowLabel=(skuCounts.get(product.sku)??0)>1?`${product.sku} [${product.id}]`:product.sku;
                  const dimensionsInvalid=(["length","width","height"] as const).some(field=>invalidNumericFields.has(`product:${product.id}:${field}`));
                  const volumePending=dimensionsInvalid||pendingDimensionProducts.has(product.id);
                  const calculatedCbm = exactCartonVolumeCbm(product);
                  return <Fragment key={product.id}><tr className={[mode==="mixed"&&kitRows?.has(product.id)?"kit-row-selected":"", mode==="mixed"&&!product.autoQuantity&&product.quantity===0?"is-zero-qty":""].filter(Boolean).join(" ")||undefined}>
                    <td className="cargo-color-cell">{mode==="mixed"&&kitRows
                      ? <input type="checkbox" className="kit-row-checkbox" aria-label={`${tr("选择箱型","Select carton type")} ${rowLabel}`} checked={kitRows.has(product.id)} onChange={event=>{const next=new Set(kitRows);if(event.target.checked)next.add(product.id);else next.delete(product.id);setKitRows(next);}}/>
                      : <input className="color-input" aria-label={tt`${rowLabel} 颜色`} type="color" value={product.color} onChange={(event) => updateProduct(product.id, "color", event.target.value)} />}</td>
                    <td className="cargo-sku-cell"><input aria-label={`${rowLabel} SKU`} maxLength={80} className="sku-input" disabled={invalidNumericFields.size>0} value={product.sku} onChange={(event) => updateProduct(product.id, "sku", event.target.value)} /><div className="cargo-row-reference"><button className="cargo-order-link" disabled={hasPendingDimensionChanges||invalidNumericFields.size>0} aria-label={`${rowLabel} ${tr("订单行","Order Row")}`} onClick={()=>setActiveOrderLine(product.id)}>{tr("订单行","Order Row")}</button><small className="order-row-reference" title={product.id}>{product.orderLine?.lineReference||product.id}</small></div>{product.orderLine&&<small className="order-row-reference">{[demoOrder?displayDemoField(product.id,product.orderLine.customer,language):product.orderLine.customer,product.orderLine.batch].filter(Boolean).join(" · ")}</small>}</td>
                    <td className="cargo-settings-cell"><button className="button small cargo-settings-button" disabled={hasPendingDimensionChanges||invalidNumericFields.size>0} onClick={()=>setActiveCargo(product.id)} aria-label={`${rowLabel} ${tr("货物设置")}`}><Box size={16}/><span className="cargo-settings-label">{tr("朝向与规则", "Orientation & rules")}</span><span className="cargo-settings-short">{tr("摆放方向")}</span><bdi dir="ltr">{product.allowedOrientations?.length??(product.rotationPolicy==="fixed"?1:product.rotationPolicy==="upright"?2:6)}/6</bdi></button></td>
                    <td className="numeric-cell" data-label={`${tr("外箱长")} (${lengthUnit})`}><NumericInput numberLocale={numberLocale} showError min={fromMillimeters(.001,lengthUnit)} max={fromMillimeters(100000,lengthUnit)} resetToken={numericResetVersion} ariaLabel={tt`${rowLabel} 外箱长`} value={fromMillimeters(product.length, lengthUnit)} precision={editableLengthPrecision(lengthUnit)} onValueChange={(value) => stageProductDimension(product.id, "length", toMillimeters(value, lengthUnit))} onValidityChange={(valid) => setDimensionFieldValidity(product.id, "length", valid)} onFocusChange={handleDimensionFocusChange} /></td>
                    <td className="numeric-cell" data-label={`${tr("外箱宽")} (${lengthUnit})`}><NumericInput numberLocale={numberLocale} showError min={fromMillimeters(.001,lengthUnit)} max={fromMillimeters(100000,lengthUnit)} resetToken={numericResetVersion} ariaLabel={tt`${rowLabel} 外箱宽`} value={fromMillimeters(product.width, lengthUnit)} precision={editableLengthPrecision(lengthUnit)} onValueChange={(value) => stageProductDimension(product.id, "width", toMillimeters(value, lengthUnit))} onValidityChange={(valid) => setDimensionFieldValidity(product.id, "width", valid)} onFocusChange={handleDimensionFocusChange} /></td>
                    <td className="numeric-cell" data-label={`${tr("外箱高")} (${lengthUnit})`}><NumericInput numberLocale={numberLocale} showError min={fromMillimeters(.001,lengthUnit)} max={fromMillimeters(100000,lengthUnit)} resetToken={numericResetVersion} ariaLabel={tt`${rowLabel} 外箱高`} value={fromMillimeters(product.height, lengthUnit)} precision={editableLengthPrecision(lengthUnit)} onValueChange={(value) => stageProductDimension(product.id, "height", toMillimeters(value, lengthUnit))} onValidityChange={(valid) => setDimensionFieldValidity(product.id, "height", valid)} onFocusChange={handleDimensionFocusChange} /></td>
                    <td className="cbm-cell" data-label="CBM (m³)"><output className="cbm-auto-value" aria-label={tt`${rowLabel} 自动计算 CBM`}>{volumePending?"—":calculatedCbm.toFixed(calculatedCbm>0&&calculatedCbm<.0001?6:4)}</output>{volumePending&&<small className="cell-unit">{dimensionsInvalid?tr("请检查尺寸","Check Dimensions"):tr("待确认尺寸","Pending Dimensions")}</small>}</td>
                    <td className="numeric-cell" data-label={`${tr("毛重")} (${weightUnit})`}><NumericInput numberLocale={numberLocale} showError resetToken={numericResetVersion} ariaLabel={tt`${rowLabel} 毛重`} value={fromKilograms(product.weight, weightUnit)} precision={weightUnitPrecision(weightUnit)} onValueChange={(value) => updateProduct(product.id, "weight", toKilograms(value, weightUnit))} onValidityChange={(valid) => setNumericFieldValidity(`product:${product.id}:weight`, valid)} />{product.weight===0&&!invalidNumericFields.has(`product:${product.id}:weight`)&&<small className="cargo-field-note">{tr("当前按零重量计算","Counted as zero mass")}</small>}</td>
                    {mode === "mixed" ? <td className="numeric-cell" data-label={tr("需求箱数")}>{quantityInput(product, `${rowLabel} ${tr("需求箱数", "Cartons")}`)}{!product.autoQuantity&&product.quantity===0&&!invalidNumericFields.has(`product:${product.id}:quantity`)&&<small className="cargo-field-note">{tr("数量为 0，本次跳过装柜","Qty 0 · Skipped")}</small>}</td> : null}
                    {mode === "mixed" || isSingleProductSet ? <><td data-label={tr("套装编码")}><input className="set-code-input" aria-label={tt`${rowLabel} 套装编码`} disabled={invalidNumericFields.size>0} maxLength={80} value={product.setCode ?? ""} placeholder={tr("留空=散箱")} readOnly={mode === "single"} onChange={(event) => updateProduct(product.id, "setCode", event.target.value)} /></td><td className="numeric-cell" data-label={tr("套内数量 (箱/套)","Cartons / Kit")}><NumericInput resetToken={numericResetVersion} ariaLabel={tt`${rowLabel} 套内数量`} value={product.unitsPerSet || 1} integer min={1} max={99} onValueChange={(value) => updateProduct(product.id, "unitsPerSet", value)} onValidityChange={(valid) => setNumericFieldValidity(`product:${product.id}:unitsPerSet`, valid)} /></td></> : null}
                    <td className="cargo-row-actions">{mode === "mixed"&&<button type="button" className="icon-button cargo-copy" aria-label={`${tr("复制","Duplicate")} ${rowLabel}`} title={product.setCode?.trim()?tr("复制完整套装","Duplicate whole kit"):tr("复制订单行","Duplicate order row")} onClick={()=>duplicateOrderRow(product.id)} disabled={hasPendingDimensionChanges||invalidNumericFields.size>0}><Copy size={16}/></button>}{mode === "mixed" || isSingleProductSet ? <button className="icon-button danger" aria-label={tt`删除 ${rowLabel}`} onClick={() => removeProduct(product.id)} disabled={activeProducts.length <= 1||hasPendingDimensionChanges}><Trash2 size={16} /></button> : null}</td>
                  </tr>
                  {showProductRules&&<tr className="cargo-rules-row"><td colSpan={cargoEntryColumns(lengthUnit,weightUnit,mode==="mixed",isSingleProductSet).length}><div className="cargo-rules-fields" role="group" aria-label={`${rowLabel} ${tr("详细规则","Detailed Rules")}`}><strong>{rowLabel} · {tr("详细规则","Detailed Rules")}</strong>{mode==="mixed"&&<label className="cargo-rule-field"><span>{tr("装载优先级")}</span><NumericInput resetToken={numericResetVersion} ariaLabel={tt`${rowLabel} 装载优先级`} value={product.priority} integer max={100} onValueChange={(value) => updateProduct(product.id, "priority", value)} onValidityChange={(valid) => setNumericFieldValidity(`product:${product.id}:priority`, valid)} /><small className="cell-meta">{tr("数值越高越先装")}</small></label>}{mode==="mixed"&&<div className="cargo-rule-field"><span>{tr("必装")}</span><label className="switch" title={tr("必装货物优先于塞货，并在缺装时单独告警")}><input aria-label={tt`${rowLabel} 必装`} type="checkbox" checked={product.mustLoad !== false} onChange={(event) => updateProduct(product.id, "mustLoad", event.target.checked)} /><span /></label></div>}<label className="cargo-rule-field"><span>{tr("方向规则")}</span>
                      <select className="constraint-select" aria-label={tt`${rowLabel} 方向规则`} value={product.rotationPolicy} onChange={(event) => updateProduct(product.id, "rotationPolicy", event.target.value)}>
                        <option value="fixed">{tr("固定方向")}</option>
                        <option value="upright">{tr("仅平面旋转")}</option>
                        <option value="any">{tr("任意旋转")}</option>
                      </select>
                    </label><div className="cargo-rule-field"><span>{tr("可承托")}</span><label className="switch" title={tr("关闭后，其他箱体不能放在此产品上方")}><input aria-label={tt`${rowLabel} 可承托`} type="checkbox" checked={shapeCanSupport(product)&&product.stackable} disabled={!shapeCanSupport(product)} onChange={(event) => updateProduct(product.id, "stackable", event.target.checked)} /><span /></label></div><div className="cargo-rule-field"><span>{tr("必须底置")}</span><label className="switch" title={tr("开启后该产品只允许摆放在集装箱地板")}><input aria-label={tt`${rowLabel} 必须底置`} type="checkbox" checked={product.bottomOnly === true} onChange={(event) => updateProduct(product.id, "bottomOnly", event.target.checked)} /><span /></label></div><label className="cargo-rule-field"><span>{tr("层数上限")}</span><NumericInput resetToken={numericResetVersion} ariaLabel={tt`${rowLabel} 层数上限`} value={product.maxStackLayers} integer max={99} onValueChange={(value) => updateProduct(product.id, "maxStackLayers", value)} onValidityChange={(valid) => setNumericFieldValidity(`product:${product.id}:maxStackLayers`, valid)} /><small className="cell-meta" title={tr("0 表示不设置人为层数上限，仍受柜高、门高、承托和载重约束")}>{tr("0 = 自动按柜高")}</small></label></div></td></tr>}
                  </Fragment>;
                }}/>
          <div className="table-note"><CircleAlert size={16} /><span>{mode === "single"
            ? tr("每行录入同一产品的一种外箱。单品容量测算不需要填写需求箱数，系统按可完整装入的套数计算。","Each row represents an outer carton of the same product. Single-product capacity uses complete kits and needs no order quantity.")
            : tr("相同“套装编码”的任意数量 SKU 会按“套内数量”组成原子批次：支持 2/3/4/5 箱及更多箱型，也支持 1:4、1:2:2 等比例；任一组成箱放不下即整套回滚。")}</span></div>
          {hasPendingDimensionChanges ? (
            <div className="dimension-edit-notice" role="status">
              <LoaderCircle size={16} />
              <span><b>{tr("尺寸录入期间暂停计算")}</b>{tr("输入区保留上一次校验结果。离开尺寸字段后统一提交长、宽、高，再确认托内布置和计算。","The last checked result stays visible. Confirm dimensions together when you leave the fields, then review the layout and calculate.")}</span>
            </div>
          ) : null}
        </section>

        {workflow==="palletized"&&<CargoLoadingAllocation products={specifiedProducts} value={palletBuild.looseQuantities} resetToken={numericResetVersion} onValidityChange={setNumericFieldValidity} onChange={looseQuantities=>changePalletBuild({...palletBuild,looseQuantities})}/>}
        </section>}
        {workflowStep===4&&<section className="wizard-page" aria-label={tr("第四步：布置预览","Step 4: Layout preview")}>
          <div className="wizard-page-heading"><div><h2>{isPalletWorkflow?tr("核对托内布置","Review pallet layout"):tr("确认散箱布置","Review loose loading setup")}</h2>
            <p>{isPalletWorkflow?tr("选择货物，填写每托箱数，确认预览后采用方案。","Select cargo, enter cartons per pallet, then review and apply the design."):tr("确认散箱如何落位，再核对装载规则。","Confirm where loose cartons may be placed before reviewing loading rules.")}</p></div></div>
          {isPalletWorkflow?<PalletBuildSettings previewActive={!toolsOpen} onPreviewReady={setPalletPreviewReady} products={activeProducts} request={palletPreviewRequest} preparedLayout={preparedPalletLayout} onPreparedLayoutChange={changePreparedLayout} layerTemplates={palletLayerTemplates} onLayerTemplatesChange={setPalletLayerTemplates} initialSpecId={palletSetupSpec} onSelectSpec={setPalletSetupSpec} onRecipePending={setPalletRecipePending} resetToken={numericResetVersion} onReset={clearNumericDraftErrors} invalid={invalidNumericFields.size>0||hasPendingDimensionChanges} value={palletBuild} only={workflow === "pallet-only"} onChange={changePalletBuild} onValidityChange={setNumericFieldValidity}/>:
            <article className="panel layout-method-review"><h3>{floorPallets?tr("使用底层托盘","Floor pallets"):tr("散箱直接装柜","Loose cartons")}</h3><p>{floorPallets
              ? `${catalogName(floorPallets)} · ${showDims(floorPallets.length,floorPallets.width,floorPallets.height)}`
              :tr("纸箱在柜内直接排列，后续计算会生成实际箱位。","Cartons are arranged directly in the container. Calculation generates the exact placements.")}</p>
              {floorPallets&&<p>{floorPallets.allowFloorCargo?tr("允许使用底托外的地板空间。","Floor space outside the pallets can be used."):tr("货物仅放在底层托盘上。","Cartons must be placed on floor pallets.")}</p>}
              <button type="button" className="button small" onClick={()=>goToStep(2)}>{tr("修改底层托盘","Edit floor pallets")}</button>
            </article>}
        </section>}
        {workflowStep===5&&<section className="wizard-page" aria-label={tr("第五步：装载规则","Step 5: Loading rules")}>
          <div className="wizard-page-heading"><div><h2>{tr("核对装载规则","Review loading rules")}</h2><p>{tr("按货物和现场要求核对朝向、承托及装载顺序。","Review orientation, support and loading order for this shipment.")}</p></div></div>
          {expansionControls}
          {expandedOrder && cargoFitWarnings}
          {workflow !== "pallet-only" && <section id="planning-targets" className="task-targets"><h3>{tr("计算偏好与计划目标")}</h3><div className="wizard-preference-grid">            <article className="panel mode-panel">
              <div className="panel-head compact"><div><span className="section-kicker">01</span><h2>{tr("计算偏好","Solver preferences")}</h2></div></div>
              <div className="strategy-divider" />
              <div className="rule-gap" role="group" aria-label={tr("安全间隙")}>
                <strong>{tr("安全间隙")} · <bdi dir="ltr">{showLength(clearance)} {lengthUnit}</bdi></strong>
                {[0,10,15,25].map(mm=><button key={mm} type="button" className="button small" aria-pressed={clearance===mm}
                  onClick={()=>{if(clearance!==mm){setClearance(mm);markDirty();}}}><bdi dir="ltr">{showLength(mm)} {lengthUnit}</bdi></button>)}
                <small>{tr("自动从有效柜内空间扣除")}</small>
              </div>
              <div className="strategy-heading"><strong>{tr("独立求解算法")}</strong><span>{strategy === "practical" ? tr("优先直立、完整承托和紧凑堆叠", "Prioritize upright placement, full support and compact stacks") : tr("高密度搜索参考")}</span></div>
              <div className="segmented strategy-segmented" role="group" aria-label={tr("装柜执行策略")}>
                <button aria-pressed={strategy === "practical"} className={strategy === "practical" ? "active" : ""} onClick={() => switchStrategy("practical")}><ShieldCheck size={16} /><span>{manifestLabels.practical}<small className="strategy-count">{dirty
                  ? tr("待重新计算")
                  : cachedPracticalPlan
                    ? `${formatNumber(practicalPredictionDisplay ?? 0)} ${reversePlan.displayUnit === "set" ? tr("套") : tr("箱")}`
                    : status === "working"
                      ? tr("计算中")
                      : practicalPredictionDisplay === null ? tr("待计算") : tt`目标 ${formatNumber(practicalPredictionDisplay)} ${reversePlan.displayUnit === "set" ? tr("套") : tr("箱")}`}</small></span></button>
                <button aria-pressed={strategy === "maximum"} className={strategy === "maximum" ? "active" : ""} onClick={() => switchStrategy("maximum")}><Gauge size={16} /><span>{tr("高密度参考")}<small className="strategy-count">{dirty
                  ? tr("待重新计算")
                  : cachedMaximumPlan
                    ? `${formatNumber(maximumPredictionDisplay ?? 0)} ${reversePlan.displayUnit === "set" ? tr("套") : tr("箱")}`
                    : status === "working" ? tr("计算中") : tr("待计算")}</small></span></button>
              </div>
              <p className="strategy-help">{tr("完成录入后统一生成双算法快照；切换后，数量、三视图、3D、进度、指标和导出同时采用对应坐标。")}</p>
              {solverSchedule === "practical-first" ? (
                <p className="mobile-compute-note"><ShieldCheck size={15} /><span><strong>{tr("设备节能计算已启用")}</strong>{tr("先生成可直接使用的现场方案，再后台补算高密度参考；高密度超时或失败不会清空现场结果。")}</span></p>
              ) : null}
              {strategy === "practical" ? (
                <div className="practical-target">
                  <div><strong>{tr("现场经验装载率")}</strong><span>{tr("仅影响现场算法 · 完整支撑")}</span></div>
                  <div className="target-input"><input aria-label={tr("现场经验装载率滑块")} type="range" min="50" max="95" step="0.5" value={practicalTargetPercent} onChange={(event) => { setNumericFieldValidity("target:practical", true); setPracticalTargetPercent(clampNumber(event.target.value, DEFAULT_PRACTICAL_TARGET * 100, 50, 95)); markDirty(); }} /><NumericInput resetToken={numericResetVersion} ariaLabel={tr("现场经验装载率")} value={practicalTargetPercent} min={50} max={95} precision={1} onValueChange={(value) => { setPracticalTargetPercent(value); markDirty(); }} onValidityChange={(valid) => setNumericFieldValidity("target:practical", valid)} /><b>%</b></div>
                </div>
              ) : <p className="strategy-warning">{tr("独立运行三维分区动态规划和多起点自由空间搜索；允许侧翻与 68% 以上局部承托。它是高密度启发式参考，不是全局最优证明，也不能直接替代现场指导书。")}</p>}
            </article>

            <article className="panel reverse-panel">
              <div className="panel-head"><div><span className="section-kicker">02</span><h2>{mode === "single" ? tr("计划目标与装载上限") : tr("目标利用率倒推")}</h2></div><span className="pill">{mode === "single" ? tr("计划量 ≠ 最大量") : tr("按当前 SKU 比例")}</span></div>
              <div className="target-control">
                <div><Layers3 size={16} /><span><strong>{tr("目标体积利用率")}</strong><small>{tr("按有效柜内容积倒推")}</small></span></div>
                <div className="target-input"><input aria-label={tr("目标体积利用率滑块")} type="range" min="1" max="100" value={targetVolumePercent} onChange={(event) => { setNumericFieldValidity("target:volume", true); setTargetVolumePercent(numberValue(event.target.value)); markDirty(); }} /><NumericInput resetToken={numericResetVersion} ariaLabel={tr("目标体积利用率")} value={targetVolumePercent} integer min={1} max={100} onValueChange={(value) => { setTargetVolumePercent(value); markDirty(); }} onValidityChange={(valid) => setNumericFieldValidity("target:volume", valid)} /><b>%</b></div>
              </div>
              <div className="target-control">
                <div><Weight size={16} /><span><strong>{tr("目标载重利用率")}</strong><small>{tr("按柜型最大载重倒推")}</small></span></div>
                <div className="target-input"><input aria-label={tr("目标载重利用率滑块")} type="range" min="1" max="100" value={targetWeightPercent} onChange={(event) => { setNumericFieldValidity("target:weight", true); setTargetWeightPercent(numberValue(event.target.value)); markDirty(); }} /><NumericInput resetToken={numericResetVersion} ariaLabel={tr("目标载重利用率")} value={targetWeightPercent} integer min={1} max={100} onValueChange={(value) => { setTargetWeightPercent(value); markDirty(); }} onValidityChange={(valid) => setNumericFieldValidity("target:weight", valid)} /><b>%</b></div>
              </div>
              <div className="reverse-count-grid">
                <div>
                  <span>{tr("体积倒推")}</span>
                  <strong>{formatNumber(reversePlan.volumeLimitedDisplay)} {reversePlan.displayUnit === "set" ? tr("套") : tr("箱")}</strong>
                  <small>{reversePlan.displayUnit === "set" ? tt`共 ${formatNumber(reversePlan.volumeLimitedDisplay * reversePlan.cartonsPerSet)} 箱 · ` : ""}{tr("目标 ")}{targetVolumePercent}%</small>
                </div>
                <div>
                  <span>{tr("载重倒推")}</span>
                  <strong>{reversePlan.weightLimitedDisplay === null ? tr("缺少重量") : `${formatNumber(reversePlan.weightLimitedDisplay)} ${reversePlan.displayUnit === "set" ? tr("套") : tr("箱")}`}</strong>
                  <small>{reversePlan.displayUnit === "set" && reversePlan.weightLimitedDisplay !== null ? tt`共 ${formatNumber(reversePlan.weightLimitedDisplay * reversePlan.cartonsPerSet)} 箱 · ` : ""}{tr("目标 ")}{targetWeightPercent}%</small>
                </div>
                <div className="recommended">
                  <span>{mode === "single" ? strategy === "practical" ? tr("现场方案预测") : tr("高密度参考预测") : tr("算术计划量（待试装）","Arithmetic plan (not yet packed)")}</span>
                  <strong>{mode==="mixed"?`${formatNumber(reversePlan.recommendedTotal)} ${tr("箱")}`:dirty ? tr("待重新计算") : selectedPredictionDisplay === null ? status === "working" ? tr("计算中") : tr("待计算") : `${formatNumber(selectedPredictionDisplay)} ${reversePlan.displayUnit === "set" ? tr("套") : tr("箱")}`}</strong>
                  <small>{mode==="mixed"?tr("尚未核验完整包装、摆放和承重；计算后可在装箱方案中试算补货。","Complete packaging, placement and loads are not yet checked; run a replenishment trial after calculating the order."):selectedCachedPlan
                    ? tt`${reversePlan.displayUnit === "set" ? tt`共 ${formatNumber(selectedPlanCartons)} 箱 · ` : ""}已按当前${strategy === "practical" ? tr("现场") : tr("极限")}算法生成并独立校验`
                    : mode === "single" && strategy === "maximum"
                    ? selectedPredictionDisplay === null ? tr("等待独立极限结果") : tt`共 ${formatNumber(selectedPlanCartons)} 箱 · 不受 ${targetVolumePercent}% / ${targetWeightPercent}% 计划预留限制`
                    : `${reversePlan.displayUnit === "set" ? tt`共 ${formatNumber(reversePlan.recommendedTotal)} 箱 · ` : ""}${reversePlan.limitingFactor === "volume" ? tr("受体积目标限制") : reversePlan.limitingFactor === "weight" ? tr("受载重目标限制") : tr("两个目标同时达到")}`}</small>
                </div>
              </div>
              <div className="ratio-chips" aria-label={tr("各 SKU 建议箱数")}>
                {selectedPredictionQuantities.map((item) => <span key={item.productId}><b>{item.sku}</b>{formatNumber(item.suggestedQuantity)}{tr(" 箱")}</span>)}
              </div>
              <button className="reverse-apply-button" onClick={mode === "single" ? ()=>goToStep(6) : applyReversePlan} disabled={status === "working" || hasPendingDimensionChanges || reversePlan.recommendedTotal <= 0}><ShieldCheck size={17} />{mode === "single"
                ? status === "working" ? tr("正在同步双算法方案…") : tr("前往核对计算","Continue to review")
                : tr("将算术数量填入订单（随后计算）","Fill arithmetic quantities into order (calculate next)")}</button>
              <p className="reverse-note">{dirty
                ? tr("输入已修改，计算后再展示经过校验的统一建议。")
                : status === "working" && selectedCachedPlan
                  ? tr("当前所选算法已完成并可查看、打印或导出；另一套算法继续在后台独立计算。")
                  : status === "working"
                    ? tr("当前所选算法仍在计算；若另一算法先完成，可切换查看其已校验坐标。")
                : mode === "single"
                  ? tt`体积/载重先倒推上限，算法再验证真实可装量；当前统一建议 ${formatNumber(selectedFeasibleRecommendation.displayQuantity)} ${reversePlan.displayUnit === "set" ? tr("套") : tr("箱")}。切换算法会同步切换整张坐标方案。`
                  : tr("倒推先保持当前 SKU 数量比例；箱型方向、门洞和碎片空间会影响最终实际利用率，应用后将用装箱算法重新验证。")}</p>
            </article>
</div></section>}
          <div id="loading-rules"><LoadingRuleSettings inline rules={loadingRules} products={products} onDraftChange={receiveRulesDraft} onSave={()=>{}} onClose={()=>{}}/></div>
        </section>}
        {workflowStep===6&&<section className="wizard-page" aria-label={tr("第六步：核对计算","Step 6: Review and calculate")}>
          <div className="wizard-page-heading"><div><h2>{tr("核对后开始计算","Review and calculate")}</h2><p>{tr("确认柜型、包装、订单数量和装载规则。","Confirm the container, packaging, order quantities and loading rules.")}</p></div></div>
          <CartonExpansion products={nominalProducts} unit={lengthUnit} value={cartonExpansionPercent} />
          {expandedOrder && cargoFitWarnings}
          <div className="workflow-review-grid">
            <article className="panel"><h3>{tr("柜型与装载方式","Container and method")}</h3>
              <strong>{workflow==="pallet-only"?tr("只打托","Palletize only"):transportSpaceName(container)}</strong>
              {workflow!=="pallet-only"&&<p>{showDims(container.length,container.width,container.height)} · {showWeight(container.maxWeight)} {weightUnit}</p>}
              <button type="button" className="button small" onClick={()=>goToStep(1)}>{tr("修改柜型","Edit container")}</button></article>
            <article className="panel"><h3>{tr("包装与托内布置","Packaging and layout")}</h3>
              {isPalletWorkflow?<ul className="review-packaging-specs">{palletSpecifications(palletBuild).filter(s=>s.maxPallets>0).map(s=><li key={s.id}><strong>{catalogName(s.config)}</strong><small>{showDims(s.config.length,s.config.width)} · {tr("可用","Available")} {s.maxPallets} {tr("托","units")}</small></li>)}</ul>:<strong>{floorPallets?catalogName(floorPallets):tr("散箱直接装柜","Loose cartons")}</strong>}
              {isPalletWorkflow&&<p>{palletBuild.oneKitPerPallet?tr("一套一托","One kit per pallet"):tr("按包装限制打托","Palletize to packaging limits")} · {formatNumber(palletBuild.maxPallets)} {tr("托上限","pallet limit")}</p>}
              <button type="button" className="button small" onClick={()=>goToStep(4)}>{tr("查看布置","Review layout")}</button></article>
            <article className="panel"><h3>{tr("货物清单","Cargo manifest")}</h3>
              <strong>{formatNumber(activeProducts.length)} {tr("种箱规","carton types")}{mode==="mixed"&&` · ${formatNumber(activeProducts.reduce((sum,p)=>sum+p.quantity,0))} ${tr("箱","cartons")}`}</strong>
              {setInputSummaries.length>0&&<p>{mode==="mixed"?`${formatNumber(setInputSummaries.reduce((sum,set)=>sum+set.completeSets,0))} ${tr("完整套","complete kits")}`:`${setInputSummaries[0].cartonsPerSet} ${tr("箱/套","cartons per kit")}`}</p>}
              {workflow==="palletized"&&<p>{tr("待打托","To palletize")} {activeProducts.reduce((sum,p)=>sum+p.quantity-(palletBuild.looseQuantities?.[p.id]??0),0)} · {tr("直接散装","Loose")} {Object.values(palletBuild.looseQuantities??{}).reduce((sum,n)=>sum+n,0)} {tr("箱","cartons")}</p>}
              <button type="button" className="button small" onClick={()=>goToStep(3)}>{tr("修改货物","Edit cargo")}</button></article>
            <article className="panel"><h3>{tr("装载规则","Loading rules")}</h3>
              <strong>{loadingRules.layout==="compact-stacks"?tr("紧凑堆叠","Compact stacks"):loadingRules.layout==="layers"?tr("逐层摆放","Build in layers"):loadingRules.layout==="deep-first"?tr("从柜内深处开始","Load deep-first"):tr("自动布置","Automatic layout")}</strong>
              {workflow!=="pallet-only"&&<p>{strategy==="practical"?manifestLabels.practical:tr("高密度参考")} · {tr("安全间隙")} <bdi dir="ltr">{showLength(clearance)} {lengthUnit}</bdi></p>}
              {workflow!=="pallet-only"&&<p>{tr("目标体积利用率")} {targetVolumePercent}% · {tr("目标载重利用率")} {targetWeightPercent}%</p>}
              <p>{tr("摆放方向")} · {activeProducts.slice(0,3).map(p=><span key={p.id}> <bdi>{p.sku}</bdi> <bdi dir="ltr">{p.allowedOrientations?.length??(p.rotationPolicy==="fixed"?1:p.rotationPolicy==="upright"?2:6)}/6</bdi> </span>)}{activeProducts.length>3?"…":""}</p>
              <button type="button" className="button small" onClick={()=>goToStep(5)}>{tr("修改规则","Edit rules")}</button></article>
          </div>
        </section>}
        {workflowStep===7 && <section className="wizard-page" aria-label={tr("第七步：查看方案","Step 7: Results")}>
          <div className="wizard-page-heading"><div><h2>{tr(workflow === "pallet-only" ? "打托方案" : "装箱方案", workflow === "pallet-only" ? "Pallet plan" : "Loading plan")}</h2><p>{workflow==="pallet-only"?tr("独立托盘编组","Independent pallet layout"): <>{transportSpaceName(result?.container ?? container)} · {isPalletWorkflow?tr("先打托，再装柜","Palletize first, then load"):floorPallets?tt`使用托盘 ${showDims(floorPallets.length,floorPallets.width,floorPallets.height)}`:tr("直接装柜，无底层托盘")}</>}</p></div><div className="studio-actions">
            {mixEligible&&<button type="button" className="button primary" data-testid="open-load-mix" disabled={!canMix} onClick={()=>goToStep(8)}>8 · {workflowStepLabel(8,workflow)} <ChevronRight size={16}/></button>}
            {result?.palletization&&<FreePalletButton key={result.id} only={workflow==="pallet-only"} plan={result} products={activeProducts}
              disabled={upgradesDisabled||dirty||!!resultAudit?.hasErrors||studioOpen} onAdopt={adoptDeckLayout}/>}
            {workflow!=="pallet-only"&&openStudio}<button className="button" onClick={()=>goToStep(3)}><ChevronLeft size={16}/>{tr("修改货物或布置","Edit cargo or layout")}</button></div></div>
          {resultAngles.length>0&&<div className="studio-pose-summary" data-testid="pose-summary">
            <strong><bdi dir="ltr">{resultAngles.some(a=>a.startsWith("Rx"))?"XYZ":"Rz"} · {resultAngles.slice(0,5).map(a=>a.startsWith("Rx")?a:Number.parseFloat(a).toLocaleString(numberLocale,{maximumFractionDigits:9})+"°").join(" / ")}{resultAngles.length>5?" … +"+(resultAngles.length-5):""}</bdi></strong>
            <button type="button" className="button primary small" data-testid="pose-backup" onClick={backupWorkspace} disabled={hasPendingDimensionChanges||!!invalidNumericFields.size}><Download size={15}/>{tr("备份工作区","Back up workspace")} · JSON</button>
            <button type="button" className="button small" data-testid="pose-download" onClick={exportJson} disabled={!canExport}>{tr("导出方案 JSON","Export plan JSON")}</button>
            <button type="button" className="button small" data-testid="pose-csv" onClick={exportReadableCsv} disabled={!canExport}>{readableCsvLabel}</button>
            <button type="button" className="button small" data-testid="pose-xlsx" onClick={()=>void downloadPackingListExcel()} disabled={!canExport}>Excel · XYZ / Rx Ry Rz</button>
          </div>}
          {expandedOrder && <div className="helper-text"><strong>{cartonExpansionLabels(language).title} <bdi dir="ltr">{cartonExpansionPercent.toLocaleString(numberLocale,{maximumFractionDigits:12})}%</bdi></strong> · {nominalProducts.some(p=>p.dimensionAllowance?.axisPercent)&&cartonAxisCopy[language][1]} {cartonExpansionLabels(language).exports}</div>}
          {result&&<div id="result-navigation" className="result-task-nav"><WorkbenchTabs label={tr("装柜结果","Loading results")} value={resultPane} onChange={pane=>{
            setResultPane(pane);
            requestAnimationFrame(()=>{
              const controls=document.querySelector(".result-keyline");
              if(controls&&controls.getBoundingClientRect().top<0)controls.scrollIntoView({block:"start"});
            });
          }} items={[
            ["view",workflow==="pallet-only"?tr("打托预览","Pallet preview"):tr("装柜预览","Load preview")],["review",tr("装载明细与复核","Breakdown & review")],["optimize",tr("优化试算","Optimization")],["exports",tr("清单与导出","Manifests & exports")],
          ]}/>
            <div className="result-task-count"><strong><bdi dir="ltr">{formatNumber(result.metrics.loadedCount)} / {formatNumber(result.metrics.requestedCount)}</bdi> {tr("箱","cartons")}</strong>
          {result&&canOpenFleet&&!dirty&&result.summaries.some(s=>s.requested>s.loaded)&&
            <div className="manifest-remainder"><span>{manifestLabels.unallocated} · {formatNumber(result.summaries.reduce((n,s)=>n+Math.max(0,s.requested-s.loaded),0))} {tr("箱")}</span>
              <button className="button primary small" data-testid="continue-order" type="button" onClick={openFleet}>{manifestLabels.fleet}</button></div>}
            </div>
          </div>}
          <div className="result-keyline">
          <div className="plan-command-bar">
          <div className="result-strategy-switch" role="group" aria-label={tr("方案算法切换")}><button className={strategy==="practical"?"selected":""} aria-pressed={strategy==="practical"} disabled={!!layoutTrial||!!resultBundle&&layoutAdoption===resultBundle&&!layoutReviews[loadingRules.layout]?.practical?.ok} onClick={()=>switchStrategy("practical")}><ShieldCheck size={18}/><span><strong>{strategy==="practical"&&blockingCargoGap?tr("现场方案 · 不通过","Practical candidate · failed"):manifestLabels.practical}</strong><small>{strategyLabel("practical", cachedPracticalPlan)}</small></span></button><button className={strategy==="maximum"?"selected":""} aria-pressed={strategy==="maximum"} disabled={!!layoutTrial||!!resultBundle&&layoutAdoption===resultBundle&&!layoutReviews[loadingRules.layout]?.maximum?.ok} onClick={()=>switchStrategy("maximum")}><Gauge size={18}/><span><strong>{maximumResultTitle}</strong><small>{strategyLabel("maximum", cachedMaximumPlan)}</small></span></button></div>
          <div className="plan-command-actions"><details className="plan-calculation-menu"><summary className="button"><Settings2 size={15}/>{tr("计算设置", "Calculation settings")}</summary><div className="plan-calculation-panel">          <section className="calculation-controls" aria-label={tr("计算控制")}><label><input type="checkbox" checked={autoCalculate} onChange={e=>setAutoCalculate(e.target.checked)}/>{tr("方案阶段自动更新")}</label><label>{tr("计算时限")}<select aria-label={tr("计算时限")} value={calculationBudget} onChange={e=>setCalculationBudget(Number(e.target.value))}><option value={0}>{tr("按设备自动")}</option>{[15,35,60,120].map(seconds=><option key={seconds} value={seconds}>{calculationDuration(seconds,language)}</option>)}</select></label></section></div></details>{needsPalletRecipe&&<button className="button" type="button" disabled={upgradesDisabled} onClick={reviewPalletRecipe}>{tr("打托预览","Pallet preview")}</button>}<button className="button primary" disabled={upgradesDisabled||palletRecipePending||setupInvalid} onClick={recalculatePlan}>{tr("重新计算方案")}</button>{status==="working"&&<button className="button" onClick={stopCalculation}>{layoutTrial?tr("停止布局试算","Stop layout trial"):tr("停止并保留已完成方案")}</button>}</div>

          </div>
          {result && <section className="result-layout-picker" data-testid="result-layout-picker" aria-label={tr("对比装载布局","Compare loading layouts")}>
            <div><strong>{layoutRestriction?tr("装载规则","Loading rules"):tr("对比装载布局","Compare loading layouts")}</strong>
              <small>{layoutRestriction??tr("只采用装齐并通过排布筛查的布局。不合格的试算不会替换当前方案。","Only complete layouts that pass screening are selectable. Rejected trials never replace the current plan.")}</small>
              {!layoutRestriction && RESULT_LAYOUTS.some(({id})=>id!==loadingRules.layout&&
                (!layoutReviews[id]||layoutReviews[id]?.[strategy].issues.includes("incomplete"))) && <button type="button" className="button small" disabled={upgradesDisabled || dirty}
                onClick={()=>compareLayouts()}>{tr("预先试算其余布局","Prepare alternative layouts")}</button>}</div>
            {layoutRestriction?<div className="result-layout-actions">
              <button className="button small" type="button" onClick={()=>goToStep(4)}>{tr("查看布置","Review layout")}</button>
              <button className="button small" type="button" onClick={()=>goToStep(5,"loading-rules",true)}>{tr("修改规则","Edit rules")}</button>
              {capacityTrial&&<button className="button small" type="button" onClick={()=>scrollTo("loading-diagnosis",true)}>{tr("装载诊断与补货试算", "Loading diagnosis and replenishment trials")}</button>}
            </div>:<div className="result-layout-options" role="group" aria-label={tr("装载布局","Loading layout")}>
              {RESULT_LAYOUTS.map(item=>{
                const assessed=layoutReviews[item.id]?.[strategy],selected=loadingRules.layout===item.id;
                return <button type="button" key={item.id} data-layout-id={item.id} className="button small" aria-pressed={selected}
                  disabled={selected || upgradesDisabled || dirty} onClick={()=>compareLayouts(item.id)}>
                  {tr(item.zh,item.en)}
                  {layoutTrial===item.id ? <small>{tr("试算中","Testing")}</small>:assessed&&<small>
                    {assessed.issues.includes("incomplete") ? tr("计算未完成","Trial unfinished") :
                    <>{formatNumber(assessed.count)}/{formatNumber(assessed.requested)} {tr("箱","cartons")} · {assessed.ok?(selected?tr("当前布局","Current layout"):tr("可切换","Available")):
                      [
                        workspaceKind[language][2],
                        ...(assessed.issues.includes("quantity") ? [tr("未装齐","Shortfall")] : []),
                        ...(assessed.issues.includes("gap") ? [tr("空隙不合格","Gap hold")] : []),
                        ...(assessed.issues.includes("duplicate") ? [tr("箱位相同","Same positions")] : []),
                        ...(assessed.issues.includes("geometry") || assessed.issues.includes("unverified") ? [tr("未通过复核","Review hold")] : []),
                      ].join(" · ") || tr("未通过复核","Review hold")}</>}
                  </small>}
                </button>;
              })}
            </div>}
          </section>}
          </div>
          {result&&blockingWallVoid&&!blockingCargoGap&&<div className="v7-export-gate-banner" role="alert" data-testid="blocking-wall-void">
            <strong>{tr("侧壁或柜端大空隙，方案仅供复核","Large side or end void: draft only")}</strong>
            <span>{tr("已检出侧壁净空","Detected side void")} {showLength(wallScreenDepths!.sideMm)} {lengthUnit} · {tr("计入拦截的柜端净空","Screened end void")} {showLength(wallScreenDepths!.endMm)} {lengthUnit} · {tr("请重新排布并复核实际固定","Repack and review actual restraints")}</span>
          </div>}
          {result?.strategy==="maximum"&&maximumIsDiagnostic&&<div className="v7-export-gate-banner" role="alert" data-testid="underperforming-maximum">
            <strong>{tr("高密度试算装得更少，不是容量上限","The high-density trial loaded less; it is not a capacity limit")}</strong>
            <span>{tr("这里只保留试算用于对照。请重新计算方案并逐项核对未装货物，不要按此结果指导装柜。","This trial is kept for comparison only. Recalculate and review each unloaded order line; do not use this result as loading instructions.")}</span>
          </div>}
          {result&&blockingCargoGap&&<div className="v7-export-gate-banner" role="alert" data-testid="blocking-cargo-gap">
            <strong>{tr("柜内货组间空隙过大，不可作为正式装柜方案","Internal cargo gap too large: not a formal loading plan")}</strong>
            <span>{tr("最大连续箱间空隙","Largest continuous gap between cartons")} {showLength(gapReport!.largestInternalMm)} {lengthUnit} · {tr("同一水平路径累计空隙","Cumulative gaps along one horizontal path")} {showLength(gapReport!.maxCumulativeMm)} {lengthUnit} · {tr("需重新排布并复核","Repack and review")}</span>
          </div>}
          {result&&(reviewPending||reviewUnavailable)&&<p role="status" data-plan-review-state={reviewPending?"pending":"error"}>{reviewPending?tr("正在后台复核此方案的路径、承托与空隙。复核完成前不能导出或签发。","Checking access, support and gaps in the background. Export and release are locked until review finishes."):tr("工程复核未完成。请重新计算后复核，当前不能导出或签发。","Engineering review did not complete. Recalculate before export or release.")}</p>}
          {result&&resultPane!=="view"&&<ResultOverview plan={result} searching={status==="working"} review={planReview} pending={hasPendingDimensionChanges} auditError={!!resultAudit?.hasErrors} onReview={()=>scrollTo("plan-review",true)} onSummary={()=>scrollTo("load-summary",true)}/>}
          {result && !dirty && !resultAudit?.hasErrors && canAutoQuantities && autoGroups.length > 0 && <section className="order-audit-banner" aria-label={tr("自动补装结果", "Auto-fill result")}>
            <div className="fill-order-heading">
              <strong>{tr("自动补装结果", "Auto-fill result")}</strong>
              <button type="button" className="button small" disabled={status==="working" || upgradesDisabled || !result.validation.valid || !result.metrics.loadedCount || result.summaries.some(s => s.unloaded > 0)}
                onClick={() => downloadOrderCsv(expandedOrder ? withNominalCartonSizes(activeProducts,products) : activeProducts)}>
                <Download size={15} aria-hidden="true"/>{tr("导出补装后订单", "Export filled order")}
              </button>
            </div>
            {workflow==="palletized" && <AutomaticPalletSummary result={result} group={autoGroups[0]}/> }
            <ul>{autoGroups.map(group => {
              const product = group[0];
              const code = product.setCode?.trim();
              const count = code ? result.setSummaries?.find(row => row.setCode === code)?.loadedSets : result.summaries.find(row => row.productId === product.id)?.loaded;
              return <li key={product.id}>{code || product.sku} · {formatNumber(count ?? 0)} {code ? tr("完整套", "complete kits") : tr("箱", "cartons")}</li>;
            })}</ul>
            <small>{result.summaries.some(row => row.unloaded > 0) ? tr("指定箱数尚未装齐，已暂停自动补装。", "Fixed quantities are incomplete. Auto-fill is paused.") : tr("结果为当前约束下搜索到的可行装载量。", "Counts reflect a feasible layout found under the current constraints.")}</small>
          </section>}
          <div className="workbench-pane result-view-pane" data-has-result={Boolean(result)} hidden={!!result&&resultPane!=="view"}>
          <section id="result" className="viewer-column">
            <div className="viewer-head">
              <div><h3>{tr("装载视图","Loading views")}</h3></div>
              <div className="viewer-status-group">
                {result?.mode === "single" ? <div className={`plan-context-chip ${result.strategy === "maximum" ? "capacity" : "planned"}`}><b>{result.strategy === "maximum" ? tr("高密度参考方案") : tr("现场计划方案")}</b><span>{formatNumber(resultLoadedDisplay)} {resultDisplayUnit === "set" ? tr("套") : tr("箱")}{tr(" · 统一建议 ")}{formatNumber(selectedFeasibleRecommendation.displayQuantity)} {reversePlan.displayUnit === "set" ? tr("套") : tr("箱")}{resultPlanningDelta ? ` · ${resultPlanningDelta > 0 ? "+" : "−"}${formatNumber(Math.abs(resultPlanningDelta))}` : tr(" · 一致")}</span></div> : null}
                {result && result.placements.length > 0 && <span className="scene-layer-summary">
                  {tr("实际箱层","Carton layers")} {result.placements.reduce((max,b)=>Math.max(max,b.layer),1)}

                </span>}
                <div className="validation-chip">{hasPendingDimensionChanges ? <LoaderCircle size={16} /> : result?.metrics.loadedCount === 0 ? <AlertTriangle size={16} style={{color:"var(--status-warn-fg)"}} /> : result?.validation.valid ? <CheckCircle2 size={16} /> : status === "working" ? <LoaderCircle className="spin" size={16} /> : <AlertTriangle size={16} style={{color:"var(--status-fail-fg)"}} />}<span>{viewportGeometryText(language,{editing:hasPendingDimensionChanges,working:status==="working",plan:result?{loadedCount:result.metrics.loadedCount,valid:result.validation.valid}:undefined})}</span></div>
                {result&&<ViewportEngineeringReview plan={result} review={planReview} pending={hasPendingDimensionChanges}
                  auditError={!!resultAudit?.hasErrors} onReview={()=>scrollTo("plan-review",true)}/>}
              </div>
            </div>
            {reviewFocus&&<ReviewFocusStrip focus={reviewFocus} select={pick=>locateReview(pick,false)}/>}
            {result?.metrics.loadedCount === 0 && <ZeroLoadNotice result={result} products={activeProducts} unit={lengthUnit} onEdit={id=>{goToStep(3);if(id)setActiveCargo(id);}}/>}
            {result ? (
              <PlanViews result={result} settled={status!=="working"||!!layoutTrial} visibleProducts={visibleProducts} visibleCount={packingProgress}
                primaryCountLabel={palletPlayback.isPalletMode ? tt`${formatNumber(loadedPalletsCount)} 托` : progressSummary?.isSetMode ? tt`${formatNumber(progressSummary.completedSets)} 套` : tt`${formatNumber(packingProgress)} 箱`}
                secondaryCountLabel={palletPlayback.isPalletMode ? tt`${formatNumber(packingProgress)} 箱` : progressSummary?.isSetMode ? tt`${formatNumber(progressSummary.visibleCartons)} 箱` : undefined}
                renderPrintSvg={renderPrintViews} activeView={cameraProjection==="orthographic"?cameraView:"free"} onViewSelect={selectOrthographicView}
                viewRevision={viewRevision}
                scene={!planEditor?<EditorActionsLoader onReady={setEditorActions}/>:<SceneErrorBoundary resetKey={result.id}>
                <ContainerScene
                  active={resultPane === "view"}
                  result={result}
                  editor={planEditor}
                  locateRef={attachSceneLocate}
                  transportGap={reviewFocus?.mark}
                  products={activeProducts}
                  onAdopt={adoptManualPlan}
                  visibleProducts={visibleProducts}
                  visibleCount={packingProgress}
                  onVisibleCountChange={value=>{setIsPlaying(false);setPackingProgress(value);}}
                  cameraView={cameraView}
                  projectionMode={cameraProjection}
                  onCameraViewChange={setCameraView}
                  onProjectionModeChange={setCameraProjection}
                />
              </SceneErrorBoundary>}/>
            ) : (
              <div className="scene-shell" role="region" aria-label={tr("可交互三维装柜视图")}>
                <div className="scene-empty">
                  <div className="scene-empty-cube" aria-hidden="true" />
                  <strong>{status === "working" ? tr("正在同步最新方案") : tr("等待计算方案")}</strong>
                  <span>{status === "working" ? tr("所选算法完成后会立即显示；另一算法继续在后台计算") : tr("填写左侧参数后，柜内真实摆放会显示在这里")}</span>
                </div>
              </div>
            )}
            {result ? (
              <>
                <div className="packing-timeline">
                  <button className="timeline-play" onClick={togglePackingPlayback} disabled={!result.placements.length} aria-label={isPlaying ? tr("暂停码垛动画") : tr("播放码垛动画")}>{isPlaying ? <Pause size={15} /> : <Play size={15} />}</button>
                  <div className="timeline-count">{palletPlayback.isPalletMode
                    ? <><strong>{wrapOrderedNumerals(tt`整托 ${formatNumber(loadedPalletsCount)} / ${formatNumber(palletPlayback.totalPallets)} 托`)}</strong><span>{wrapOrderedNumerals(tt`逐托装柜 · 含 ${formatNumber(packingProgress)} / ${formatNumber(result.placements.length)} 箱 · ${palletPlayback.steps.length ? Math.round((currentPalletStepIndex / palletPlayback.steps.length) * 100) : 0}% · 柜内 → 箱门`)}</span></>
                    : progressSummary?.isSetMode
                    ? <><strong>{tr("整套 ")}<bdi dir="ltr">{formatNumber(progressSummary.completedSets)} / {formatNumber(progressSummary.totalSets)}</bdi>{tr(" 套")}</strong><span>{tr("箱级进度 ")}<bdi dir="ltr">{formatNumber(progressSummary.visibleCartons)} / {formatNumber(progressSummary.totalCartons)}</bdi>{tr(" 箱 · ")}{result.placements.length ? Math.round((packingProgress / result.placements.length) * 100) : 0}{tr("% · 柜内 → 箱门")}</span></>
                    : <><strong><bdi dir="ltr">{formatNumber(packingProgress)} / {formatNumber(result.placements.length)}</bdi>{tr(" 箱")}</strong><span>{tr("动画进度，非整柜容量 · ","Playback, not container capacity · ")}{result.placements.length ? Math.round((packingProgress / result.placements.length) * 100) : 0}{tr("% · 柜内 → 箱门")}</span></>}</div>
                  <input aria-label={palletPlayback.isPalletMode ? tr("逐托装柜进度", "Pallet-by-pallet loading progress") : progressSummary?.isSetMode ? tr("套装箱级码垛进度") : tr("码垛进度")} type="range" min="0" max={timelineProgress.max} value={timelineProgress.value} disabled={!timelineProgress.max} onChange={(event) => {
                    setIsPlaying(false);
                    setPackingProgress(timelineProgress.toCartonCount(numberValue(event.target.value)));
                  }} />
                  <div className="timeline-step-controls" aria-label={palletPlayback.isPalletMode ? tr("逐托装柜控制", "Pallet-by-pallet controls") : tr("逐箱码垛控制")}>
                    <button onClick={() => movePackingProgress(-1)} disabled={packingProgress <= 0} aria-label={tr("上一步")}><ChevronLeft size={14} /></button>
                    <select aria-label={tr("播放速度")} value={playbackSpeed} onChange={(event) => setPlaybackSpeed(numberValue(event.target.value))}>
                      <option value={1}>1×</option>
                      <option value={2}>2×</option>
                      <option value={4}>4×</option>
                    </select>
                    <button onClick={() => movePackingProgress(1)} disabled={packingProgress >= result.placements.length} aria-label={tr("下一步")}><ChevronRight size={14} /></button>
                  </div>
                  <button className="timeline-all" onClick={() => { setIsPlaying(false); setPackingProgress(result.placements.length); }}>{tr("显示全部")}</button>
                </div>
                <div className="timeline-current" aria-live="polite">
                  {palletPlayback.isPalletMode && currentPalletStep
                    ? currentPalletStep.kind === "pallet"
                      ? <><span>{wrapOrderedNumerals(tt`当前第 ${formatNumber(currentPalletStep.palletNumber ?? 1)} / ${formatNumber(palletPlayback.totalPallets)} 托`)}</span><strong>{catalogName(result?.pallets?.find(p=>p.id===currentPalletStep.palletId)??{name:currentPalletStep.palletName??"",presetId:""})} · {tt`本托 ${formatNumber(currentPalletStep.cartonCount)} 箱`}</strong><b>{wrapOrderedNumerals(tt`托盘坐标 ${showLength(currentPalletStep.x)} / ${showLength(currentPalletStep.y)} / ${showLength(currentPalletStep.z)} ${lengthUnit} · 累计 ${formatNumber(currentPalletStep.visibleCount)} 箱`)}</b></>
                      : <><span>{tt`散箱补装 · 第 ${formatNumber(currentPalletStep.visibleCount)} 箱`}</span><strong>{currentPalletStep.sku ?? ""}</strong><b>{wrapOrderedNumerals(tt`坐标 ${showLength(currentPalletStep.x)} / ${showLength(currentPalletStep.y)} / ${showLength(currentPalletStep.z)} ${lengthUnit}`)}</b></>
                    : progressSummary?.currentPlacement
                    ? <><span>{progressSummary.isSetMode && progressSummary.currentSetNumber
                      ? wrapOrderedNumerals(tt`已完成 ${formatNumber(progressSummary.completedSets)}/${formatNumber(progressSummary.totalSets)} 套 · 当前箱归属套号 ${formatNumber(progressSummary.currentSetNumber)} · 套内 ${formatNumber(progressSummary.currentSetItemNumber ?? 1)}/${formatNumber(progressSummary.currentSetCartons ?? 1)} 箱`)
                      : tt`当前第 ${formatNumber(progressSummary.visibleCartons)} 箱`}</span><strong>{progressSummary.currentPlacement.sku}{progressSummary.currentPlacement.setCode ? ` · ${progressSummary.currentPlacement.setCode}` : ""}</strong><b>{wrapOrderedNumerals(tt`坐标 ${showLength(progressSummary.currentPlacement.x)} / ${showLength(progressSummary.currentPlacement.y)} / ${showLength(progressSummary.currentPlacement.z)} ${lengthUnit} · 第 ${progressSummary.currentPlacement.layer} 层`)}</b></>
                    : <><span>{result.metrics.loadedCount === 0 ? tr("装载为空", "Empty load") : tr("准备开始")}</span><strong>{palletPlayback.isPalletMode ? tr("尚未装入托盘", "No pallets loaded yet") : tr("尚未装入箱体")}</strong><b>{result.metrics.loadedCount === 0 ? tr("请查看上方零装载原因。", "Review the zero-load diagnosis above.") : palletPlayback.isPalletMode ? tr("点击播放或下一步逐托查看装柜顺序", "Press play or step forward to load pallet by pallet") : tr("点击播放或下一步查看装柜顺序")}</b></>}
                </div>

              </>
            ) : null}
            {result ? (
              <>
                <div className="legend-row">
                  {result.summaries.map((item) => (
                    <button key={item.productId} className={visibleProducts.has(item.productId) ? "" : "muted"} aria-pressed={visibleProducts.has(item.productId)} onClick={() => toggleProductVisibility(item.productId)}>
                      <i style={{ background: item.color }} />
                      <span>{item.sku}</span>
                      <b>{formatNumber(item.loaded)} {quantityUnit(item.loaded,"carton",language)}</b>
                    </button>
                  ))}
                </div>
                <RemainingCapacity result={result} fullPlan pending={hasPendingDimensionChanges} />
                <details className="stage-options solver-comparison"><summary>{tr("两种算法对比","Compare solver results")}</summary>
                <section className="viewer-decision-grid" aria-label={tr("现场与极限方案统一对比")}>
                  <article className="current"><span>{tr("当前可视方案")}</span><strong>{formatNumber(resultLoadedDisplay)} {resultDisplayUnit === "set" ? tr("套") : tr("箱")}</strong><small>{formatNumber(result.metrics.loadedCount)}{tr(" 箱 · 体积 ")}{formatPercent(result.metrics.volumeUtilization)}</small></article>
                  <article><span>{manifestLabels.practical}</span><strong>{practicalPredictionDisplay === null ? "—" : `${formatNumber(practicalPredictionDisplay)} ${reversePlan.displayUnit === "set" ? tr("套") : tr("箱")}`}</strong><small>{tr("经验率 ")}{practicalTargetPercent.toFixed(1)}{tr("% · 完整承托")}</small></article>
                  <article className="maximum"><span>{tr("高密度参考")}</span><strong>{maximumPredictionDisplay === null ? "—" : `${formatNumber(maximumPredictionDisplay)} ${reversePlan.displayUnit === "set" ? tr("套") : tr("箱")}`}</strong><small>{usesPracticalLowerBound ? tr("采用已复核的现场候选 · 非全局最优证明", "Reviewed practical candidate · no global optimum proof") : tr("启发式候选 · 非全局最优证明", "Heuristic candidate · no global optimum proof")}</small></article>
                  <article className="delta"><span>{tr("搜索增量")}</span><strong>{theoreticalGainDisplay === null ? "—" : `${theoreticalGainDisplay >= 0 ? "+" : ""}${formatNumber(theoreticalGainDisplay)} ${reversePlan.displayUnit === "set" ? tr("套") : tr("箱")}`}</strong><small>{theoreticalGainDisplay === null ? tr("等待另一算法完成", "Waiting for the other solver") : theoreticalGainDisplay < 0 ? tr("货物组合不同，请逐 SKU 复核", "Different cargo mixes; review each SKU") : theoreticalGainDisplay > 0 ? tr("用于反向优化现场分区") : usesPracticalLowerBound ? tr("采用已复核的现场候选", "Reviewed practical candidate adopted") : tr("当前两套算法数量一致，继续比较复杂度")}</small></article>
                </section></details>
              </>
            ) : null}
            {capacityTrial&&<button type="button" className="button diagnosis-link" onClick={()=>scrollTo("loading-diagnosis",true)}>{tr("装载诊断与补货试算", "Loading diagnosis and replenishment trials")}</button>}
            <details className="viewer-input-details">
              <summary>{tr("输入快照", "Input snapshot")} · {activeProducts.length} SKU · {inputVolume.toFixed(2)} m³ · {showWeight(inputWeight)} {weightUnit}</summary>
              <section className="viewer-input-strip" aria-label={tr("当前统一输入快照")}>
                <article><span>{isSingleProductSet ? tr("包装箱型") : tr("SKU 数量")}</span><strong>{activeProducts.length}</strong><small>{mode === "single" ? tr("单品完整套装") : tr("按订单比例拼柜")}</small></article>
                <article><span>{mode === "single" ? isSingleProductSet ? tr("每套 CBM") : tr("单件 CBM") : tr("需求 CBM")}</span><strong>{inputVolume.toFixed(2)}</strong><small>{tr("由外箱尺寸自动计算")}</small></article>
                <article><span>{mode === "single" ? isSingleProductSet ? tr("每套毛重") : tr("单件毛重") : tr("需求毛重")}</span><strong>{showWeight(inputWeight)} {weightUnit}</strong><small>{tr("柜型上限 ")}{showWeight(result?.container.maxWeight ?? container.maxWeight)} {weightUnit}</small></article>
                <article><span>{tr("当前约束")}</span><strong>{showLength(clearance)} {lengthUnit}</strong><small>{tr("安全间隙 · 目标 ")}<bdi dir="ltr">{targetVolumePercent}% / {targetWeightPercent}%</bdi></small></article>
              </section>
            </details>
          </section>

          {result&&<div className="result-side-overview">
          {resultPane==="view"&&<ResultOverview plan={result} searching={status==="working"} review={planReview} pending={hasPendingDimensionChanges} auditError={!!resultAudit?.hasErrors} onReview={()=>scrollTo("plan-review",true)} onSummary={()=>scrollTo("load-summary",true)}/>}
          {status!=="working"&&!hasPendingDimensionChanges&&!resultAudit?.hasErrors&&<LoadingShortfall plan={result} products={activeProducts} onDetails={openLoadDiagnosis} onGuide={setGuide}/>}
          {result && <TransportGapReview auditError={!!resultAudit?.hasErrors} plan={result} report={gapReport} bridges={bridges} disabled={markerDisabled}
            trial={!markerDisabled&&gapReport?.complete&&supportsRowTrial(result)&&!resultAudit?.hasErrors?
              <>
              {!hasAutoQuantities&&gapReport&&<ContinuousRefill key={"refill"+JSON.stringify([currentPlanFingerprint,result.id])}
                backup={workspaceBackup} plan={result} products={activeProducts} gaps={gapReport.examples}
                download={data=>downloadFile(downloadName(draftStampLabel("DRAFT_UNVERIFIED",language)+" - "+tr("补单试算","Gap-fill"),"json"),data,"application/json")}/>}
              <TopTrialPanel key={"top"+JSON.stringify([currentPlanFingerprint,result.id])} backup={workspaceBackup}
                download={(n,data,joint,endComparison)=>downloadFile(downloadName(draftStampLabel("DRAFT_UNVERIFIED",language)+" - "+tr("试算顶层换位","Compare top moves"),"json",n+(endComparison?" - "+tr("柜端对照 · 2 箱","End comparison · 2 cartons"):joint?" - 2×":"" )),data,"application/json")}/>
              <RowTrial key={JSON.stringify([currentPlanFingerprint,result.id])} backup={workspaceBackup}
                download={data=>downloadFile(downloadName(tr("试算整排调位","Compare row shifts"),"json"),data,"application/json")}/></>:null}
            onRatings={result.deliveryIdentity?undefined:()=>{
              setToolGroup("loading");setToolsOpen(true);setToolsVisited(true);setMobileMenuOpen(false);
              scrollTo("rating-entry",true);
            }}
            selected={reviewFocus?.ids[reviewFocus.index]} onSelect={locateReview}/>}
          </div>}

          </div>
        {result ? (
          <section className="result-section">
            <div className="workbench-pane result-review-pane" hidden={resultPane!=="review"}>
              {resultPane === "review" && <section className="result-review-tools" data-testid="result-task-extensions" aria-label={tr("复核工具","Review tools")}>
                <h3>{tr("复核工具","Review tools")}</h3>
                <WorkbenchTabs label={tr("复核任务","Review tasks")} value={resultDrawer??"summary"} onChange={value=>setResultDrawer(value==="summary"?null:value)} items={[
                  ["summary",tr("复核总览","Review summary")],["ai",tr("装载诊断","Loading diagnosis")],
                  ["calibration",tr("实装校准","Field calibration")],
                ]}/>
                <div className="feature-action-bar" role="group" aria-label={tr("估算快捷入口","Planning estimate shortcuts")}>
                  <button type="button" className="button small" data-testid="review-dunnage-shortcut" onClick={()=>{setTradeEntryTab("compliance");scrollTo("trade-dunnage-estimate",true);}}>{tr("耗材估算","Dunnage estimate")}</button>
                  <button type="button" className="button small" data-testid="review-oog-shortcut" onClick={()=>{setTradeEntryTab("compliance");scrollTo("trade-special-container-screen",true);}}>{tr("特种柜尺寸筛查","Special container size screen")}</button>
                  <button type="button" className="button small" data-testid="review-freight-shortcut" onClick={()=>{setTradeEntryTab("freight");scrollTo("trade-freight-split",true);}}>{tr("运费分摊","Freight split")}</button>
                </div>
                {resultDrawer && <EngineeringAnalyticsPanel review={activeReview} disabled={!canExport} onOpenTrial={openTrial} key={resultDrawer} viewMode={resultDrawer}
                  controlledRole={rolePreset}
                  onRoleChange={setRolePreset}
                  plan={result} products={activeProducts} onAdoptPlan={adoptManualPlan}/>}
              </section>}
            <div className="result-title"><div><h2>{tr("方案结果")}</h2></div><span className="run-meta">{resultPlanLimitDisplay !== null
              ? <>{formatNumber(resultLoadedDisplay)} / {formatNumber(resultPlanLimitDisplay)} {resultDisplayUnit === "set" ? tr("套") : tr("箱")}</>
              : result.strategy === "practical" ? <>{manifestLabels.practical} · {(result.practicalTargetUtilization * 100).toFixed(1)}%</> : tr("高密度启发式结果 · 非最优性证明")}{tr(" · 算法 ")}{result.engineVersion}{result.metrics.solveTimeMs>0&&<> · {formatNumber(result.metrics.solveTimeMs, 1)} ms</>}</span></div>
            <details className="result-method-details">
              <summary>{tr("算法对比与测算依据","Solver comparison and estimate details")}</summary>
            {result.mode === "single" && !dirty ? (
              <section className="planning-comparison" aria-label={tr("稳健计划量与当前装柜方案对比")}>
                <div className="planning-comparison-head">
                  <div><span className="section-kicker">{tr("计划目标与容量","PLAN TARGET × CAPACITY")}</span><strong>{tr("稳健计划量与装载上限分开核算")}</strong><small>{tr("计划量遵守 ")}{targetVolumePercent}{tr("% 体积 / ")}{targetWeightPercent}{tr("% 载重目标；装载上限只受空间、门洞、方向与最大载重约束。")}</small></div>
                  <b className={resultPlanningDelta === 0 ? "matched" : resultPlanningDelta > 0 ? "over" : "under"}>{resultPlanningDelta === 0
                    ? tr("与计划一致")
                    : `${resultPlanningDelta > 0 ? tr("超过计划") : tr("低于计划")} ${formatNumber(Math.abs(resultPlanningDelta))} ${resultDisplayUnit === "set" ? tr("套") : tr("箱")}`}</b>
                </div>
                <div className="planning-comparison-grid">
                  <article><span>{tr("统一建议量")}</span><strong>{formatNumber(selectedFeasibleRecommendation.displayQuantity)} {reversePlan.displayUnit === "set" ? tr("套") : tr("箱")}</strong><small>{selectedFeasibleRecommendation.displayQuantity < reversePlan.recommendedDisplay ? tt`倒推 ${formatNumber(reversePlan.recommendedDisplay)}，受当前算法真实坐标上限限制` : reversePlan.limitingFactor === "volume" ? tt`受 ${targetVolumePercent}% 体积目标限制` : reversePlan.limitingFactor === "weight" ? tt`受 ${targetWeightPercent}% 载重目标限制` : tr("两个目标同时限制")}</small></article>
                  <article className={resultPlanLimitDisplay === null ? "selected" : ""}><span>{tr("当前坐标方案")}</span><strong>{formatNumber(resultLoadedDisplay)} {resultDisplayUnit === "set" ? tr("套") : tr("箱")}</strong><small>{tr("实际体积 ")}{formatPercent(result.metrics.volumeUtilization)}{tr(" · 实际载重 ")}{formatPercent(result.metrics.weightUtilization)}</small></article>
                  <article className="explanation"><span>{tr("口径说明")}</span><strong>{resultPlanLimitDisplay !== null && resultLoadedDisplay < resultPlanLimitDisplay ? tr("当前搜索与规则限制", "Constrained by search and loading rules") : resultPlanLimitDisplay !== null ? tr("按计划封顶") : tr("按策略求上限")}</strong><small>{resultPlanLimitDisplay !== null && resultLoadedDisplay < resultPlanLimitDisplay ? tr("当前坐标方案未达到算术计划量；剩余空间不代表还能合法放入货物，有限搜索也不证明全局上限。", "The coordinate plan falls below the arithmetic target. Spare space does not guarantee more feasible cargo, and bounded search does not prove global capacity.") : resultPlanLimitDisplay !== null ? tr("当前方案主动保留安全余量，不代表柜内只能装这么多。") : tr("当前结果可以高于计划量，但绝不允许超过柜型最大载重。")}</small></article>
                </div>
              </section>
            ) : null}

            {result.strategyComparison && !dirty ? (
              <section className="strategy-comparison" aria-label={tr("现场与极限算法对比")}>
                <div className="strategy-comparison-head">
                  <div><span className="section-kicker">{tr("两套独立算法","TWO INDEPENDENT SOLVERS")}</span><strong>{tr("现场算法 × 高密度参考算法")}</strong><small>{usesPracticalLowerBound ? tr("同源输入分别搜索；高密度方案已采用通过校验且逐订单行数量不减少的现场候选。", "Both searches use the same inputs. The high-density plan adopted a validated practical candidate without reducing any order row.") : tr("同一份输入分别计算；高密度结果只把安全子集反向下放到现场方案。")}</small></div>
                  <b className={result.strategyComparison.sameQuantity ? "matched" : "gain"}>{result.strategyComparison.sameQuantity
                    ? tr("当前数量一致")
                    : comparisonNeedsSkuReview ? tr("货物组合不同，需复核", "Different cargo mixes; review required") : tt`理论多 ${formatNumber(result.strategyComparison.gainQuantity)} ${result.strategyComparison.displayUnit === "set" ? tr("套") : tr("箱")}`}</b>
                </div>
                <div className="strategy-comparison-grid">
                  <article className={result.strategy === "practical" ? "selected" : ""}>
                    <span><ShieldCheck size={15} />{manifestLabels.practical}</span>
                    <strong>{formatNumber(result.strategyComparison.practical.displayQuantity)} {result.strategyComparison.displayUnit === "set" ? tr("套") : tr("箱")}</strong>
                    <small>{tr("体积 ")}{formatPercent(result.strategyComparison.practical.volumeUtilization)}{tr(" · 最多 ")}{result.strategyComparison.practical.executionComplexity.maxOrientationsPerSku}{tr(" 种水平朝向 · 侧翻 0 · ")}{formatNumber(result.strategyComparison.practical.solveTimeMs, 0)} ms</small>
                  </article>
                  <article className={result.strategy === "maximum" ? "selected maximum" : "maximum"}>
                    <span><Gauge size={15} />{tr("高密度参考算法")}</span>
                    <strong>{formatNumber(result.strategyComparison.maximum.displayQuantity)} {result.strategyComparison.displayUnit === "set" ? tr("套") : tr("箱")}</strong>
                    <small>{tr("体积 ")}{formatPercent(result.strategyComparison.maximum.volumeUtilization)}{tr(" · 最多 ")}{result.strategyComparison.maximum.executionComplexity.maxOrientationsPerSku}{tr(" 种方向 · 侧翻 ")}{formatNumber(result.strategyComparison.maximum.executionComplexity.tippedCartonCount)}{tr(" 箱 · ")}{formatNumber(result.strategyComparison.maximum.solveTimeMs, 0)} ms</small>
                  </article>
                  <article className="delta">
                    <span>{tr("可研究增量")}</span>
                    <strong>{comparisonNeedsSkuReview ? tr("组合待复核", "Cargo mix needs review") : result.strategyComparison.sameQuantity ? usesPracticalLowerBound ? tr("采用合法下界", "Valid lower bound adopted") : tr("已追平") : `+${formatPercent(result.strategyComparison.gainRatio)}`}</strong>
                    <small>{comparisonNeedsSkuReview ? tr("总箱数不能替代逐 SKU 的装载要求", "Total cartons cannot replace per-SKU loading requirements") : usesPracticalLowerBound ? tr("候选复用，不代表两次搜索自然收敛", "Candidate reuse does not mean independent convergence") : result.strategyComparison.sameQuantity ? tr("复杂摆法未增加数量") : tr("先看方向、侧翻与承托来源")}</small>
                  </article>
                </div>
                <div className="strategy-guidance-list">
                  {result.strategyComparison.guidance.map((item) => <article key={`${item.level}-${trText(item.title)}`} className={`guidance-${item.level}`}><b>{trText(item.title)}</b><span>{trText(item.detail)}</span></article>)}
                </div>
              </section>
            ) : null}

            {result.quoteEstimate && !dirty ? (
              <section className={`real-benchmark ${result.quoteEstimate.physicallyPossibleByBounds ? "bounds-ok" : "bounds-impossible"}`} aria-label={tr("报价预测与三维物理方案对比")}>
                <div className="real-benchmark-copy">
                  <span className="section-kicker">{tr("双方案估算","DUAL-TRACK ESTIMATE")}</span>
                  <strong>{tr("报价经验预测 × 三维物理方案")}</strong>
                  <small>{result.quoteEstimate.source === "historical-exact"
                    ? tt`已精确命中历史包装指纹：${result.quoteEstimate.matchedModels.map(model=>tr(model)).join(" / ")}；忠实重放该条报价记录，但不绕过物理校验。`
                    : result.quoteEstimate.source === "historical-near"
                      ? tt`尺寸/重量接近历史记录：${result.quoteEstimate.matchedModels.map(model=>tr(model)).join(" / ")}；仅作相近包装参考，不作为零误差记录，也不封顶三维现场方案。`
                      : tt`按当前柜型 ${result.quoteEstimate.calibratedCargoVolumeCbm.toFixed(2)} CBM 基线预测；${result.quoteEstimate.verifiedDataPoints} 个物理可行数据点留一验证：平均 ${result.quoteEstimate.backtestMeanErrorPct.toFixed(1)}%，90% 不超过 ${result.quoteEstimate.backtestP90ErrorPct.toFixed(1)}%，最差 ${result.quoteEstimate.backtestMaxErrorPct.toFixed(1)}%。`}</small>
                </div>
                <div><span>{tr("报价经验预测")}</span><strong>{formatNumber(result.quoteEstimate.predictedSets)}{tr(" 套")}</strong><small>{result.quoteEstimate.confidence === "verified" ? tr("完全相同包装 · 重放历史记录") : tt`典型误差约 ±${result.quoteEstimate.expectedErrorPct.toFixed(1)}%`}</small></div>
                <div><span>{tr("三维可执行方案")}</span><strong>{formatNumber(result.quoteEstimate.physicalLoadedSets)}{tr(" 套")}</strong><small>{tr("无重叠坐标 · 独立校验")}</small></div>
                <div className={result.quoteEstimate.physicallyPossibleByBounds ? (result.quoteEstimate.gapSets === 0 ? "matched" : "different") : "impossible"}>
                  <span>{result.quoteEstimate.physicallyPossibleByBounds ? tr("双轨差距") : tr("物理边界")}</span>
                  <strong>{result.quoteEstimate.physicallyPossibleByBounds
                    ? result.quoteEstimate.gapSets === 0
                      ? tr("完全一致")
                      : tt`${result.quoteEstimate.gapSets > 0 ? "+" : ""}${formatNumber(result.quoteEstimate.gapSets)} 套`
                    : tr("报价值不可三维实现")}</strong>
                  <small>{tr("体积边界 ")}{formatPercent(result.quoteEstimate.volumeBoundRatio)}{tr(" · 载重边界 ")}{formatPercent(result.quoteEstimate.weightBoundRatio)}</small>
                </div>
              </section>
            ) : null}

            <div className="execution-summary" aria-label={tr("现场执行复杂度")}>
              <span><b>{result.metrics.executionComplexity.maxOrientationsPerSku}</b>{tr(" 单 SKU 最大方向数")}</span>
              <span><b>{result.metrics.executionComplexity.orientationVariants}</b>{tr(" 全方案方向组合")}</span>
              <span className={result.metrics.executionComplexity.partialSupportCount ? "attention" : "safe"}><b>{result.metrics.executionComplexity.partialSupportCount}</b>{tr(" 局部支撑箱体")}</span>
              <span className={result.metrics.executionComplexity.tippedCartonCount ? "attention" : "safe"}><b>{result.metrics.executionComplexity.tippedCartonCount}</b>{tr(" 侧翻箱体")}</span>
              <small>{result.strategy === "practical" ? tr("装载顺序已按支撑依赖和柜头→柜门重排") : tr("极限模式可能增加现场操作复杂度")}</small>
            </div>
            </details>

            <div id="load-summary" className="result-grid">
              <div className="result-cargo-summary">
                <SkuResultSummary key={result.id} plan={result} printing={renderPrintViews}/>
              {result.setSummaries.length ? (
                <section className="set-summary-panel" aria-label={tr("成套装载结果")}>
                  <div className="set-summary-heading"><div><span className="section-kicker">{tr("成套装柜","SET LOADING")}</span><strong>{tr("完整套数校验")}</strong></div><small>{tr("原子批次装载 · 放不下时整套回滚")}</small></div>
                  <div className="set-summary-grid">
                    {result.setSummaries.map((setSummary) => (
                      <article key={setSummary.setCode} className={setSummary.unloadedSets ? "incomplete" : "complete"}>
                        <div className="set-summary-main"><span>{setSummary.setCode} · {setSummary.componentCount}{tr(" 种箱规 · ")}{setSummary.cartonsPerSet}{tr(" 箱/套")}</span><strong>{formatNumber(setSummary.loadedSets)} <small>/ {formatNumber(setSummary.requestedSets)}{tr(" 套")}</small></strong><b>{setSummary.unloadedSets ? tt`未装 ${formatNumber(setSummary.unloadedSets)} 套` : tt`全部成套 · 共 ${formatNumber(setSummary.loadedCartons)} 箱`}</b></div>
                        <div className="set-component-list">
                          {setSummary.items.map((item) => <span key={item.productId}><b>{item.sku}</b>{item.loadedQuantity}{tr(" 箱 · ")}{item.unitsPerSet}{tr(" 箱/套")}</span>)}
                        </div>
                      </article>
                    ))}
                  </div>
                </section>
              ) : null}

              </div>
              <article className="panel warning-panel">
                <div className="panel-head"><div><h3>{tr("校验与提示")}</h3><span>{tr("现场执行前仍需按实际箱号复核")}</span></div></div>
                <div className={`balance-box ${result.metrics.centerOfGravity.balanced ? "balanced" : "attention"}`}>
                  <div className="balance-copy">
                    <Crosshair size={17} />
                    <div><strong>{tr("重心分布")}</strong><span>{tr("长向 ")}{(result.metrics.centerOfGravity.longitudinalRatio * 100).toFixed(1)}{tr("% · 横向 ")}{(result.metrics.centerOfGravity.lateralRatio * 100).toFixed(1)}{tr("% · 高度 ")}{(result.metrics.centerOfGravity.heightRatio * 100).toFixed(1)}%</span></div>
                  </div>
                  {centerOfGravityReport&&<CenterOfGravityMap report={centerOfGravityReport}/>}
                  <b>{result.metrics.centerOfGravity.balanced ? tr("重心位于建议区间") : tr("重心偏离建议区间，请复核配重")}</b>
                </div>
                <div className={`validation-box ${result.metrics.loadedCount === 0 ? "incomplete" : result.validation.valid ? "valid" : "invalid"}`}>
                  {result.metrics.loadedCount === 0 ? <AlertTriangle size={20} /> : result.validation.valid ? <CheckCircle2 size={20} /> : <X size={20} />}
                  <div><strong>{result.metrics.loadedCount === 0 ? tr("未生成可执行装载方案", "No executable load plan was generated") : result.validation.valid ? tr("方案数据合法") : tr("方案校验未通过")}</strong><span>{result.metrics.loadedCount === 0 ? tr("空坐标通过数据检查不代表货物可以装入，请查看零装载原因。", "Valid empty coordinates do not establish loadability; review the zero-load diagnosis.") : result.validation.valid ? tr("所有箱体均在有效边界内，无重叠且未超载。") : trText(result.validation.errors[0])}</span></div>
                </div>
                <details className="result-warnings"><summary>{tr("方案提示","Plan notes")} · {result.warnings.length}</summary><ul className="warning-list">
                  {(result.warnings.length ? result.warnings : [tr("未发现门洞、载重或订单缺口告警。")]).map((warning) => <li key={trText(warning)}><CircleAlert size={15} />{trText(warning)}</li>)}
                </ul></details>
              </article>
            </div>

            <section id="plan-review" className="result-review-details" aria-label={tr("方案复核","Plan review")}>
                {planReview && <PlanReviewPanel report={planReview} plan={result} onLocate={planEditor?.enabled?undefined:id=>{
                  if(!markerDisabled&&bridges.some(b=>b.box.id===id)){locateReview({kind:"support",id});return;}
                  setReviewPick(null);
                  setIsPlaying(false);setPackingProgress(result.placements.length);
                  setVisibleProducts(new Set(result.placements.map(box=>box.productId)));
                  requestSceneLocate(id);
                  setViewRevision(v=>v+1);
                  scrollTo("result", true);
                }}/>}
                {planReview && (
                  <SecuringReviewSignoffPanel
                    key={JSON.stringify([currentPlanFingerprint,activeReviewEvidence?.securing?.verifiedAt])}
                    planFingerprint={currentPlanFingerprint}
                    report={planReview}
                    evidence={activeReviewEvidence}
                    onSave={(nextEvidence) => {
                      if (!currentPlanFingerprint) return;
                      setReviewEvidenceByFingerprint((prev) => ({ ...prev, [currentPlanFingerprint]: nextEvidence }));
                      setMessage({source:"已登记现场运输固定复核并绑定当前方案指纹。",english:"On-site securing review recorded and bound to current plan fingerprint."}, "done");
                    }}
                    onRevoke={() => {
                      if (!currentPlanFingerprint) return;
                      setReviewEvidenceByFingerprint((prev) => {
                        const copy = { ...prev };
                        delete copy[currentPlanFingerprint];
                        return copy;
                      });
                      setMessage({source:"已撤销当前方案的现场复核签核，恢复草稿状态。",english:"Site sign-off revoked; plan returned to draft status."});
                    }}
                  />
                )}
                <LongSupportPanel plan={result} products={activeProducts}/>
                {resultAudit && <ResultAuditPanel report={resultAudit}/>}
                {result.container.engineering&&<VehicleEngineeringReview plan={result}/>}
                {resultPane === "review" && (
                  <section data-testid="review-heatmap-section" style={{ marginTop: 16 }} aria-label={tr("工程热力图与安全分析", "Engineering Heatmap & Safety Analysis")}>
                    <EngineeringAnalyticsPanel
                      review={activeReview} disabled={!canExport} onOpenTrial={openTrial} viewMode="heatmap"
                      controlledRole={rolePreset}
                      onRoleChange={setRolePreset}
                      plan={result}
                      products={activeProducts}
                      onAdoptPlan={adoptManualPlan}
                      onReplaceProducts={(next, note) => {
                        replaceProductInputs(expandedOrder ? withNominalCartonSizes(next,products,cartonExpansionPercent) : next);
                        setMessage(note ?? tr("已更新货物列表，请重新计算装柜方案。", "Updated order lines; recalculate to verify in 3D."), "done");
                      }}
                      onSelectContainerPreset={(spec) => {
                        clearNumericDraftErrors();
                        setContainer({ ...spec });
                        setPracticalTargetPercent(recommendedPracticalTarget(spec) * 100);
                        markDirty();
                        setMessage(tr("已切换装载空间为「{0}」，请重新计算装柜。", "Switched load space to {0}; recalculate to verify.", [spec.name]), "done");
                      }}
                    />
                  </section>
                )}
            </section>

            </div>
            {resultPane === "exports" && (
            <div className="workbench-pane result-export-pane" data-testid="result-export-pane">
            {/* CF-160: Export Status Stratification Banner (Draft vs Executable Release) */}
            <section
              className="v7-export-gate-banner"
              data-testid="export-status-gate"
              data-release-tier={reviewPending||reviewUnavailable?"blocked":releasePolicy.tier}
              data-release-severity={releasePolicy.tier==="blocked"||releasePolicy.draftStamp==="DRAFT_REVIEW_FAILED"?"error":canFormalRelease?"success":"warning"}
            >
              <div style={{ display: "grid", gap: 3 }}>
                <strong className="export-gate-heading">
                  {reviewPending||reviewUnavailable ? tr("本方案工程复核尚未完成，暂不可导出或签发。","Engineering review incomplete. Plan exports and release are locked.") : releasePolicy.tier === "blocked"
                    ? tr("导出分层：校验未通过（导出与正式签发均已阻断）", "Export Gate: Blocked (Validation / Audit Failed)")
                    : releasePolicy.tier === "draft-only"
                      ? releasePolicy.draftStamp==="DRAFT_REVIEW_FAILED"
                      ? tr("复核未通过 · 限草稿导出","Review failed · draft exports only")
                      : tr("等待复核 · 限草稿导出","Review pending · draft exports only")
                      : releasePolicy.tier === "validated-with-remainder"
                        ? tr("导出分层：复核通过（含未装余货，建议核对后签发）", "Export Gate: Validated with Unloaded Remainder")
                        : tr("导出分层：复核通过，可执行正式导出与现场签发", "Export Gate: Passed — Ready for Formal Release")}
                </strong>
                {!(reviewPending||reviewUnavailable)&&<span style={{ fontSize: 12, opacity: 0.9 }}>
                  {docLabels.loaded} <bdi>{formatNumber(result.metrics.loadedCount)}</bdi> · {docLabels.unloaded} <bdi>{formatNumber(Math.max(0,result.metrics.requestedCount-result.metrics.loadedCount))}</bdi> · {docLabels.failed} <bdi>{formatNumber(releasePolicy.failedReviewChecks.length)}</bdi> · {docLabels.unverified} <bdi>{formatNumber(releasePolicy.unverifiedReviewChecks.length)}</bdi> · {docLabels.release}: {draftStampLabel(releasePolicy.draftStamp,language)}
                </span>}
                {!(reviewPending||reviewUnavailable)&&releasePolicy.formalBlockReasonZh && (
                  <span className="export-gate-reason">
                    {(() => {
                      const reason = tr(releasePolicy.formalBlockReasonZh, releasePolicy.formalBlockReasonEn);
                      return language!=="en"&&reason===releasePolicy.formalBlockReasonEn ? docLabels.warning : reason;
                    })()}
                  </span>
                )}
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {!canFormalRelease && (
                  <button
                    type="button"
                    className="button small"
                    data-testid="export-jump-to-review"
                    onClick={() => {
                      setResultPane("review");
                      visitTarget(() => document.getElementById("plan-review"), section => {
                        focusResultReviewFinding(section, releasePolicy.draftStamp === "DRAFT_REVIEW_FAILED");
                      });
                    }}
                  >
                    {releasePolicy.draftStamp==="DRAFT_REVIEW_FAILED"
                      ? tr("定位复核失败项", "Locate failed checks")
                      : tr("查看待核验项目","Review pending checks")}
                  </button>
                )}
                <button
                  type="button"
                  className="button small ghost"
                  data-testid="export-jump-to-heatmap"
                  onClick={()=>scrollTo("review-heatmap",true)}
                >
                  {tr("查看工程热力图", "Open Engineering Heatmap")}
                </button>
              </div>
            </section>
            <div className="feature-action-bar">{result&&<PalletOrderConsolidationButton plan={result} products={activeProducts} disabled={upgradesDisabled||dirty||!!resultAudit?.hasErrors} onAdopt={adoptManualPlan}/>}<button className="button" disabled={!canExport} onClick={()=>setShowViewer(true)}><Layers3 size={16}/>{tr("方案查看器","Plan viewer")}</button><button className="button" disabled={!canExport||exportingPdf} onClick={()=>void downloadPdf()}><Download size={16}/>{tr("下载 PDF")}</button><button className="button primary" disabled={!canExport} onClick={()=>void downloadPackingListExcel()}><FileSpreadsheet size={16}/>{tr("导出外贸装箱单 (PL)","Export Packing List")}</button>{result && <CrewShareButton plan={result} disabled={!canExport} draft={!canFormalRelease} />}</div>
            {!(reviewPending||reviewUnavailable)&&<>
            <ContainerAccessoryManifest result={result} products={activeProducts} disabled={upgradesDisabled||dirty||!!resultAudit?.hasErrors}/>
            <PalletManifest anchor="loaded-pallets" printing={renderPrintViews} layerTemplates={palletLayerTemplates} onLayerTemplatesChange={setPalletLayerTemplates} result={result} products={activeProducts} disabled={upgradesDisabled||dirty||!!resultAudit?.hasErrors} onAdopt={adoptManualPlan}/>
            <PlacementManifest result={result} printing={renderPrintViews} actions={<div className="panel-actions">
              <button className="button ghost small" onClick={printPlan} disabled={!canExport}><Printer size={15}/>{tr("打印指导书")}</button>
              <button className="button ghost small" onClick={exportJson} disabled={!canExport}><FileJson size={15}/>{tr("方案 JSON")}</button>
              <button className="button primary small" data-testid="export-readable-coordinate-csv" onClick={exportReadableCsv} disabled={!canExport}><FileSpreadsheet size={15}/>{readableCsvLabel}</button>
              <button className="button ghost small" title={fixedCsvLabel} onClick={exportCsv} disabled={!canExport}>{tr("导出坐标 CSV")} · {fixedCsvLabel}</button>
            </div>}/></>}
            </div>
            )}

            <div hidden={resultPane!=="optimize"} className="result-trial-tools">
            {capacityTrial&&<section data-flat-group="" id="loading-diagnosis" aria-labelledby="diagnosis-title" className="result-capacity-details">
              <h4 id="diagnosis-title">{tr("装载诊断与补货试算", "Loading diagnosis and replenishment trials")}{result&&<small><bdi dir="ltr">{formatNumber(result.metrics.loadedCount)} / {formatNumber(result.metrics.requestedCount)}</bdi> {tr("箱", "cartons")}</small>}</h4>
              {capacityTrial}
            </section>}
            </div>
            {resultPane === "optimize" && <section className="workbench-pane result-optimize-pane" data-testid="drawer-optimize">
                  {workflow==="palletized" && !!result.pallets?.length && !result.deliveryIdentity &&
                    !dirty && !upgradesDisabled && canExport && !resultAudit?.hasErrors && result.validation.valid &&
                    <SavedPalletTrial key={result.id} plan={result} backup={workspaceBackup}
                      download={contents=>downloadFile(downloadName(tr("试算补托","Try adding pallets"),"json"),contents,"application/json")}/>}
                  <TradeProWorkbench initialTab={tradeEntryTab} plan={result} products={activeProducts} disabled={!canExport}
                    onAdoptPlan={adoptManualPlan}
                    review={activeReview} onContinueOrder={canOpenFleet?openFleet:undefined} onOpenTrial={openTrial}
                    onApplyPayloadLimit={limitKg=>{
                      updateContainer("maxWeight",limitKg);
                      setMessage(tr("已套用公路限重 {0} kg，请重新计算装柜。", "Applied {0} kg road payload limit; recalculate to verify.", [limitKg]),"done");
                    }}
                    onTryCartonDimensions={result.deliveryIdentity||hasManualPreparation?undefined:(id,dimensions)=>{
                      applyCapacityStock(products.map(p=>p.id===id?{...p,...(canExpandCarton(p)?nominalForCartonTarget(dimensions,expansionFor(p,cartonExpansionPercent)):dimensions)}:p));
                    }}/>

            </section>}
          </section>
        ) : (
          <section className="empty-result"><PackageOpen size={30} /><div><strong>{status === "working" || (dirty && autoCalculate) ? tr("正在生成最新方案") : tr("等待计算")}</strong><span>{!autoCalculate ? tr("当前为手动计算，请完成录入后点击“计算方案”。") : tr("系统会自动生成双算法坐标并执行独立校验。")}</span></div></section>
        )}

        </section>}

        {mixOpened&&workflowStep>=7&&canMix&&result&&<Activity mode={workflowStep===8?"visible":"hidden"}>
          <LoadMix key={result.id} plan={result} request={{...fleetRequest,workflow,palletBuild:workflow==="palletized"?palletBuild:undefined,floorPallets:isPalletWorkflow?undefined:floorPallets}}
            custom={customContainers} back={()=>goToStep(7)} />
        </Activity>}
        {workflowStep===8&&!canMix&&<section className="workflow-field-status" role="status" data-testid="mix-recovery">
          <strong>{workflowStepLabel(8,workflow)} · {status==="working"?tr("正在生成最新方案"):tr("等待计算")}</strong>
          <span>{invalidNumericFields.size||hasPendingDimensionChanges
            ?tr("还有输入需要修正。","Some inputs still need correction.")
            :status==="working"?null:tr("输入已修改；完成货物与装载配置后，再统一计算方案。")}</span>
          <button type="button" className="button primary" onClick={()=>goToStep(result?7:3)}>
            <ChevronLeft size={16}/>{workflowStepLabel(result?7:3,workflow)}
          </button>
        </section>}
        {workflowStep<7&&<div className="stage-action-bar">
          {workflowStep>1&&<button type="button" className="button ghost" onClick={()=>goToStep((simpleMode&&workflowStep===3?1:workflowStep-1) as WorkflowStep)}><ChevronLeft size={17}/>{tr("上一步","Back")}</button>}
          <span className="stage-context">{workflow==="pallet-only"?tr("只打托","Palletize only"):transportSpaceName(container)}
            {workflowStep===3&&` · ${formatNumber(activeProducts.length)} ${tr("个箱型","carton types")}`}</span>
          {workflowStep===6?
            <button type="button" className="button primary" disabled={importingOrder||setupInvalid||invalidNumericFields.size>0||hasPendingDimensionChanges||palletRecipePending} onClick={startConfiguredCalculation}>
              {workflow==="pallet-only"?tr("计算打托","Calculate pallets"):tr("计算装柜","Calculate loading")}<ChevronRight size={17}/>
            </button>:
            <div className="stage-action-group">
            {!simpleMode&&workflowStep>=3&&workflowStep<=5&&<button type="button" className="button ghost" disabled={importingOrder||setupInvalid||invalidNumericFields.size>0||hasPendingDimensionChanges||palletRecipePending||status==="working"} onClick={startExpressCalculation}>
              <Play size={15} aria-hidden="true"/>{tr("快捷直算","Quick calculate")}
            </button>}
            <button type="button" className="button primary" disabled={importingOrder||(workflowStep===4&&isPalletWorkflow&&(!palletPreviewReady||palletRecipePending))||(simpleMode&&workflowStep===3&&(setupInvalid||invalidNumericFields.size>0||hasPendingDimensionChanges||status==="working"))}
              onClick={()=>{ if(simpleMode&&workflowStep===1){ goToStep(3); } else if(simpleMode&&workflowStep===3){ startExpressCalculation(); } else { goToStep((workflowStep+1) as WorkflowStep); } }}>
              {simpleMode&&workflowStep===1
                ? tr("下一步 · 录入货物","Next · Cargo")
                : simpleMode&&workflowStep===3
                  ? tr("下一步 · 计算方案","Next · Calculate")
                  : [
                      isPalletWorkflow?tr("下一步 · 选包装","Next · Packaging"):tr("下一步 · 底托选项","Next · Floor options"),
                      tr("下一步 · 录入货物","Next · Cargo"),
                      isPalletWorkflow?tr("下一步 · 布置预览","Next · Layout"):tr("下一步 · 散箱布置","Next · Loose layout"),
                      tr("下一步 · 装载规则","Next · Rules"),
                      tr("下一步 · 核对计算","Next · Review"),
                    ][workflowStep-1]}<ChevronRight size={17}/>
            </button></div>}
        </div>}
        </div>
        {toolsVisited&&<section className="workspace-toolbox" hidden={!toolsOpen}>
          {toolsOpen && workStatus}
          <div className="wizard-page-heading"><h2>{tr("项目与装柜工具","Project and loading tools")}</h2>
          <button type="button" className="button" onClick={()=>setToolsOpen(false)}><ChevronLeft size={16}/>{tr("返回装柜工作区","Back to loading workspace")}</button></div>
        <WorkflowTools active={toolGroup} onGroupChange={setToolGroup}
          projects={<>
          <ArchiveLibrary backup={workspaceBackup} disabled={upgradesDisabled} onRestore={backup=>{void restoreWorkspace(new File([backup],tr("工作区归档.json"),{type:"application/json"}));}} onProducts={next=>{setCartonExpansionPercent(0);replaceProductInputs(next);}}/>
          <QualityBenchmarks/>
          <ProductCatalog products={nominalProducts} plan={resultAudit?.hasErrors?null:result} preparedLayout={preparedPalletLayout} disabled={upgradesDisabled} onProducts={next=>{setCartonExpansionPercent(0);replaceProductInputs(next);}}/>
          </>}
          loading={<>
          {!isPalletWorkflow && <PrebuiltPalletPanel key={JSON.stringify(fleetRequest)} request={fleetRequest} disabled={upgradesDisabled} onAdopt={next=>{const build=next.palletBuild??{...DEFAULT_PALLET_BUILD,config:next.palletization!.config,mix:next.palletization!.mix};palletDraftRef.current=null;setFloorPallets(undefined);setLoadingWorkflow("palletized");setPreparedPalletLayout(undefined);setPalletBuild(build);persistDraft({workflow:"palletized",palletBuild:build,preparedPalletLayout:undefined,floorPallets:undefined,strategy:next.strategy});strategyRef.current=next.strategy;setStrategy(next.strategy);setToolsOpen(false);setResultPane("view");setWorkflowStep(7);adoptManualPlan(next);}}/>}
          <div className="v1-actions" style={{ marginBottom: 12 }}>
            <button type="button" className="button small" disabled={activeProducts.length === 0 || hasPendingDimensionChanges || invalidNumericFields.size > 0} onClick={() => { if (activeProducts[0]) setActiveCargo(activeProducts[0].id); }}>
              <Box size={15} />{tr("打开自定义建模工作台（异形 / 3D 截面）", "Open Custom Modeling Workbench (Irregular / 3D)")}
            </button>
          </div>
          <DimensionScenarios expansion={cartonExpansionPercent} key={JSON.stringify([fleetRequest,workflow,palletBuild,result?.id,cartonExpansionPercent])} request={{...fleetRequest,products:expandedOrder?withNominalCartonSizes(activeProducts,products):activeProducts,workflow,palletBuild,floorPallets:isPalletWorkflow?undefined:floorPallets,singleCartonLimit:result?.singleCartonLimit}} result={dirty?null:result} disabled={upgradesDisabled||dirty} unit={lengthUnit} onProducts={next=>{const rows=expandedOrder?withNominalCartonSizes(next,products):next;replaceProductInputs(products.map(p=>rows.find(n=>n.id===p.id)??p));}}/>
          <BearingRules key={JSON.stringify(enteredProducts.map(p=>[p.id,p.sku,p.length,p.width,p.height,p.weight,p.source,p.packaging,p.maxTopLoadKg,p.topLoadByVerticalAxis,p.allowedAboveSkus]))}
            plan={!dirty&&gapReport?.complete&&gapReport.supportReview?result??undefined:undefined}
            products={enteredProducts} disabled={upgradesDisabled||!!result?.deliveryIdentity} onChange={next=>{
              const changed=new Map((expandedOrder?withNominalCartonSizes(next,products):next).map(p=>[p.id,p]));
              replaceProductInputs(products.map(p=>changed.get(p.id)??p));
              setToolsOpen(false);setWorkflowStep(7);setResultPane("view");setManualRun(n=>n+1);
            }}/>
          {mode === "mixed" && workflow!=="pallet-only" ? <FleetPlanner demoOrder={demoOrder} key={JSON.stringify([fleetRequest,customContainers,workflow,palletBuild])} request={{...fleetRequest,workflow,palletBuild:workflow==="palletized"?palletBuild:undefined,floorPallets:isPalletWorkflow?undefined:floorPallets}} customContainers={customContainers} disabled={upgradesDisabled||setupInvalid} initialFleet={pendingFleetTail} onInitialConsumed={consumeFleetTail} canApplyTail={!result?.deliveryIdentity&&!hasManualPreparation} onApplyTail={next=>{if(upgradesDisabled||setupInvalid||result?.deliveryIdentity||hasManualPreparation||!next.request.palletBuild)return false;setPendingFleetTail(next);applyPalletBuildTrial(next.request.palletBuild);return true;}}/> : null}
            {result && !hasPendingDimensionChanges ? <>
            <CrateStackPreflight key={result.id} plan={result} disabled={upgradesDisabled||dirty||!!resultAudit?.hasErrors}/>
            <UnloadedReasons result={result} products={activeProducts} onFocus={id=>{setVisibleProducts(new Set(result.summaries.map(s=>s.productId)));setCameraView("top");setPackingProgress(result.placements.length);setMessage(tt`已在原因面板突出 ${activeProducts.find(p=>p.id===id)?.sku??tr("当前 SKU")}；三维保留其他货物，避免把隐藏箱位误认为空闲空间。`);}}/>
            {!planEditor?<EditorActionsLoader onReady={setEditorActions}/>:<ManualPlan key={result.id} editor={planEditor} result={result} products={activeProducts} disabled={upgradesDisabled||!result.validation.valid} onAdopt={adoptSceneEdit}/>}
            </> : <p className="tool-empty">{tr("计算方案后，可诊断余货并手动调整箱位。")}</p>}
          </>}
          delivery={result && !hasPendingDimensionChanges ? <>
            {!canFormalRelease && (
              <div data-testid="delivery-formal-gate-banner" role="alert" style={{ padding: "10px 14px", borderRadius: 8, marginBottom: 12, border: "1px solid var(--status-fail-fg)", background: "var(--status-fail-bg)", color: "var(--status-fail-fg)", fontSize: 13 }}>
                <strong>{docLabels.release}: {draftStampLabel(releasePolicy.draftStamp,language)}</strong>
                <div style={{ marginTop: 4 }}>{tr(releasePolicy.formalBlockReasonZh ?? "请先完成全部工程复核项核验，再登记正式交付版本与签发。", releasePolicy.formalBlockReasonEn ?? "Complete all engineering review checks before issuing a formal delivery version.")}</div>
              </div>
            )}
            <DeliveryVersionPanel plan={result} disabled={!canFormalRelease} onIssue={adoptDeliveryVersion} backup={workspaceBackup}/>
            <WeighingPanel plan={result} disabled={!canFormalRelease} getRecords={getWeighingRecords} onRecords={receiveWeighingRecords}/>
            <EngineeringChecks plan={result} products={activeProducts}
              disabled={upgradesDisabled||dirty||!!resultAudit?.hasErrors||hasPendingDimensionChanges||!!invalidNumericFields.size}
              getDocument={getEngineeringDocument} onDocument={receiveEngineeringDocument} sourceReady={canFormalRelease}
              onAdopt={next=>{
                // The original revision and the measured layout must pass independently.
                if(!canIssueMeasuredRepack(next,activeProducts)||!canFormalRelease)return false;
                adoptDeliveryVersion(issueDeliveryIdentity(next));
              }}
              onDraft={(next,open)=>{
                const draft=measuredRepackDraft(parseWorkspaceBackup(workspaceBackup),ENGINE_VERSION,next,localizedDownloadReplacer(language,true));
                if(open){openMeasuredReview(draft);return;}
                const label=draftStampLabel("DRAFT_UNVERIFIED",language)+" - "+tr("预览实测整托重排","Preview measured-unit repacking");
                downloadFile(downloadName(label,"json"),draft,"application/json");
              }}/>
            <OperationsPanel plan={result} disabled={!canFormalRelease} getRecords={getOperationRecords} onRecords={receiveOperationRecords}/>
            <FieldJournalPanel plan={result} disabled={!canFormalRelease} onRecords={receiveFieldRecords} onLockLoaded={adoptLoadedLocks} getRecords={getKnownFieldRecords}/>
            {canFormalRelease ? <FieldGuide key={`field-${result.id}`} result={result} products={activeProducts}/> : null}
            <CustomerReportPanel plan={result} products={activeProducts} disabled={!canFormalRelease}/>
          </> : <p className="tool-empty">{tr("先完成一次装柜计算，再生成客户报告和现场指导书。")}</p>}
        />

        </section>}
        <footer className="app-footer"><span className="workspace-version">CargoFit · v{ENGINE_VERSION} · {BUILD_METADATA.gitCommitRef==="unstamped"?tr("未标记","unstamped"):BUILD_METADATA.gitCommitRef} · {BUILD_METADATA.buildTimestamp.slice(0, 10)}</span><span>{tr("尺寸与柜型预设仅供测算，正式出货请复核实际数据")}</span></footer>
      </div>
    </main>
    </WizardGpuSurfaces>
    </WorkbenchUnits.Provider>
  );
}
