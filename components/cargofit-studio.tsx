"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { tr, useLanguage } from "./language";
import { displayContainer } from "../lib/packing/display-examples";
import { verifyPackingOracle } from "../lib/packing/public-benchmarks";
import type { PackingRequest, PackingResult, PlacedBox, ProductInput } from "../lib/packing/types";

type StudioTool = "select" | "marquee" | "move" | "rotate" | "measure" | "section" | "focus";
type StudioViewportMode = "single" | "quad" | "compare";
type StudioAnimMode = "box" | "pallet" | "layer" | "set";

interface StudioHistoryEntry {
  id: number;
  labelZh: string;
  labelEn: string;
  timestamp: string;
  placements: PlacedBox[];
}

interface CargoFitStudioProps {
  result: PackingResult;
  products?: readonly ProductInput[];
  comparisonResult?: PackingResult | null;
}

export function CargoFitStudio({ result, products, comparisonResult }: CargoFitStudioProps) {
  const language = useLanguage();
  const containerName = displayContainer(result.container, language);
  const [prevResult, setPrevResult] = useState<PackingResult>(result);
  const [placements, setPlacements] = useState<PlacedBox[]>(() => result.placements.map((p) => ({ ...p })));
  const [history, setHistory] = useState<StudioHistoryEntry[]>(() => [
    {
      id: 1,
      labelZh: "初始装载方案",
      labelEn: "Initial Load Plan",
      timestamp: "00:00:00",
      placements: result.placements.map((p) => ({ ...p })),
    },
  ]);
  const [historyIndex, setHistoryIndex] = useState(0);
  const [showHistoryTree, setShowHistoryTree] = useState(false);
  const [activeTool, setActiveTool] = useState<StudioTool>("select");
  const [viewportMode, setViewportMode] = useState<StudioViewportMode>("single");
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    result.placements[0] ? [result.placements[0].id] : []
  );
  const [measureSecondId, setMeasureSecondId] = useState<string | null>(() =>
    result.placements[1] ? result.placements[1].id : null
  );
  const [hiddenSkus, setHiddenSkus] = useState<Record<string, boolean>>({});
  const [lockedIds, setLockedIds] = useState<Record<string, boolean>>({});
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({ root: true });

  // Interactive 3D camera state (synced across dual-compare viewports)
  const [camYaw, setCamYaw] = useState(0.58);
  const [camPitch, setCamPitch] = useState(0.42);
  const [camZoom, setCamZoom] = useState(1.0);
  const dragRef = useRef<{ active: boolean; x: number; y: number }>({ active: false, x: 0, y: 0 });

  // Display mode toggles
  const [showSolid, setShowSolid] = useState(true);
  const [showDimensions, setShowDimensions] = useState(true);
  const [showLabels, setShowLabels] = useState(false);
  const [snapEnabled, setSnapEnabled] = useState(true);

  // Section cut sliders (mm)
  const [sectionX, setSectionX] = useState(result.container.length);
  const [sectionZ, setSectionZ] = useState(result.container.height);

  // Loading animation timeline
  const [animMode, setAnimMode] = useState<StudioAnimMode>("box");
  const [isPlaying, setIsPlaying] = useState(false);
  const [timelineStep, setTimelineStep] = useState(result.placements.length);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Sync state cleanly during render when upstream packing result changes
  if (prevResult !== result) {
    setPrevResult(result);
    const cloned = result.placements.map((p) => ({ ...p }));
    setPlacements(cloned);
    setHistory([
      {
        id: 1,
        labelZh: "同步最新计算方案",
        labelEn: "Synced Latest Plan",
        timestamp: "00:00:00",
        placements: cloned,
      },
    ]);
    setHistoryIndex(0);
    setSelectedIds(cloned[0] ? [cloned[0].id] : []);
    setMeasureSecondId(cloned[1] ? cloned[1].id : null);
    setSectionX(result.container.length);
    setSectionZ(result.container.height);
    setTimelineStep(cloned.length);
    setIsPlaying(false);
  }

  // Real-time Oracle verification on live placements (Gap 6)
  const liveOracle = useMemo(() => {
    const liveResult: PackingResult = {
      ...result,
      placements,
      metrics: {
        ...result.metrics,
        loadedCount: placements.length,
        grossWeight: placements.reduce((s, p) => s + p.weight, 0),
      },
    };
    const fallbackProducts: ProductInput[] =
      products && products.length > 0
        ? [...products]
        : result.summaries.map((s) => ({
            id: s.productId,
            sku: s.sku,
            name: s.name,
            length: 500,
            width: 400,
            height: 300,
            weight: 10,
            quantity: Math.max(s.requested, s.loaded, placements.length),
            priority: 1,
            rotationPolicy: "any",
            stackable: true,
            maxStackLayers: 20,
            color: s.color,
          }));
    const req: PackingRequest = {
      mode: result.mode,
      workflow: result.workflow,
      strategy: result.strategy,
      container: result.container,
      clearance: result.clearance,
      products: fallbackProducts,
    };
    return verifyPackingOracle(liveResult, req);
  }, [placements, products, result]);

  // Identify colliding box IDs for real-time red highlight in 3D viewport
  const collidingIds = useMemo(() => {
    const bad = new Set<string>();
    const EPS = 0.5;
    for (let i = 0; i < placements.length; i += 1) {
      const a = placements[i];
      if (
        a.x < -EPS ||
        a.y < -EPS ||
        a.z < -EPS ||
        a.x + a.dx > result.container.length + EPS ||
        a.y + a.dy > result.container.width + EPS ||
        a.z + a.dz > result.container.height + EPS
      ) {
        bad.add(a.id);
      }
      for (let j = i + 1; j < placements.length; j += 1) {
        const b = placements[j];
        const ox = Math.min(a.x + a.dx, b.x + b.dx) - Math.max(a.x, b.x);
        const oy = Math.min(a.y + a.dy, b.y + b.dy) - Math.max(a.y, b.y);
        const oz = Math.min(a.z + a.dz, b.z + b.dz) - Math.max(a.z, b.z);
        if (ox > EPS && oy > EPS && oz > EPS) {
          bad.add(a.id);
          bad.add(b.id);
        }
      }
    }
    return bad;
  }, [placements, result.container]);

  const totalSteps = useMemo(() => {
    if (placements.length === 0) return 0;
    if (animMode === "layer") return Math.max(1, ...placements.map((p) => p.layer));
    if (animMode === "pallet") {
      const pSet = new Set(placements.map((p) => p.palletIds?.[0] ?? `L${p.layer}`));
      return Math.max(1, pSet.size);
    }
    if (animMode === "set") {
      const sSet = new Set(placements.map((p) => `${p.setCode ?? "S"}-${p.setNumber ?? 1}`));
      return Math.max(1, sSet.size);
    }
    return placements.length;
  }, [placements, animMode]);

  useEffect(() => {
    if (!isPlaying || totalSteps <= 0) return;
    const timer = window.setInterval(() => {
      setTimelineStep((prev) => {
        if (prev >= totalSteps) {
          setIsPlaying(false);
          return totalSteps;
        }
        return prev + 1;
      });
    }, 180);
    return () => window.clearInterval(timer);
  }, [isPlaying, totalSteps]);

  const visiblePlacements = useMemo(() => {
    const filteredBySection = placements.filter(
      (p) => !hiddenSkus[p.sku] && p.x <= sectionX && p.z <= sectionZ
    );
    if (animMode === "layer") {
      return filteredBySection.filter((p) => p.layer <= timelineStep);
    }
    if (animMode === "pallet") {
      const keys = Array.from(new Set(placements.map((p) => p.palletIds?.[0] ?? `L${p.layer}`)));
      const allowed = new Set(keys.slice(0, timelineStep));
      return filteredBySection.filter((p) => allowed.has(p.palletIds?.[0] ?? `L${p.layer}`));
    }
    if (animMode === "set") {
      const keys = Array.from(new Set(placements.map((p) => `${p.setCode ?? "S"}-${p.setNumber ?? 1}`)));
      const allowed = new Set(keys.slice(0, timelineStep));
      return filteredBySection.filter((p) => allowed.has(`${p.setCode ?? "S"}-${p.setNumber ?? 1}`));
    }
    return filteredBySection.slice(0, timelineStep);
  }, [placements, hiddenSkus, sectionX, sectionZ, animMode, timelineStep]);

  const selectedBox = useMemo(
    () => placements.find((p) => p.id === selectedIds[0]) ?? null,
    [placements, selectedIds]
  );

  const measureSecondBox = useMemo(
    () => placements.find((p) => p.id === measureSecondId) ?? null,
    [placements, measureSecondId]
  );

  // Two-box gap measurement (Gap 6)
  const twoBoxGap = useMemo(() => {
    if (!selectedBox || !measureSecondBox || selectedBox.id === measureSecondBox.id) return null;
    const gx = Math.max(0, measureSecondBox.x - (selectedBox.x + selectedBox.dx), selectedBox.x - (measureSecondBox.x + measureSecondBox.dx));
    const gy = Math.max(0, measureSecondBox.y - (selectedBox.y + selectedBox.dy), selectedBox.y - (measureSecondBox.y + measureSecondBox.dy));
    const gz = Math.max(0, measureSecondBox.z - (selectedBox.z + selectedBox.dz), selectedBox.z - (measureSecondBox.z + measureSecondBox.dz));
    const dist3d = Math.hypot(gx, gy, gz);
    return {
      dxMm: Math.round(gx),
      dyMm: Math.round(gy),
      dzMm: Math.round(gz),
      euclideanMm: Math.round(dist3d),
    };
  }, [selectedBox, measureSecondBox]);

  const sceneGroups = useMemo(() => {
    const map = new Map<string, PlacedBox[]>();
    for (const p of placements) {
      const key = p.palletIds?.[0] ? "p:"+p.palletIds[0] : "l:"+p.layer+":"+p.sku;
      const list = map.get(key) ?? [];
      list.push(p);
      map.set(key, list);
    }
    return Array.from(map.entries()).slice(0, 12);
  }, [placements]);

  const pushHistory = (next: PlacedBox[], labelZh: string, labelEn: string) => {
    const trimmed = history.slice(0, historyIndex + 1);
    const entry: StudioHistoryEntry = {
      id: trimmed.length + 1,
      labelZh,
      labelEn,
      timestamp: new Date().toISOString().slice(11, 19),
      placements: next.map((p) => ({ ...p })),
    };
    setHistory([...trimmed, entry]);
    setHistoryIndex(trimmed.length);
    setPlacements(next);
  };

  const handleUndo = () => {
    if (historyIndex <= 0) return;
    const prevIdx = historyIndex - 1;
    setHistoryIndex(prevIdx);
    setPlacements(history[prevIdx].placements.map((p) => ({ ...p })));
  };

  const handleRedo = () => {
    if (historyIndex >= history.length - 1) return;
    const nextIdx = historyIndex + 1;
    setHistoryIndex(nextIdx);
    setPlacements(history[nextIdx].placements.map((p) => ({ ...p })));
  };

  const updateSelectedProp = (field: "x" | "y" | "z" | "dx" | "dy" | "dz", rawVal: number) => {
    if (!selectedBox || lockedIds[selectedBox.id]) return;
    const val = snapEnabled ? Math.round(rawVal / 10) * 10 : Math.round(rawVal);
    const clamped = Math.max(0, val);
    const next = placements.map((p) =>
      p.id === selectedBox.id ? { ...p, [field]: clamped } : p
    );
    pushHistory(
      next,
      `修改 ${selectedBox.sku} ${field.toUpperCase()}=${clamped}mm`,
      `Edit ${selectedBox.sku} ${field.toUpperCase()}=${clamped}mm`
    );
  };

  // Batch edit helpers (Gap 6)
  const batchNudgeSelected = (axis: "x" | "y" | "z", deltaMm: number) => {
    const editable = selectedIds.filter((id) => !lockedIds[id]);
    if (editable.length === 0) return;
    const editSet = new Set(editable);
    const next = placements.map((p) =>
      editSet.has(p.id) ? { ...p, [axis]: Math.max(0, Math.round(p[axis] + deltaMm)) } : p
    );
    pushHistory(
      next,
      `批量平移 ${editable.length} 箱 ${axis.toUpperCase()}${deltaMm >= 0 ? "+" : ""}${deltaMm}mm`,
      `Batch move ${editable.length} boxes ${axis.toUpperCase()}${deltaMm >= 0 ? "+" : ""}${deltaMm}mm`
    );
  };

  const batchLockToggle = (lock: boolean) => {
    if (selectedIds.length === 0) return;
    setLockedIds((prev) => {
      const next = { ...prev };
      for (const id of selectedIds) next[id] = lock;
      return next;
    });
  };

  const batchArrayDuplicate = () => {
    if (!selectedBox) return;
    const newX = selectedBox.x + selectedBox.dx;
    if (newX + selectedBox.dx > result.container.length) return;
    const copy: PlacedBox = {
      ...selectedBox,
      id: `${selectedBox.id}-dup-${placements.length + 1}`,
      x: newX,
    };
    const next = [...placements, copy];
    pushHistory(next, `阵列复制 ${selectedBox.sku}`, `Array duplicate ${selectedBox.sku}`);
    setSelectedIds([copy.id]);
    setTimelineStep(next.length);
  };

  const rotateSelected90 = () => {
    const editable = selectedIds.filter((id) => !lockedIds[id]);
    if (editable.length === 0) return;
    const editSet = new Set(editable);
    const next = placements.map((p) =>
      editSet.has(p.id) ? { ...p, dx: p.dy, dy: p.dx } : p
    );
    pushHistory(
      next,
      `旋转 ${editable.length} 箱 90°`,
      `Rotate ${editable.length} box(es) 90°`
    );
  };

  const alignSelectedToFloor = () => {
    const editable = selectedIds.filter((id) => !lockedIds[id]);
    if (editable.length === 0) return;
    const editSet = new Set(editable);
    const next = placements.map((p) => (editSet.has(p.id) ? { ...p, z: 0 } : p));
    pushHistory(
      next,
      `底面吸附 ${editable.length} 箱`,
      `Snap ${editable.length} box(es) to floor`
    );
  };

  const selectSameSku = () => {
    if (!selectedBox) return;
    const ids = placements.filter((p) => p.sku === selectedBox.sku).map((p) => p.id);
    setSelectedIds(ids);
  };

  const wallClearances = useMemo(() => {
    if (!selectedBox) return null;
    const rearWall = Math.max(0, Math.round(result.container.length - (selectedBox.x + selectedBox.dx)));
    const rightWall = Math.max(0, Math.round(result.container.width - (selectedBox.y + selectedBox.dy)));
    const ceiling = Math.max(0, Math.round(result.container.height - (selectedBox.z + selectedBox.dz)));
    return { rearWall, rightWall, ceiling };
  }, [selectedBox, result.container]);

  const utilPct = Number((result.metrics.volumeUtilization * 100).toFixed(1));
  const cL = result.container.length;
  const cW = result.container.width;
  const cH = result.container.height;

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    dragRef.current = { active: true, x: e.clientX, y: e.clientY };
  };
  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.x;
    const dy = e.clientY - dragRef.current.y;
    dragRef.current = { active: true, x: e.clientX, y: e.clientY };
    setCamYaw((y) => y + dx * 0.009);
    setCamPitch((p) => Math.max(0.12, Math.min(1.28, p + dy * 0.007)));
  };
  const handlePointerUp = () => {
    dragRef.current.active = false;
  };
  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    setCamZoom((z) => Math.max(0.55, Math.min(2.2, Number((z - e.deltaY * 0.0008).toFixed(2)))));
  };

  // Interactive 3D orbit projection helper (shared across dual-compare viewports!)
  const renderIsoViewport = (boxes: PlacedBox[], label: string, compact = false, highlightCollisions = true) => {
    const W = compact ? 340 : 620;
    const H = compact ? 220 : 370;
    const baseScale = Math.min((W * 0.56) / Math.max(1, cL + cW * 0.6), (H * 0.52) / Math.max(1, cH + cW * 0.5));
    const scale = baseScale * camZoom;
    const cosY = Math.cos(camYaw);
    const sinY = Math.sin(camYaw);
    const cosP = Math.cos(camPitch);
    const sinP = Math.sin(camPitch);

    const proj = (x: number, y: number, z: number) => {
      const cx = x - cL / 2;
      const cy = y - cW / 2;
      const cz = z - cH / 2;
      const rx = cx * cosY - cy * sinY;
      const ry = cx * sinY + cy * cosY;
      const rz = ry * sinP + cz * cosP;
      return {
        px: W / 2 + rx * scale,
        py: H / 2 - rz * scale,
        depth: ry * cosP - cz * sinP,
      };
    };

    const p000 = proj(0, 0, 0);
    const p100 = proj(cL, 0, 0);
    const p010 = proj(0, cW, 0);
    const p110 = proj(cL, cW, 0);
    const p001 = proj(0, 0, cH);
    const p101 = proj(cL, 0, cH);
    const p011 = proj(0, cW, cH);
    const p111 = proj(cL, cW, cH);

    // Camera-aware painter's sort
    const sorted = [...boxes]
      .slice(0, 260)
      .sort((a, b) => {
        const da = proj(a.x + a.dx / 2, a.y + a.dy / 2, a.z + a.dz / 2).depth;
        const db = proj(b.x + b.dx / 2, b.y + b.dy / 2, b.z + b.dz / 2).depth;
        return da - db;
      });

    return (
      <svg
        viewBox={`0 0 ${W} ${H}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        onWheel={handleWheel}
        style={{
          width: "100%",
          height: "100%",
          display: "block",
          background: "#0b1220",
          borderRadius: 6,
          cursor: "grab",
          touchAction: "none",
          userSelect: "none",
        }}
        role="img"
        aria-label={label}
      >
        <defs>
          <pattern id={`cad-grid-${compact ? "c" : "m"}`} width="24" height="24" patternUnits="userSpaceOnUse">
            <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#1e293b" strokeWidth="0.7" />
          </pattern>
        </defs>
        <rect width={W} height={H} fill={`url(#cad-grid-${compact ? "c" : "m"})`} />

        <g stroke="#475569" strokeWidth="1.2" strokeDasharray="4 3" fill="none">
          <line x1={p000.px} y1={p000.py} x2={p100.px} y2={p100.py} />
          <line x1={p000.px} y1={p000.py} x2={p010.px} y2={p010.py} />
          <line x1={p000.px} y1={p000.py} x2={p001.px} y2={p001.py} />
          <line x1={p010.px} y1={p010.py} x2={p110.px} y2={p110.py} />
          <line x1={p010.px} y1={p010.py} x2={p011.px} y2={p011.py} />
          <line x1={p001.px} y1={p001.py} x2={p011.px} y2={p011.py} />
        </g>

        {sorted.map((box) => {
          const isSel = selectedIds.includes(box.id);
          const isMeasureB = activeTool === "measure" && measureSecondId === box.id;
          const isBad = highlightCollisions && collidingIds.has(box.id);
          const b000 = proj(box.x, box.y, box.z);
          const b100 = proj(box.x + box.dx, box.y, box.z);
          const b110 = proj(box.x + box.dx, box.y + box.dy, box.z);
          const b001 = proj(box.x, box.y, box.z + box.dz);
          const b101 = proj(box.x + box.dx, box.y, box.z + box.dz);
          const b011 = proj(box.x, box.y + box.dy, box.z + box.dz);
          const b111 = proj(box.x + box.dx, box.y + box.dy, box.z + box.dz);

          const fillTop = isBad ? "#ef4444" : isSel ? "#38bdf8" : isMeasureB ? "#a855f7" : showSolid ? "#c49a6c" : "transparent";
          const fillFront = isBad ? "#dc2626" : isSel ? "#0284c7" : isMeasureB ? "#9333ea" : showSolid ? "#a67c52" : "transparent";
          const fillSide = isBad ? "#b91c1c" : isSel ? "#0369a1" : isMeasureB ? "#7e22ce" : showSolid ? "#8c6239" : "transparent";
          const strokeColor = isBad ? "#fecaca" : isSel ? "#e0f2fe" : isMeasureB ? "#f3e8ff" : "#334155";

          return (
            <g
              key={box.id}
              onClick={(e) => {
                e.stopPropagation();
                if (activeTool === "measure" && selectedIds[0] && selectedIds[0] !== box.id) {
                  setMeasureSecondId(box.id);
                } else if (e.shiftKey) {
                  setSelectedIds((prev) =>
                    prev.includes(box.id) ? prev.filter((i) => i !== box.id) : [...prev, box.id]
                  );
                } else {
                  setSelectedIds([box.id]);
                }
              }}
              style={{ cursor: "pointer" }}
            >
              <polygon
                points={`${b001.px},${b001.py} ${b101.px},${b101.py} ${b111.px},${b111.py} ${b011.px},${b011.py}`}
                fill={fillTop}
                fillOpacity={showSolid ? 0.92 : 0.14}
                stroke={strokeColor}
                strokeWidth={isSel || isBad ? 1.5 : 0.6}
              />
              <polygon
                points={`${b000.px},${b000.py} ${b100.px},${b100.py} ${b101.px},${b101.py} ${b001.px},${b001.py}`}
                fill={fillFront}
                fillOpacity={showSolid ? 0.92 : 0.1}
                stroke={strokeColor}
                strokeWidth={isSel || isBad ? 1.5 : 0.6}
              />
              <polygon
                points={`${b100.px},${b100.py} ${b110.px},${b110.py} ${b111.px},${b111.py} ${b101.px},${b101.py}`}
                fill={fillSide}
                fillOpacity={showSolid ? 0.92 : 0.1}
                stroke={strokeColor}
                strokeWidth={isSel || isBad ? 1.5 : 0.6}
              />
              {showLabels && !compact && (
                <text x={b001.px + 4} y={b001.py + 10} fill="#f8fafc" fontSize="8">
                  {box.sku}
                </text>
              )}
            </g>
          );
        })}

        {/* Two-box measurement vector line */}
        {activeTool === "measure" && selectedBox && measureSecondBox && twoBoxGap && (
          <g>
            {(() => {
              const cA = proj(selectedBox.x + selectedBox.dx / 2, selectedBox.y + selectedBox.dy / 2, selectedBox.z + selectedBox.dz / 2);
              const cB = proj(measureSecondBox.x + measureSecondBox.dx / 2, measureSecondBox.y + measureSecondBox.dy / 2, measureSecondBox.z + measureSecondBox.dz / 2);
              return (
                <>
                  <line x1={cA.px} y1={cA.py} x2={cB.px} y2={cB.py} stroke="#c084fc" strokeWidth="2" strokeDasharray="4 2" />
                  <circle cx={cA.px} cy={cA.py} r="3.5" fill="#38bdf8" />
                  <circle cx={cB.px} cy={cB.py} r="3.5" fill="#c084fc" />
                  <text x={(cA.px + cB.px) / 2} y={(cA.py + cB.py) / 2 - 6} fill="#e9d5ff" fontSize="10" fontWeight="700" textAnchor="middle">
                    Gap {twoBoxGap.euclideanMm} mm
                  </text>
                </>
              );
            })()}
          </g>
        )}

        <g stroke="#64748b" strokeWidth="1.2" strokeDasharray="4 3" fill="none">
          <line x1={p100.px} y1={p100.py} x2={p110.px} y2={p110.py} />
          <line x1={p100.px} y1={p100.py} x2={p101.px} y2={p101.py} />
          <line x1={p110.px} y1={p110.py} x2={p111.px} y2={p111.py} />
          <line x1={p001.px} y1={p001.py} x2={p101.px} y2={p101.py} />
          <line x1={p101.px} y1={p101.py} x2={p111.px} y2={p111.py} />
          <line x1={p011.px} y1={p011.py} x2={p111.px} y2={p111.py} />
        </g>

        {showDimensions && (
          <g fill="#94a3b8" fontSize={compact ? "9" : "11"} fontFamily="ui-monospace, monospace">
            <text x={(p000.px + p100.px) / 2} y={Math.max(p000.py, p100.py) + 16} textAnchor="middle">
              {cL.toLocaleString()} mm
            </text>
            <text x={p010.px - 10} y={(p010.py + p011.py) / 2} textAnchor="end">
              {cH.toLocaleString()} mm
            </text>
            <text x={(p000.px + p010.px) / 2 - 12} y={(p000.py + p010.py) / 2 + 12} textAnchor="end">
              {cW.toLocaleString()} mm
            </text>
          </g>
        )}

        <g transform={`translate(28, ${H - 26})`}>
          <line x1="0" y1="0" x2="22" y2="-6" stroke="#ef4444" strokeWidth="2" />
          <text x="25" y="-4" fill="#ef4444" fontSize="9" fontWeight="700">X</text>
          <line x1="0" y1="0" x2="-14" y2="-9" stroke="#22c55e" strokeWidth="2" />
          <text x="-22" y="-9" fill="#22c55e" fontSize="9" fontWeight="700">Y</text>
          <line x1="0" y1="0" x2="0" y2="-22" stroke="#3b82f6" strokeWidth="2" />
          <text x="4" y="-20" fill="#3b82f6" fontSize="9" fontWeight="700">Z</text>
        </g>

        <text x="10" y="18" fill="#cbd5e1" fontSize="10" fontWeight="600">
          {label} · Yaw {Math.round((camYaw * 180) / Math.PI)}° · {Math.round(camZoom * 100)}%
        </text>
      </svg>
    );
  };

  const renderOrthoProjection = (axis: "top" | "front" | "side", title: string) => {
    const W = 320;
    const H = 210;
    const pad = 22;
    const dimU = axis === "front" ? cW : cL;
    const dimV = axis === "top" ? cW : cH;
    const sc = Math.min((W - pad * 2) / Math.max(1, dimU), (H - pad * 2) / Math.max(1, dimV));

    return (
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "100%", background: "#0b1220", borderRadius: 6 }} role="img" aria-label={title}>
        <rect x={pad} y={pad} width={dimU * sc} height={dimV * sc} fill="none" stroke="#475569" strokeDasharray="4 2" />
        {visiblePlacements.slice(0, 220).map((b) => {
          const isSel = selectedIds.includes(b.id);
          const isBad = collidingIds.has(b.id);
          const u = axis === "front" ? b.y : b.x;
          const du = axis === "front" ? b.dy : b.dx;
          const v = axis === "top" ? b.y : cH - (b.z + b.dz);
          const dv = axis === "top" ? b.dy : b.dz;
          return (
            <rect
              key={`${axis}-${b.id}`}
              x={pad + u * sc}
              y={pad + v * sc}
              width={Math.max(2, du * sc)}
              height={Math.max(2, dv * sc)}
              fill={isBad ? "#ef4444" : isSel ? "#38bdf8" : "#a67c52"}
              fillOpacity={0.78}
              stroke={isBad ? "#fecaca" : isSel ? "#e0f2fe" : "#1e293b"}
              strokeWidth={isSel || isBad ? 1.2 : 0.6}
              onClick={() => setSelectedIds([b.id])}
              style={{ cursor: "pointer" }}
            />
          );
        })}
        <text x="10" y="16" fill="#cbd5e1" fontSize="10" fontWeight="600">{title}</text>
      </svg>
    );
  };

  return (
    <section
      aria-label={tr("CargoFit Studio 专业三维工作台", "CargoFit Studio 3D CAD Workbench")}
      className="cargofit-studio-shell"
      style={{
        background: "#0f172a",
        color: "#e2e8f0",
        borderRadius: 12,
        border: "1px solid #1e293b",
        overflow: "hidden",
        marginTop: 14,
        maxWidth: "100%",
        ...(isFullscreen
          ? { position: "fixed", inset: 12, zIndex: 9999, display: "flex", flexDirection: "column" }
          : {}),
      }}
    >
      {/* Top CAD Studio Bar */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "10px 14px",
          background: "#0b1220",
          borderBottom: "1px solid #1e293b",
          gap: 10,
          flexWrap: "wrap",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <span
            style={{
              width: 24,
              height: 24,
              borderRadius: 6,
              background: "#2563eb",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              fontWeight: 800,
              fontSize: 13,
              color: "#fff",
            }}
          >
            C
          </span>
          <strong style={{ fontSize: 14, letterSpacing: "0.02em" }}>CargoFit Studio</strong>
          <span style={{ fontSize: 11, color: "#94a3b8" }}>
            {containerName} · {visiblePlacements.length}/{placements.length} {tr("箱", "boxes")}
          </span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          <button
            type="button"
            onClick={() => setViewportMode("single")}
            style={{
              padding: "4px 9px",
              fontSize: 11,
              borderRadius: 6,
              border: "1px solid #334155",
              background: viewportMode === "single" ? "#2563eb" : "#1e293b",
              color: "#f8fafc",
              cursor: "pointer",
            }}
          >
            {tr("透视单视图", "Perspective")}
          </button>
          <button
            type="button"
            onClick={() => setViewportMode("quad")}
            style={{
              padding: "4px 9px",
              fontSize: 11,
              borderRadius: 6,
              border: "1px solid #334155",
              background: viewportMode === "quad" ? "#2563eb" : "#1e293b",
              color: "#f8fafc",
              cursor: "pointer",
            }}
          >
            {tr("四视口 CAD", "4-Viewport")}
          </button>
          <button
            type="button"
            onClick={() => setViewportMode("compare")}
            style={{
              padding: "4px 9px",
              fontSize: 11,
              borderRadius: 6,
              border: "1px solid #334155",
              background: viewportMode === "compare" ? "#2563eb" : "#1e293b",
              color: "#f8fafc",
              cursor: "pointer",
            }}
          >
            {tr("双方案同步对比", "Dual Compare")}
          </button>
          <button
            type="button"
            onClick={() => setCamZoom((z) => Math.min(2.2, Number((z + 0.15).toFixed(2))))}
            title={tr("放大视口", "Zoom In")}
            style={{ padding: "4px 7px", fontSize: 11, borderRadius: 6, border: "1px solid #334155", background: "#1e293b", color: "#f8fafc", cursor: "pointer" }}
          >
            +
          </button>
          <button
            type="button"
            onClick={() => setCamZoom((z) => Math.max(0.55, Number((z - 0.15).toFixed(2))))}
            title={tr("缩小视口", "Zoom Out")}
            style={{ padding: "4px 7px", fontSize: 11, borderRadius: 6, border: "1px solid #334155", background: "#1e293b", color: "#f8fafc", cursor: "pointer" }}
          >
            −
          </button>
          <button
            type="button"
            onClick={() => {
              setCamYaw(0.58);
              setCamPitch(0.42);
              setCamZoom(1.0);
            }}
            style={{ padding: "4px 8px", fontSize: 11, borderRadius: 6, border: "1px solid #334155", background: "#1e293b", color: "#f8fafc", cursor: "pointer" }}
          >
            {tr("重置视角", "Reset Cam")}
          </button>
          <button
            type="button"
            onClick={handleUndo}
            disabled={historyIndex <= 0}
            title={tr("撤销", "Undo")}
            style={{
              padding: "4px 8px",
              fontSize: 11,
              borderRadius: 6,
              border: "1px solid #334155",
              background: "#1e293b",
              color: historyIndex > 0 ? "#f8fafc" : "#64748b",
              cursor: historyIndex > 0 ? "pointer" : "not-allowed",
            }}
          >
            ↶ {tr("撤销", "Undo")}
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={historyIndex >= history.length - 1}
            title={tr("重做", "Redo")}
            style={{
              padding: "4px 8px",
              fontSize: 11,
              borderRadius: 6,
              border: "1px solid #334155",
              background: "#1e293b",
              color: historyIndex < history.length - 1 ? "#f8fafc" : "#64748b",
              cursor: historyIndex < history.length - 1 ? "pointer" : "not-allowed",
            }}
          >
            ↷ {tr("重做", "Redo")}
          </button>
          <button
            type="button"
            onClick={() => setShowHistoryTree((v) => !v)}
            style={{
              padding: "4px 8px",
              fontSize: 11,
              borderRadius: 6,
              border: "1px solid #334155",
              background: showHistoryTree ? "#0ea5e9" : "#1e293b",
              color: "#f8fafc",
              cursor: "pointer",
            }}
          >
            {tr("历史树 ({0})", "History ({0})", [history.length])}
          </button>
          <button
            type="button"
            onClick={() => setIsFullscreen((v) => !v)}
            style={{
              padding: "4px 8px",
              fontSize: 11,
              borderRadius: 6,
              border: "1px solid #334155",
              background: "#1e293b",
              color: "#f8fafc",
              cursor: "pointer",
            }}
          >
            {isFullscreen ? tr("退出全屏", "Exit Full") : tr("全屏", "Fullscreen")}
          </button>
        </div>
      </div>

      {/* Real-time Oracle Alert Banner when collisions / OOB / floating occur */}
      {!liveOracle.passed && (
        <div
          role="alert"
          style={{
            padding: "8px 14px",
            background: "rgba(220,38,38,0.18)",
            borderBottom: "1px solid rgba(239,68,68,0.45)",
            color: "#fecaca",
            fontSize: 12,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 8,
          }}
        >
          <span>
            ⚠ {tr("实时物理校验告警：", "Live Oracle Alert: ")}
            {tr("碰撞", "Collisions")}={liveOracle.collisions} · {tr("越界", "OOB")}={liveOracle.oobCount} ·{" "}
            {tr("悬空", "Floating")}={liveOracle.floatingCount}
            {liveOracle.weightOverLimit ? ` · ${tr("超重", "Overweight")}` : ""}
          </span>
          <button
            type="button"
            onClick={handleUndo}
            disabled={historyIndex <= 0}
            style={{
              padding: "3px 8px",
              fontSize: 11,
              borderRadius: 5,
              border: "1px solid #f87171",
              background: "#991b1b",
              color: "#fff",
              cursor: "pointer",
            }}
          >
            {tr("撤销上一步违规修改", "Undo Invalid Edit")}
          </button>
        </div>
      )}

      {/* Responsive 3-Column Studio Body (stacks cleanly on 360px mobile) */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
          gap: 1,
          background: "#1e293b",
          flex: 1,
        }}
      >
        {/* Left Sidebar: Scene Tree & Display Mode */}
        <div style={{ background: "#0f172a", padding: 12, display: "flex", flexDirection: "column", gap: 12, minWidth: 0 }}>
          <div>
            <div style={{ fontSize: 12, fontWeight: 700, color: "#94a3b8", marginBottom: 8 }}>
              {tr("场景结构", "Scene Tree")}
            </div>
            <button
              type="button"
              onClick={() => setExpandedGroups((g) => ({ ...g, root: !g.root }))}
              style={{
                background: "transparent",
                border: "none",
                color: "#f8fafc",
                fontSize: 12,
                fontWeight: 600,
                cursor: "pointer",
                padding: "2px 0",
              }}
            >
              {expandedGroups.root ? "▾" : "▸"} {containerName}
            </button>
            {expandedGroups.root && (
              <div style={{ marginLeft: 10, marginTop: 4, display: "flex", flexDirection: "column", gap: 4, maxHeight: 200, overflowY: "auto" }}>
                {sceneGroups.map(([groupKey, items]) => {
                  const p = items[0];
                  const groupLabel = p.palletIds?.[0] ? tr("托盘 {0}", "Pallet {0}", [p.palletIds[0]]) : `${tr("第 {0} 层", "Layer {0}", [p.layer])} · ${p.sku}`;
                  const isSelGroup = items.some((b) => selectedIds.includes(b.id));
                  const sku = items[0]?.sku ?? "";
                  return (
                    <div
                      key={groupKey}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        padding: "3px 6px",
                        borderRadius: 5,
                        background: isSelGroup ? "rgba(56,189,248,0.18)" : "transparent",
                        fontSize: 11,
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedIds(items.map((i) => i.id))}
                        style={{
                          background: "transparent",
                          border: "none",
                          color: isSelGroup ? "#38bdf8" : "#cbd5e1",
                          cursor: "pointer",
                          textAlign: "left",
                          padding: 0,
                          fontSize: 11,
                        }}
                      >
                        {groupLabel} ({items.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setHiddenSkus((h) => ({ ...h, [sku]: !h[sku] }))}
                        style={{
                          background: "transparent",
                          border: "none",
                          color: hiddenSkus[sku] ? "#64748b" : "#94a3b8",
                          cursor: "pointer",
                          fontSize: 10,
                        }}
                      >
                        {hiddenSkus[sku] ? tr("隐", "Off") : tr("显", "On")}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div style={{ borderTop: "1px solid #1e293b", paddingTop: 10 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: "#94a3b8", marginBottom: 6 }}>
              {tr("显示模式", "Display Mode")}
            </div>
            <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, marginBottom: 4 }}>
              <input type="checkbox" checked={showSolid} onChange={(e) => setShowSolid(e.target.checked)} />
              {tr("实体", "Solid")}
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, marginBottom: 4 }}>
              <input type="checkbox" checked={showDimensions} onChange={(e) => setShowDimensions(e.target.checked)} />
              {tr("尺寸", "Dimensions")}
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, marginBottom: 4 }}>
              <input type="checkbox" checked={showLabels} onChange={(e) => setShowLabels(e.target.checked)} />
              {tr("标签", "Labels")}
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12 }}>
              <input type="checkbox" checked={snapEnabled} onChange={(e) => setSnapEnabled(e.target.checked)} />
              {tr("10mm 吸附", "10mm Snap")}
            </label>
          </div>

          {showHistoryTree && (
            <div style={{ borderTop: "1px solid #1e293b", paddingTop: 8 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "#38bdf8", marginBottom: 4 }}>
                {tr("操作历史树", "History Tree")}
              </div>
              {history.map((h, idx) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => {
                    setHistoryIndex(idx);
                    setPlacements(h.placements.map((p) => ({ ...p })));
                  }}
                  style={{
                    display: "block",
                    width: "100%",
                    textAlign: "left",
                    padding: "3px 6px",
                    marginBottom: 2,
                    borderRadius: 4,
                    border: "none",
                    fontSize: 10,
                    background: idx === historyIndex ? "#1e3a8a" : "transparent",
                    color: idx === historyIndex ? "#fff" : "#94a3b8",
                    cursor: "pointer",
                  }}
                >
                  [{h.timestamp}] {tr(h.labelZh, h.labelEn)}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Center Viewport + Floating CAD Toolbar */}
        <div style={{ background: "#0b1220", padding: 10, display: "flex", flexDirection: "column", gap: 8, gridColumn: "span 2", minWidth: 0 }}>
          {/* Floating 7-Tool CAD Strip */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6, flexWrap: "wrap" }}>
            {(
              [
                ["select", "选择", "Select"],
                ["marquee", "按SKU全选", "Select SKU"],
                ["move", "底面吸附", "Snap Floor"],
                ["rotate", "旋转 90°", "Rotate 90°"],
                ["measure", "双箱/离壁测量", "Measure Gap"],
                ["section", "剖切", "Section Cut"],
                ["focus", "聚焦复位", "Focus Reset"],
              ] as const
            ).map(([id, zh, en]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setActiveTool(id);
                  if (id === "marquee") selectSameSku();
                  if (id === "move") alignSelectedToFloor();
                  if (id === "rotate") rotateSelected90();
                  if (id === "focus") {
                    setSectionX(cL);
                    setSectionZ(cH);
                    setHiddenSkus({});
                    setCamYaw(0.58);
                    setCamPitch(0.42);
                    setCamZoom(1.0);
                  }
                }}
                style={{
                  padding: "4px 10px",
                  fontSize: 11,
                  borderRadius: 6,
                  border: activeTool === id ? "1px solid #38bdf8" : "1px solid #334155",
                  background: activeTool === id ? "rgba(56,189,248,0.2)" : "#1e293b",
                  color: activeTool === id ? "#38bdf8" : "#cbd5e1",
                  cursor: "pointer",
                }}
              >
                {tr(zh, en)}
              </button>
            ))}
          </div>

          {activeTool === "section" && (
            <div style={{ display: "flex", gap: 14, padding: "6px 10px", background: "#1e293b", borderRadius: 6, fontSize: 11, flexWrap: "wrap" }}>
              <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
                {tr("X 轴剖切", "Section X")}: {sectionX}mm
                <input type="range" min={200} max={cL} value={sectionX} onChange={(e) => setSectionX(Number(e.target.value))} />
              </label>
              <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
                {tr("Z 轴剖切", "Section Z")}: {sectionZ}mm
                <input type="range" min={200} max={cH} value={sectionZ} onChange={(e) => setSectionZ(Number(e.target.value))} />
              </label>
            </div>
          )}

          {activeTool === "measure" && wallClearances && selectedBox && (
            <div style={{ padding: "8px 10px", background: "#172554", border: "1px solid #1d4ed8", borderRadius: 6, fontSize: 11, color: "#bfdbfe", display: "flex", flexDirection: "column", gap: 4 }}>
              <div>
                {tr("选中箱离壁间隙", "Wall Clearances")} ({selectedBox.sku}):{" "}
                {tr("距尾门", "To Door")} <strong>{wallClearances.rearWall} mm</strong> ·{" "}
                {tr("距右侧壁", "To Side")} <strong>{wallClearances.rightWall} mm</strong> ·{" "}
                {tr("距柜顶", "To Ceiling")} <strong>{wallClearances.ceiling} mm</strong>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <span>{tr("两箱间隙测量目标：", "Second Box for Gap:")}</span>
                <select
                  aria-label={tr("选择第二测量箱", "Select second box")}
                  value={measureSecondId ?? ""}
                  onChange={(e) => setMeasureSecondId(e.target.value || null)}
                  style={{ background: "#0f172a", color: "#e2e8f0", border: "1px solid #3b82f6", borderRadius: 4, padding: "2px 6px", fontSize: 11 }}
                >
                  {placements.slice(0, 60).map((p, i) => (
                    <option key={p.id} value={p.id}>
                      #{i + 1} {p.sku} ({Math.round(p.x)},{Math.round(p.y)},{Math.round(p.z)})
                    </option>
                  ))}
                </select>
                {twoBoxGap && (
                  <strong style={{ color: "#e9d5ff" }}>
                    ΔX={twoBoxGap.dxMm}mm · ΔY={twoBoxGap.dyMm}mm · ΔZ={twoBoxGap.dzMm}mm · {tr("净距", "Clearance")} {twoBoxGap.euclideanMm} mm
                  </strong>
                )}
              </div>
            </div>
          )}

          {viewportMode === "single" && (
            <div style={{ minHeight: 330 }}>
              {renderIsoViewport(visiblePlacements, `${containerName} · ${tr("透视图 (拖拽旋转)", "Perspective (Drag)")}`)}
            </div>
          )}
          {viewportMode === "quad" && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 6 }}>
              {renderIsoViewport(visiblePlacements, tr("透视图 (拖拽旋转)", "Perspective (Drag)"), true)}
              {renderOrthoProjection("top", tr("俯视图 (Top X-Y)", "Top View (X-Y)"))}
              {renderOrthoProjection("side", tr("侧视图 (Side X-Z)", "Side View (X-Z)"))}
              {renderOrthoProjection("front", tr("主视图 (Front Y-Z)", "Front View (Y-Z)"))}
            </div>
          )}
          {viewportMode === "compare" && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 6 }}>
              {renderIsoViewport(visiblePlacements, tr("当前方案 (同步相机)", "Current Plan (Synced Cam)"), true, true)}
              {renderIsoViewport(
                comparisonResult ? comparisonResult.placements : visiblePlacements,
                comparisonResult
                  ? tr("对比方案 ({0} 箱 · 同步相机)", "Compare Plan ({0} · Synced)", [comparisonResult.metrics.loadedCount])
                  : tr("镜像对比视口 (同步相机)", "Mirror Compare (Synced Cam)"),
                true,
                false
              )}
            </div>
          )}
        </div>

        {/* Right Sidebar: Plan Summary, Batch Edit & Live Property Inspector */}
        <div style={{ background: "#0f172a", padding: 12, display: "flex", flexDirection: "column", gap: 12, minWidth: 0 }}>
          <div>
            <div style={{ fontSize: 12, fontWeight: 700, color: "#94a3b8", marginBottom: 6 }}>
              {tr("装载方案", "Loading Plan")}
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 4 }}>
              <span>{tr("空间利用率", "Space Utilization")}</span>
              <strong style={{ color: "#22c55e" }}>{utilPct}%</strong>
            </div>
            <div style={{ height: 6, background: "#1e293b", borderRadius: 99, overflow: "hidden", marginBottom: 8 }}>
              <div style={{ width: `${Math.min(100, utilPct)}%`, height: "100%", background: "#22c55e" }} />
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
              <span>{tr("装载箱数/套数", "Loaded Count")}</span>
              <strong>{placements.length}</strong>
            </div>
          </div>

          {/* Batch Operations Bar */}
          <div style={{ borderTop: "1px solid #1e293b", paddingTop: 10 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: "#94a3b8", marginBottom: 6 }}>
              {tr("批量编辑 ({0} 箱选中)", "Batch Edit ({0} selected)", [selectedIds.length])}
            </div>
            <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
              <button type="button" onClick={() => batchNudgeSelected("x", 50)} style={{ padding: "3px 6px", fontSize: 10, borderRadius: 4, border: "1px solid #334155", background: "#1e293b", color: "#e2e8f0", cursor: "pointer" }}>
                X +50
              </button>
              <button type="button" onClick={() => batchNudgeSelected("x", -50)} style={{ padding: "3px 6px", fontSize: 10, borderRadius: 4, border: "1px solid #334155", background: "#1e293b", color: "#e2e8f0", cursor: "pointer" }}>
                X −50
              </button>
              <button type="button" onClick={() => batchNudgeSelected("y", 50)} style={{ padding: "3px 6px", fontSize: 10, borderRadius: 4, border: "1px solid #334155", background: "#1e293b", color: "#e2e8f0", cursor: "pointer" }}>
                Y +50
              </button>
              <button type="button" onClick={batchArrayDuplicate} style={{ padding: "3px 6px", fontSize: 10, borderRadius: 4, border: "1px solid #334155", background: "#1e293b", color: "#38bdf8", cursor: "pointer" }}>
                {tr("阵列复制", "Array Dup")}
              </button>
              <button type="button" onClick={() => batchLockToggle(true)} style={{ padding: "3px 6px", fontSize: 10, borderRadius: 4, border: "1px solid #334155", background: "#1e293b", color: "#fbbf24", cursor: "pointer" }}>
                {tr("批量锁定", "Lock All")}
              </button>
              <button type="button" onClick={() => batchLockToggle(false)} style={{ padding: "3px 6px", fontSize: 10, borderRadius: 4, border: "1px solid #334155", background: "#1e293b", color: "#94a3b8", cursor: "pointer" }}>
                {tr("解锁", "Unlock")}
              </button>
            </div>
          </div>

          <div style={{ borderTop: "1px solid #1e293b", paddingTop: 10 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: "#94a3b8", marginBottom: 6 }}>
              {tr("选中对象", "Selected Object")}
            </div>
            {selectedBox ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 11 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <strong style={{ color: "#38bdf8" }}>{selectedBox.sku}</strong>
                  <label style={{ display: "flex", alignItems: "center", gap: 4 }}>
                    <input
                      type="checkbox"
                      checked={Boolean(lockedIds[selectedBox.id])}
                      onChange={(e) => setLockedIds((l) => ({ ...l, [selectedBox.id]: e.target.checked }))}
                    />
                    {tr("锁定", "Lock")}
                  </label>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                  {(
                    [
                      ["dx", "L (mm)"],
                      ["dy", "W (mm)"],
                      ["dz", "H (mm)"],
                      ["x", "X (mm)"],
                      ["y", "Y (mm)"],
                      ["z", "Z (mm)"],
                    ] as const
                  ).map(([field, label]) => (
                    <label key={field} style={{ display: "flex", flexDirection: "column", gap: 2, color: "#94a3b8" }}>
                      {label}
                      <input
                        type="number"
                        value={Math.round(selectedBox[field])}
                        disabled={Boolean(lockedIds[selectedBox.id])}
                        onChange={(e) => updateSelectedProp(field, Number(e.target.value))}
                        style={{
                          background: "#1e293b",
                          border: "1px solid #334155",
                          color: "#f8fafc",
                          borderRadius: 4,
                          padding: "3px 6px",
                          fontSize: 11,
                          width: "100%",
                        }}
                      />
                    </label>
                  ))}
                </div>
                <div style={{ color: "#94a3b8" }}>
                  {tr("单箱毛重", "Weight")}: <strong>{selectedBox.weight} kg</strong> · {tr("层号", "Layer")}:{" "}
                  <strong>L{selectedBox.layer}</strong>
                </div>
              </div>
            ) : (
              <div style={{ fontSize: 11, color: "#64748b" }}>
                {tr("点击画布或场景树中的任意货物以查看并实时联动编辑属性。", "Click any box in the viewport or scene tree to inspect & edit.")}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Animation Timeline Bar */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "8px 14px",
          background: "#0b1220",
          borderTop: "1px solid #1e293b",
          gap: 12,
          flexWrap: "wrap",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <button
            type="button"
            onClick={() => {
              if (!isPlaying && timelineStep >= totalSteps) setTimelineStep(1);
              setIsPlaying((p) => !p);
            }}
            style={{
              padding: "4px 10px",
              borderRadius: 6,
              border: "1px solid #334155",
              background: "#2563eb",
              color: "#fff",
              fontSize: 11,
              cursor: "pointer",
            }}
          >
            {isPlaying ? "⏸" : "▶"} {isPlaying ? tr("暂停", "Pause") : tr("播放", "Play")}
          </button>
          <select
            aria-label={tr("动画模式", "Animation Mode")}
            value={animMode}
            onChange={(e) => setAnimMode(e.target.value as StudioAnimMode)}
            style={{
              background: "#1e293b",
              color: "#e2e8f0",
              border: "1px solid #334155",
              borderRadius: 5,
              padding: "3px 6px",
              fontSize: 11,
            }}
          >
            <option value="box">{tr("按箱播放", "By Box")}</option>
            <option value="pallet">{tr("按托播放", "By Pallet")}</option>
            <option value="layer">{tr("按层播放", "By Layer")}</option>
            <option value="set">{tr("按套播放", "By Set")}</option>
          </select>
        </div>

        <div style={{ flex: 1, minWidth: 140, display: "flex", alignItems: "center", gap: 10 }}>
          <input
            type="range"
            min={0}
            max={Math.max(1, totalSteps)}
            value={timelineStep}
            onChange={(e) => setTimelineStep(Number(e.target.value))}
            style={{ flex: 1 }}
            aria-label={tr("装载进度条", "Loading timeline scrubber")}
          />
          <span style={{ fontSize: 12, fontFamily: "ui-monospace, monospace", color: "#cbd5e1" }}>
            {timelineStep} / {totalSteps}
          </span>
        </div>

        <span
          style={{
            fontSize: 11,
            fontWeight: 700,
            color: liveOracle.passed ? "#22c55e" : "#f87171",
            background: liveOracle.passed ? "rgba(34,197,94,0.12)" : "rgba(239,68,68,0.18)",
            border: liveOracle.passed ? "1px solid rgba(34,197,94,0.35)" : "1px solid rgba(239,68,68,0.45)",
            borderRadius: 99,
            padding: "3px 10px",
          }}
        >
          {liveOracle.passed
            ? `✓ ${tr("校验通过 (0 碰撞)", "Validation Passed (0 Collisions)")}`
            : `⚠ ${tr("碰撞 {0} / 越界 {1}", "Collisions {0} / OOB {1}", [liveOracle.collisions, liveOracle.oobCount])}`}
        </span>
      </div>
    </section>
  );
}
