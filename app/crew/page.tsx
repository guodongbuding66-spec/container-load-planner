"use client";
import Link from "next/link";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { crewDraftKey, decodeCrewHash, isCrewPayload, type CrewSlicePayload } from "../../lib/packing/crew-payload";
import { crewPageLabel, type CrewPageLabel } from "../../lib/packing/crew-page-locales";
import { crewReportLabels } from "../../lib/packing/crew-report-locales";
import { CONTAINER_PRESETS } from "../../lib/packing/presets";
import { CartonCodes } from "../../lib/carton-studio";
import { isCrewShareId } from "../../lib/packing/crew-share-contract";
import { buildZipArchive, dataUrlToBytes } from "../../lib/packing/mini-zip";
import {
  aggregatePlannedSkus,
  applyCrewScan,
  buildCrewAuditCsv,
  estimatedCrewDispatch,
  DISCREPANCY_LABELS,
  type CrewDiscrepancy,
  type DiscrepancyKind,
} from "../../lib/packing/crew-scanner";
import { setAppLanguage, SUPPORTED_LANGUAGES, tr, useLanguage, type UiLanguage } from "../../components/language";

const PHOTO_NODES = [
  { id: "01_empty", zh: "① 空柜检查（含柜号）", en: "1. Empty Container (with Container No.)" },
  { id: "02_quarter", zh: "② 装至 1/4 进度", en: "2. Quarter Loaded (25%)" },
  { id: "03_half", zh: "③ 装至 1/2 进度", en: "3. Half Loaded (50%)" },
  { id: "04_three_quarter", zh: "④ 装至 3/4 进度", en: "4. 3/4 Loaded (75%)" },
  { id: "05_full", zh: "⑤ 装满全貌", en: "5. Fully Loaded (100%)" },
  { id: "06_left_door", zh: "⑥ 关左门（含柜号）", en: "6. Left Door Closed (with Container No.)" },
  { id: "07_right_door", zh: "⑦ 关右门", en: "7. Right Door Closed" },
  { id: "08_seal", zh: "⑧ 全关门 + 铅封特写", en: "8. Doors Closed & Seal Close-up" },
] as const;

interface CrewDraftState {
  checkedSlices: Record<number, boolean>;
  containerNo: string;
  sealNo: string;
  photos: Record<string, string>;
  scanCounts: Record<string, number>;
  scanHistory: string[];
  discrepancies: CrewDiscrepancy[];
}

const EMPTY_DRAFT: CrewDraftState = {
  checkedSlices: {},
  containerNo: "",
  sealNo: "",
  photos: {},
  scanCounts: {},
  scanHistory: [],
  discrepancies: [],
};

function readDraft(storageKey: string): CrewDraftState {
  if (typeof window === "undefined") return EMPTY_DRAFT;
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return EMPTY_DRAFT;
    const saved = JSON.parse(raw) as Partial<CrewDraftState>;
    return {
      checkedSlices: saved.checkedSlices && typeof saved.checkedSlices === "object" ? saved.checkedSlices : {},
      containerNo: typeof saved.containerNo === "string" ? saved.containerNo : "",
      sealNo: typeof saved.sealNo === "string" ? saved.sealNo : "",
      photos: saved.photos && typeof saved.photos === "object" ? saved.photos : {},
      scanCounts: saved.scanCounts && typeof saved.scanCounts === "object" ? saved.scanCounts : {},
      scanHistory: Array.isArray(saved.scanHistory) ? saved.scanHistory.filter((x): x is string => typeof x === "string") : [],
      discrepancies: Array.isArray(saved.discrepancies) ? saved.discrepancies : [],
    };
  } catch {
    return EMPTY_DRAFT;
  }
}

function writeDraft(storageKey: string, draft: CrewDraftState): boolean {
  if (typeof window === "undefined") return true;
  try {
    localStorage.setItem(storageKey, JSON.stringify(draft));
    return true;
  } catch {
    try {
      localStorage.setItem(storageKey, JSON.stringify({ ...draft, photos: {} }));
    } catch {}
    return false;
  }
}

async function stampWatermark(file: File, watermarkText: string): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = reject;
    el.src = dataUrl;
  });
  const canvas = document.createElement("canvas");
  const maxW = 1280;
  const scale = img.width > maxW ? maxW / img.width : 1;
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) return dataUrl;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const barH = 38;
  ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
  ctx.fillRect(0, canvas.height - barH, canvas.width, barH);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "600 15px sans-serif";
  ctx.fillText(watermarkText, 14, canvas.height - 13, Math.max(1, canvas.width - 28));
  return canvas.toDataURL("image/jpeg", 0.82);
}

export default function CrewViewPage() {
  const language = useLanguage();
  const labels = crewReportLabels(language);
  const crewLabel = (key: CrewPageLabel) => crewPageLabel(language, key);
  useEffect(() => {
    if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { scope: "/crew" }).catch(() => {});
    }
  }, []);

  const locationKey = useSyncExternalStore(
    (onStoreChange) => {
      window.addEventListener("hashchange", onStoreChange);
      window.addEventListener("popstate", onStoreChange);
      return () => {
        window.removeEventListener("hashchange", onStoreChange);
        window.removeEventListener("popstate", onStoreChange);
      };
    },
    () => `${window.location.search}|${window.location.hash}`,
    () => "|",
  );

  const { hash, shortId } = useMemo(() => {
    const [searchPart, hashPart] = locationKey.split("|");
    const rawId = new URLSearchParams((hashPart || "").replace(/^#/, "")).get("crew") || new URLSearchParams(searchPart || "").get("id") || "";
    return {
      hash: hashPart || "",
      shortId: isCrewShareId(rawId) ? rawId : "",
    };
  }, [locationKey]);

  const hashPayload = useMemo(() => decodeCrewHash(hash), [hash]);
  const [remoteResult, setRemoteResult] = useState<{ id: string; payload: CrewSlicePayload | null; error: boolean } | null>(null);

  useEffect(() => {
    if (hashPayload || !shortId) return;
    let active = true;
    const controller = new AbortController();
    fetch(`/api/crew-share?id=${encodeURIComponent(shortId)}`, {cache:"no-store",signal:controller.signal,referrerPolicy:"no-referrer"})
      .then((res) => (res.ok ? (res.json() as Promise<CrewSlicePayload>) : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((data) => {
        if (!active) return;
        if (isCrewPayload(data)) {
          setRemoteResult({ id: shortId, payload: data, error: false });
        } else {
          setRemoteResult({ id: shortId, payload: null, error: true });
        }
      })
      .catch(() => {
        if (active) setRemoteResult({ id: shortId, payload: null, error: true });
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [hashPayload, shortId]);

  const payload = hashPayload ?? (remoteResult?.id === shortId ? remoteResult.payload : null);
  const remoteLoading = !hashPayload && Boolean(shortId) && remoteResult?.id !== shortId;
  const remoteError = !hashPayload && Boolean(shortId) && remoteResult?.id === shortId && remoteResult.error;

  const storageKey = useMemo(() => {
    return crewDraftKey(hashPayload ? hash : "", shortId);
  }, [hashPayload, hash, shortId]);

  const [draftOverrides, setDraftOverrides] = useState<Record<string, CrewDraftState>>({});
  const [quotaWarn, setQuotaWarn] = useState(false);
  const [scanInput, setScanInput] = useState("");
  const [scanFeedback, setScanFeedback] = useState<{ tone: "ok" | "warn" | "err"; text: () => string } | null>(null);
  const [discSku, setDiscSku] = useState("");
  const [discKind, setDiscKind] = useState<DiscrepancyKind>("damaged");
  const [discDelta, setDiscDelta] = useState("-1");
  const [discNote, setDiscNote] = useState("");
  const [receiptCopied, setReceiptCopied] = useState(false);
  const [photoError, setPhotoError] = useState("");

  const draft = useMemo(
    () => draftOverrides[storageKey] ?? readDraft(storageKey),
    [draftOverrides, storageKey],
  );

  const updateDraft = (updater: (prev: CrewDraftState) => CrewDraftState) => {
    setDraftOverrides((prevMap) => {
      const current = prevMap[storageKey] ?? readDraft(storageKey);
      const next = updater(current);
      const savedFull = writeDraft(storageKey, next);
      setQuotaWarn(!savedFull);
      return { ...prevMap, [storageKey]: next };
    });
  };

  const handlePhoto = async (nodeId: string, file?: File) => {
    if (!file) return;
    const stamp = `CargoFit | ${labels.container}: ${draft.containerNo || labels.pending} | ${labels.seal}: ${draft.sealNo || labels.pending} | ${new Date().toLocaleString(language)}`;
    setPhotoError("");
    try {
      const stamped = await stampWatermark(file, stamp);
      updateDraft((prev) => ({ ...prev, photos: { ...prev.photos, [nodeId]: stamped } }));
    } catch {
      setPhotoError(nodeId);
    }
  };

  const clearLocalDraft = () => {
    setQuotaWarn(false);
    setScanFeedback(null);
    setScanInput("");
    setDraftOverrides((prevMap) => ({ ...prevMap, [storageKey]: EMPTY_DRAFT }));
    try {
      localStorage.removeItem(storageKey);
    } catch {}
  };

  const langPicker = (
    <select
      aria-label={crewLabel("language")}
      value={language}
      onChange={(e) => setAppLanguage(e.target.value as UiLanguage)}
      style={{ padding: "6px 10px", border: "1px solid #CBD5E1", borderRadius: 6, background: "#F8FAFC", color: "#0F172A", cursor: "pointer", fontSize: 13 }}
    >
      {SUPPORTED_LANGUAGES.map((opt) => (
        <option key={opt.code} value={opt.code}>{opt.label}</option>
      ))}
    </select>
  );

  if (remoteLoading) {
    return (
      <main style={{ maxWidth: 680, width: "100%", boxSizing: "border-box", overflowX: "clip", margin: "24px auto", padding: "16px 12px", fontFamily: "sans-serif", overflowWrap: "anywhere" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <h1>{crewLabel("title")}</h1>
          {langPicker}
        </div>
        <p>{crewLabel("loading")}</p>
      </main>
    );
  }

  if (!payload) {
    return (
      <main style={{ maxWidth: 680, width: "100%", boxSizing: "border-box", overflowX: "clip", margin: "24px auto", padding: "16px 12px", fontFamily: "sans-serif", overflowWrap: "anywhere" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <h1>{crewLabel("title")}</h1>
          {langPicker}
        </div>
        <p>
          {remoteError
            ? crewLabel("expired")
            : crewLabel("empty")}
        </p>
        <Link href="/app" style={{ color: "#0F766E", fontWeight: 600 }}>
          {crewLabel("return")} →
        </Link>
      </main>
    );
  }

  const { checkedSlices, containerNo, sealNo, photos, scanCounts, scanHistory, discrepancies } = draft;
  const equipment = CONTAINER_PRESETS.some(p => p.name === payload.c) ? tr(payload.c) : payload.c;
  const fileId = containerNo.replace(/[^A-Za-z0-9_-]/g, "");
  const filename = (title: string, ext: string) =>
    [payload.draft ? labels.draft : "", "CargoFit", title, fileId].filter(Boolean).join("_").replace(/[<>:"/\\|?*]/g, "_") + "." + ext;
  const barcode = /^[\x20-\x7e]{1,64}$/.test(containerNo.trim())
    ? CartonCodes.code128Bars(containerNo.trim(), { moduleMm: 0.33, heightMm: 15 }) : null;
  const plannedSkuMap = aggregatePlannedSkus(payload);
  const plannedSkuList = Object.keys(plannedSkuMap);
  const totalScanned = Object.values(scanCounts).reduce((s, n) => s + n, 0);
  const effectiveDiscSku = discSku && plannedSkuMap[discSku] !== undefined ? discSku : (plannedSkuList[0] ?? "");

  const submitScan = (rawValue: string) => {
    const res = applyCrewScan(scanCounts, plannedSkuMap, rawValue);
    if (res.ok && res.matchedSku) {
      updateDraft((prev) => ({
        ...prev,
        scanCounts: res.nextCounts,
        scanHistory: [...prev.scanHistory, res.matchedSku!],
      }));
      setScanFeedback({
        tone: "ok",
        text: () => `✓ ${tr("已扫码核销", "Scanned")} ${res.matchedSku} (${res.scannedCount} / ${res.plannedCount})`,
      });
      setScanInput("");
    } else if (res.status === "over-scan" && res.matchedSku) {
      setScanFeedback({
        tone: "err",
        text: () => tr("⚠ 超扫拦截：{0} 已达计划数 {1} 箱，请核对是否重复扫码。", "⚠ Over-scan blocked: {0} already reached planned qty ({1}).", [res.matchedSku, res.plannedCount]),
      });
      setScanInput("");
    } else {
      setScanFeedback({
        tone: "warn",
        text: () => tr("未在当前装柜清单中找到 SKU「{0}」。", "SKU \"{0}\" not found in this loading plan.", [rawValue.trim()]),
      });
    }
  };

  const undoLastScan = () => {
    if (!scanHistory.length) return;
    const lastSku = scanHistory[scanHistory.length - 1];
    updateDraft((prev) => {
      const nextCount = Math.max(0, (prev.scanCounts[lastSku] ?? 0) - 1);
      return {
        ...prev,
        scanCounts: { ...prev.scanCounts, [lastSku]: nextCount },
        scanHistory: prev.scanHistory.slice(0, -1),
      };
    });
    setScanFeedback({
      tone: "warn",
      text: () => tr("已撤销最近一次扫码：{0}", "Undid last scan: {0}", [lastSku]),
    });
  };

  const addDiscrepancy = () => {
    if (!effectiveDiscSku) return;
    const delta = Number.parseInt(discDelta, 10);
    const entry: CrewDiscrepancy = {
      id: `disc-${Date.now()}`,
      timestamp: new Date().toISOString(),
      sku: effectiveDiscSku,
      kind: discKind,
      qtyDelta: Number.isFinite(delta) ? delta : 0,
      note: discNote.trim(),
    };
    updateDraft((prev) => ({ ...prev, discrepancies: [entry, ...prev.discrepancies] }));
    setDiscNote("");
  };
  const doneCount = payload.slices.filter((s) => checkedSlices[s.idx]).length;
  const draftStamp = payload.draft ? crewLabel("draft") : "";
  const receiptText = (title: string) => [
    ...(draftStamp ? [draftStamp] : []),
    `[CargoFit ${title}] ${equipment}`,
    `${labels.container}: ${containerNo || labels.pending} | ${labels.seal}: ${sealNo || labels.pending}`,
    `${labels.completed}: ${doneCount} / ${payload.slices.length}`,
    `${labels.planned}: ${payload.tot} / ${payload.wt} kg / ${payload.vol} m³`,
    `${labels.scanned}: ${totalScanned} | ${labels.exception}: ${discrepancies.length}`,
    `${labels.photos}: ${Object.keys(photos).length} / 8`,
    `${labels.time}: ${new Date().toISOString()}`,
  ].join("\n");

  return (
    <main className="crew-sheet" style={{ maxWidth: 760, width: "100%", boxSizing: "border-box", overflowX: "clip", margin: "0 auto", padding: "16px 12px 64px", fontFamily: "sans-serif", color: "#0F172A", overflowWrap: "anywhere" }}>
      <style>{`
        .crew-photo-picker:focus-within { outline: 2px solid #0f766e; outline-offset: 3px; }
        @page crewThermal { size: 100mm 150mm; margin: 4mm; }
        @media print {
          .crew-photo-picker { display: none; }
          .crew-sheet[data-thermal] { page: crewThermal; padding: 0 !important; }
          .crew-sheet[data-thermal] *:not(:has(.crew-thermal)):not(.crew-thermal):not(.crew-thermal *) { display: none !important; }
          .crew-sheet[data-thermal] *:has(.crew-thermal) { margin: 0 !important; padding: 0 !important; border: 0 !important; }
          .crew-sheet[data-thermal] .crew-thermal { max-width: 100% !important; width: 100%; box-sizing: border-box; }
        }
      `}</style>
      <header style={{ borderBottom: "2px solid #0F766E", paddingBottom: 14, marginBottom: 18 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <h1 style={{ margin: "0 0 6px", fontSize: 22 }}>
            {crewLabel("title")} · {equipment}
          </h1>
          {langPicker}
        </div>
        {draftStamp && <p role="status" style={{ background: "#FFF1DB", color: "#7C2D12", padding: "8px 10px", borderRadius: 6 }}>{draftStamp}</p>}
        <p style={{ margin: 0, fontSize: 14, color: "#475569" }}>
          {labels.quantity}: <bdi dir="ltr">{payload.tot} · {payload.wt} kg · {payload.vol} m³ · {payload.L}×{payload.W}×{payload.H} mm</bdi>
        </p>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginTop: 6 }}>
          <p style={{ margin: 0, fontSize: 14, fontWeight: 600, color: "#0F766E" }}>
            {crewLabel("progress")}: <bdi dir="ltr">{doneCount} / {payload.slices.length}</bdi> · {crewLabel("autosave")}
          </p>
          <button
            type="button"
            onClick={clearLocalDraft}
            style={{ padding: "4px 10px", fontSize: 12, border: "1px solid #CBD5E1", borderRadius: 6, background: "#FFFFFF", color: "#475569", cursor: "pointer" }}
          >
            {crewLabel("clear")}
          </button>
        </div>
        {quotaWarn && (
          <p style={{ margin: "8px 0 0", fontSize: 12, color: "#B45309", background: "#FEF3C7", padding: "6px 10px", borderRadius: 6 }}>
            {tr(
              "照片体积超过浏览器本地缓存上限，已保留勾选与柜号；请及时点击“一键打包照片 ZIP”。",
              "Photos exceed browser local cache quota (checkmarks & container no. saved); export ZIP soon.",
            )}
          </p>
        )}
      </header>

      <section style={{ marginBottom: 24 }}>
        <h2 style={{ fontSize: 17, margin: "0 0 12px" }}>
          {tr("一、逐排装柜步进清单（从柜内最深处向柜门推进）", "Step-by-Step Row Loading Checklist (Deepest Wall → Door)")}
        </h2>
        {payload.slices.map((s) => (
          <article
            key={s.idx}
            style={{
              border: "1px solid #CBD5E1",
              borderRadius: 10,
              padding: 14,
              marginBottom: 12,
              background: checkedSlices[s.idx] ? "#F0FDF4" : "#FFFFFF",
            }}
          >
            <label style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, cursor: "pointer" }}>
              <strong dir="ltr" style={{ fontSize: 16 }}>
                #{s.idx} ({s.xFrom}–{s.xTo} mm)
              </strong>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 14 }}>
                <input
                  type="checkbox"
                  style={{ width: 20, height: 20 }}
                  checked={Boolean(checkedSlices[s.idx])}
                  onChange={(e) =>
                    updateDraft((prev) => ({
                      ...prev,
                      checkedSlices: { ...prev.checkedSlices, [s.idx]: e.target.checked },
                    }))
                  }
                />
                {tr("已装完", "Loaded")}
              </span>
            </label>
            <ul style={{ margin: "10px 0 0", paddingLeft: 18, fontSize: 15, lineHeight: 1.7 }}>
              {s.items.map((it, idx) => (
                <li key={idx}>
                  <span style={{ display: "inline-block", width: 10, height: 10, borderRadius: 2, background: it.col, marginRight: 6 }} />
                  <bdi dir="ltr"><strong>{it.sku}</strong> × <strong>{it.qty}</strong> ({it.dx}×{it.dy}×{it.dz} mm)</bdi>
                </li>
              ))}
            </ul>
          </article>
        ))}
      </section>

      <section aria-label={tr("现场扫码核销与异常登记", "Barcode Scan Verification & Discrepancy Log")} style={{ borderTop: "1px solid #E2E8F0", paddingTop: 18, marginBottom: 24 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
          <h2 style={{ fontSize: 17, margin: 0 }}>
            {tr("扫码枪实时核销与四账对账明细", "Barcode Scan Verification & 4-Way Reconciliation")}
          </h2>
          <span style={{ fontSize: 13, fontWeight: 600, color: totalScanned >= payload.tot ? "#0F766E" : "#334155" }}>
            {tr("已扫码核销", "Scanned")}: <bdi dir="ltr">{totalScanned} / {payload.tot}</bdi> · {tr("异常件数", "Exceptions")}: {discrepancies.length} · {tr("预计净发", "Net Ship")}: {estimatedCrewDispatch(scanCounts, discrepancies)}
          </span>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (scanInput.trim()) submitScan(scanInput);
          }}
          style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}
        >
          <label htmlFor="crew-scan-code" style={{ flex: "1 0 100%", minWidth: 0, overflowWrap: "anywhere", fontSize: 13, color: "#475569" }}>
            {tr("扫描或输入 SKU 条码后按 Enter（兼容蓝牙扫码枪）", "Scan or type SKU barcode and press Enter")}
          </label>
          <input
            id="crew-scan-code"
            type="text"
            value={scanInput}
            onChange={(e) => setScanInput(e.target.value)}
            aria-label={tr("扫描或输入 SKU 条码", "Scan or enter SKU barcode")}
            placeholder="SKU"
            style={{ flex: "1 1 220px", minWidth: 0, padding: "9px 11px", border: "1px solid #94A3B8", borderRadius: 8, fontSize: 14 }}
          />
          <button type="submit" style={{ padding: "9px 14px", background: "#0F766E", color: "#FFFFFF", border: 0, borderRadius: 8, fontWeight: 600, cursor: "pointer" }}>
            {tr("核销 +1", "Verify +1")}
          </button>
          <button
            type="button"
            disabled={!scanHistory.length}
            onClick={undoLastScan}
            style={{ padding: "9px 12px", background: "#FFFFFF", color: "#334155", border: "1px solid #CBD5E1", borderRadius: 8, cursor: scanHistory.length ? "pointer" : "not-allowed", opacity: scanHistory.length ? 1 : 0.5 }}
          >
            {tr("撤销上次", "Undo")}
          </button>
          <button
            type="button"
            onClick={() => {
              const csv = buildCrewAuditCsv(payload, containerNo, sealNo, scanCounts, discrepancies, language);
              const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
              const url = URL.createObjectURL(blob);
              const a = document.createElement("a");
              a.href = url;
              a.download = filename(labels.audit, "csv");
              a.click();
              setTimeout(() => URL.revokeObjectURL(url), 5000);
            }}
            style={{ padding: "9px 12px", background: "#F8FAFC", color: "#0F172A", border: "1px solid #CBD5E1", borderRadius: 8, cursor: "pointer" }}
          >
            {tr("导出核验 CSV", "Export Audit CSV")}
          </button>
        </form>
        {scanFeedback && (
          <p
            role="status"
            style={{
              margin: "0 0 10px",
              padding: "8px 10px",
              borderRadius: 8,
              fontSize: 13,
              fontWeight: 600,
              background: scanFeedback.tone === "ok" ? "#ECFDF5" : scanFeedback.tone === "err" ? "#FEF2F2" : "#FFFBEB",
              color: scanFeedback.tone === "ok" ? "#065F46" : scanFeedback.tone === "err" ? "#B91C1C" : "#92400E",
            }}
          >
            {scanFeedback.text()}
          </p>
        )}
        <div style={{ display: "grid", gap: 6, marginBottom: 14 }}>
          {plannedSkuList.map((sku) => {
            const planned = plannedSkuMap[sku] ?? 0;
            const scanned = scanCounts[sku] ?? 0;
            const pct = planned > 0 ? Math.min(100, Math.round((scanned / planned) * 100)) : 0;
            return (
              <div key={sku} style={{ border: "1px solid #E2E8F0", borderRadius: 8, padding: "8px 10px", background: scanned >= planned ? "#F0FDF4" : "#FFFFFF" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, fontSize: 13 }}>
                  <strong>{sku}</strong>
                  <div style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                    <span dir="ltr">{scanned} / {planned} ({pct}%)</span>
                    <button
                      type="button"
                      disabled={scanned >= planned}
                      onClick={() => submitScan(sku)}
                      style={{ padding: "2px 8px", fontSize: 12, borderRadius: 6, border: "1px solid #0F766E", background: scanned >= planned ? "#E2E8F0" : "#FFFFFF", color: "#0F766E", cursor: scanned >= planned ? "not-allowed" : "pointer" }}
                    >
                      <bdi dir="ltr">+1</bdi>
                    </button>
                  </div>
                </div>
                <div style={{ height: 6, borderRadius: 999, background: "#E2E8F0", marginTop: 6, overflow: "hidden" }}>
                  <div style={{ width: `${pct}%`, height: "100%", background: scanned >= planned ? "#10B981" : "#0F766E" }} />
                </div>
              </div>
            );
          })}
        </div>

        <div style={{ border: "1px solid #E2E8F0", borderRadius: 10, padding: 12, background: "#F8FAFC" }}>
          <strong style={{ fontSize: 14, display: "block", marginBottom: 8 }}>{tr("现场异常差异登记（破损 / 短装 / 换位）", "On-Site Discrepancy Log (Damage / Shortage / Relocate)")}</strong>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <select aria-label={tr("异常 SKU", "Discrepancy SKU")} value={effectiveDiscSku} onChange={(e) => setDiscSku(e.target.value)} style={{ padding: "7px 8px", border: "1px solid #CBD5E1", borderRadius: 6, fontSize: 13 }}>
              {plannedSkuList.map((sku) => (
                <option key={sku} value={sku}>{sku}</option>
              ))}
            </select>
            <select aria-label={tr("异常类型", "Discrepancy type")} value={discKind} onChange={(e) => {
              const next = e.target.value as DiscrepancyKind;
              setDiscKind(next);
              setDiscDelta(next === "damaged" || next === "shortage" ? "-1" : "0");
            }} style={{ padding: "7px 8px", border: "1px solid #CBD5E1", borderRadius: 6, fontSize: 13 }}>
              {(Object.keys(DISCREPANCY_LABELS) as DiscrepancyKind[]).map((k) => (
                <option key={k} value={k}>{tr(...DISCREPANCY_LABELS[k])}</option>
              ))}
            </select>
            <input
              type="number"
              dir="ltr"
              aria-label={tr("数量偏差", "Qty delta")}
              value={discDelta}
              onChange={(e) => setDiscDelta(e.target.value)}
              style={{ width: 72, padding: "7px 8px", border: "1px solid #CBD5E1", borderRadius: 6, fontSize: 13 }}
            />
            <label style={{ flex: "1 1 180px", minWidth: 0, display: "grid", gap: 4, fontSize: 13, color: "#475569", overflowWrap: "anywhere" }}>
              {tr("备注说明（如：叉车碰伤外箱边角）", "Note (e.g., carton corner damaged)")}
              <input
                type="text"
                aria-label={tr("异常备注", "Discrepancy note")}
                value={discNote}
                onChange={(e) => setDiscNote(e.target.value)}
                style={{ minWidth: 0, padding: "7px 8px", border: "1px solid #CBD5E1", borderRadius: 6, fontSize: 13 }}
              />
            </label>
            <button type="button" onClick={addDiscrepancy} style={{ padding: "7px 12px", background: "#B45309", color: "#FFFFFF", border: 0, borderRadius: 6, fontWeight: 600, fontSize: 13, cursor: "pointer" }}>
              {tr("登记异常", "Log Issue")}
            </button>
          </div>
          {discrepancies.length > 0 && (
            <ul style={{ margin: "10px 0 0", paddingLeft: 18, fontSize: 13, color: "#7C2D12" }}>
              {discrepancies.map((d) => (
                <li key={d.id} style={{ marginBottom: 4 }}>
                  <strong>{d.sku}</strong> · {tr(...DISCREPANCY_LABELS[d.kind])} ({d.qtyDelta > 0 ? `+${d.qtyDelta}` : d.qtyDelta}) · {d.note}
                  <button
                    type="button"
                    onClick={() => updateDraft((prev) => ({ ...prev, discrepancies: prev.discrepancies.filter((x) => x.id !== d.id) }))}
                    style={{ marginLeft: 8, fontSize: 11, color: "#64748B", background: "transparent", border: 0, cursor: "pointer", textDecoration: "underline" }}
                  >
                    {tr("移除", "Remove")}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

            <section style={{ borderTop: "1px solid #E2E8F0", paddingTop: 18 }}>
        <h2 style={{ fontSize: 17, margin: "0 0 10px" }}>
          {tr("二、装柜八宫格水印打卡（导出验货 PDF / ZIP）", "8-Photo Watermark Proof (Export Inspection PDF / ZIP)")}
        </h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: 10, marginBottom: 14 }}>
          <label style={{ fontSize: 13, minWidth: 0 }}>
            {labels.container}
            <input
              value={containerNo}
              onChange={(e) => updateDraft((prev) => ({ ...prev, containerNo: e.target.value }))}
              placeholder="MSCU1234567"
              style={{ width: "100%", maxWidth: "100%", boxSizing: "border-box", minWidth: 0, padding: "8px 10px", marginTop: 4, border: "1px solid #CBD5E1", borderRadius: 6 }}
            />
          </label>
          <label style={{ fontSize: 13, minWidth: 0 }}>
            {labels.seal}
            <input
              value={sealNo}
              onChange={(e) => updateDraft((prev) => ({ ...prev, sealNo: e.target.value }))}
              placeholder="SL882910"
              style={{ width: "100%", maxWidth: "100%", boxSizing: "border-box", minWidth: 0, padding: "8px 10px", marginTop: 4, border: "1px solid #CBD5E1", borderRadius: 6 }}
            />
          </label>
        </div>

        <div style={{ display: "grid", gap: 12 }}>
          {PHOTO_NODES.map((node) => (
            <div key={node.id} style={{ border: "1px solid #E2E8F0", borderRadius: 8, padding: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <strong style={{ fontSize: 14 }}>{tr(node.zh, node.en)}</strong>
                <label className="crew-photo-picker" style={{ position: "relative", padding: "7px 12px", border: "1px solid #94a3b8", borderRadius: 6, background: "#fff", color: "#0f766e", fontSize: 13, fontWeight: 600 }}>
                  {photos[node.id] ? tr("更换照片", "Replace photo") : tr("拍照或选择照片", "Take or choose photo")}
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    aria-label={`${tr(node.zh, node.en)} · ${photos[node.id] ? tr("更换照片", "Replace photo") : tr("拍照或选择照片", "Take or choose photo")}`}
                    style={{ position: "absolute", inset: 0, opacity: 0, width: "100%", height: "100%", cursor: "pointer" }}
                    onChange={(e) => {
                      const file = e.currentTarget.files?.[0];
                      e.currentTarget.value = "";
                      void handlePhoto(node.id, file);
                    }}
                  />
                </label>
                {photoError === node.id && <span role="alert">{tr("无法读取照片，请重新选择。", "Cannot read photo. Choose another image.")}</span>}
              </div>
              {photos[node.id] && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={photos[node.id]}
                  alt={tr(node.zh, node.en)}
                  style={{ width: "100%", maxHeight: 280, objectFit: "contain", marginTop: 10, borderRadius: 6, background: "#0F172A" }}
                />
              )}
            </div>
          ))}
        </div>

        <div style={{ marginTop: 16, padding: 12, borderRadius: 10, border: "1px dashed #64748B", background: "#F8FAFC" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <strong style={{ fontSize: 13 }}>{tr("热敏箱托条码标签预览 (100×150 mm)", "Thermal Pallet / Carton Label Preview (100×150 mm)")}</strong>
            <button
              type="button"
              onClick={(event) => {
                const sheet = event.currentTarget.closest("main");
                sheet?.setAttribute("data-thermal", "");
                const restore = () => sheet?.removeAttribute("data-thermal");
                window.addEventListener("afterprint", restore, { once: true });
                try { window.print(); } finally { restore(); }
              }}
              style={{ padding: "6px 12px", background: "#1E293B", color: "#FFFFFF", border: 0, borderRadius: 6, fontSize: 12, fontWeight: 600, cursor: "pointer" }}
            >
              {tr("打印热敏标签", "Print Thermal Label")}
            </button>
          </div>
          <div className="crew-thermal" style={{ marginTop: 8, padding: 10, background: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: 6, maxWidth: 320, fontFamily: "monospace", fontSize: 11 }}>
            <div style={{ fontWeight: 700, fontSize: 13 }}>{draftStamp || `CargoFit · ${labels.dispatch}`}</div>
            <div>{labels.container}: {containerNo || labels.pending} | {labels.seal}: {sealNo || labels.pending}</div>
            <div>{labels.equipment}: {equipment} | {labels.planned}: <bdi dir="ltr">{payload.tot} / {payload.wt} kg</bdi></div>
            <div>{labels.scanned}: {totalScanned} | {labels.exception}: {discrepancies.length}</div>
            {barcode ? <svg viewBox={`0 0 ${barcode.widthMm} ${barcode.heightMm}`} role="img" width="100%" aria-label={`${tr("条码", "Barcode")} · ${labels.container}: ${containerNo}`} style={{ marginTop: 6 }}>
              {barcode.bars.map((b: {x:number; w:number; h:number}) => (
                <rect key={b.x} x={b.x} y={0} width={b.w} height={b.h} fill="#000" />
              ))}
            </svg> : <div>{tr("条码", "Barcode")} · {labels.container}: {containerNo.trim() ? "Code 128-B (ASCII 1–64)" : labels.pending}</div>}
          </div>
        </div>

        <div style={{ display: "flex", gap: 10, marginTop: 18, flexWrap: "wrap" }}>
          <button
            type="button"
            onClick={async () => {
              const receipt = receiptText(labels.receipt);
              try {
                await navigator.clipboard.writeText(receipt);
                setReceiptCopied(true);
                setTimeout(() => setReceiptCopied(false), 2500);
              } catch {}
            }}
            style={{ padding: "10px 16px", background: "#0F172A", color: "#FFFFFF", border: 0, borderRadius: 8, fontWeight: 600, cursor: "pointer" }}
          >
            {receiptCopied ? tr("✓ 已复制实装回执", "✓ Receipt Copied") : tr("复制实装回执给跟单", "Copy Actual Load Receipt")}
          </button>
          <button
            type="button"
            onClick={() => {
              const entries = PHOTO_NODES.filter((n) => photos[n.id]).map((n) => ({
                name: `${n.id.slice(0, 2)}.jpg`,
                data: dataUrlToBytes(photos[n.id]),
              }));
              const summary = receiptText(labels.inspection);
              entries.push({ name: filename(labels.receipt, "txt"), data: new TextEncoder().encode(summary) });
              entries.push({ name: filename(labels.audit, "csv"), data: new TextEncoder().encode(buildCrewAuditCsv(payload, containerNo, sealNo, scanCounts, discrepancies, language)) });
              if (discrepancies.length > 0) {
                entries.push({ name: filename(labels.exception, "json"), data: new TextEncoder().encode(JSON.stringify(discrepancies, null, 2)) });
              }
              const zipBytes = buildZipArchive(entries);
              const blob = new Blob([zipBytes.buffer as ArrayBuffer], { type: "application/zip" });
              const url = URL.createObjectURL(blob);
              const a = document.createElement("a");
              a.href = url;
              a.download = filename(labels.inspection, "zip");
              a.click();
              setTimeout(() => URL.revokeObjectURL(url), 10000);
            }}
            style={{ padding: "10px 16px", background: "#0369A1", color: "#FFFFFF", border: 0, borderRadius: 8, fontWeight: 600, cursor: "pointer" }}
          >
            {tr("一键打包照片 ZIP", "Download Inspection ZIP")} ({Object.keys(photos).length}/8)
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            style={{ padding: "10px 18px", background: "#0F766E", color: "#FFFFFF", border: 0, borderRadius: 8, fontWeight: 600, cursor: "pointer" }}
          >
            {tr("打印 / 保存装柜验货报告 PDF", "Print / Save PDF Inspection Report")}
          </button>
          <Link href="/app" style={{ padding: "10px 16px", border: "1px solid #CBD5E1", borderRadius: 8, color: "#334155", textDecoration: "none" }}>
            {crewLabel("return")}
          </Link>
        </div>
      </section>
    </main>
  );
}
