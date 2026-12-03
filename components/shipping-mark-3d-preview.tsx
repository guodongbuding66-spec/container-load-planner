"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { markArtworkUrl, type MarkBoard, type MarkFace } from "../lib/packing/shipping-mark-artwork";
import { tr, useLanguage } from "./language";

const FACE_CAMERA_ANGLES: Record<MarkFace, { rx: number; ry: number; axis: string; zh: string; en: string }> = {
  front: { rx: -10, ry: -12, axis: "+W", zh: "正唛", en: "Front" },
  back: { rx: -10, ry: 168, axis: "−W", zh: "背面", en: "Back" },
  side: { rx: -10, ry: -102, axis: "+L", zh: "右侧唛", en: "Right Side" },
  oppositeSide: { rx: -10, ry: 78, axis: "−L", zh: "左侧(另一侧)", en: "Left (Opposite)" },
  top: { rx: -82, ry: -12, axis: "+H", zh: "顶面", en: "Top" },
  bottom: { rx: 82, ry: -12, axis: "−H", zh: "底面", en: "Bottom" },
};

const DRAG_THRESHOLD_PX = 5;

function facePhysicalDimsMm(
  face: MarkFace,
  dims: { length: number; width: number; height: number },
): { wMm: number; hMm: number } {
  switch (face) {
    case "front":
    case "back":
      return { wMm: dims.length, hMm: dims.height };
    case "side":
    case "oppositeSide":
      return { wMm: dims.width, hMm: dims.height };
    case "top":
    case "bottom":
      return { wMm: dims.length, hMm: dims.width };
  }
}

export function ShippingMark3DPreview({
  boards,
  activeFace,
  productDims,
  onSelectFace,
}: {
  boards: Record<MarkFace, MarkBoard>;
  activeFace: MarkFace;
  productDims: { length: number; width: number; height: number; sku: string };
  onSelectFace: (face: MarkFace) => void;
}) {
  useLanguage();
  const [rot, setRot] = useState(() => ({
    rx: FACE_CAMERA_ANGLES[activeFace].rx,
    ry: FACE_CAMERA_ANGLES[activeFace].ry,
  }));
  const [zoom, setZoom] = useState(1);
  const [viewport, setViewport] = useState({width:420,height:320});
  const [expanded, setExpanded] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(() => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  const [prevActiveFace, setPrevActiveFace] = useState(activeFace);
  if (prevActiveFace !== activeFace) {
    setPrevActiveFace(activeFace);
    const target = FACE_CAMERA_ANGLES[activeFace];
    setRot({ rx: target.rx, ry: target.ry });
  }

  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragging = useRef<{
    pointerId: number;
    x: number;
    y: number;
    rx: number;
    ry: number;
    moved: boolean;
    captured: boolean;
  } | null>(null);
  useEffect(()=>{
    const stage=stageRef.current;
    if(!stage)return;
    const observer=new ResizeObserver(([entry])=>{
      setViewport({width:entry.contentRect.width,height:entry.contentRect.height});
    });
    observer.observe(stage);
    return ()=>observer.disconnect();
  },[]);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const clearDrag = useCallback(() => {
    const d = dragging.current;
    if (d && d.captured && stageRef.current) {
      try {
        if (stageRef.current.hasPointerCapture(d.pointerId)) {
          stageRef.current.releasePointerCapture(d.pointerId);
        }
      } catch {
        // ignore release error if pointer already ended
      }
    }
    dragging.current = null;
    setIsDragging(false);
  }, []);

  // Clean up drag state if window loses focus
  useEffect(() => {
    const onBlur = () => clearDrag();
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("blur", onBlur);
      clearDrag();
    };
  }, [clearDrag]);



  const urls = useMemo(
    () => ({
      front: markArtworkUrl(boards.front),
      back: markArtworkUrl(boards.back),
      side: markArtworkUrl(boards.side),
      oppositeSide: markArtworkUrl(boards.oppositeSide),
      top: markArtworkUrl(boards.top),
      bottom: markArtworkUrl(boards.bottom),
    }),
    [boards],
  );

  // True proportional L/W/H projection without distorting thin cartons (user zoom scales uniformly)
  const safeL = Math.max(1, productDims.length);
  const safeW = Math.max(1, productDims.width);
  const safeH = Math.max(1, productDims.height);
  const maxDim = Math.max(safeL, safeW, safeH);
  const baseScale = Math.max(96,Math.min(viewport.width*.65,viewport.height*.65)) * zoom / maxDim;
  const W = Math.max(2, safeL * baseScale); // front width = L
  const H = Math.max(2, safeH * baseScale); // height = H
  const D = Math.max(2, safeW * baseScale); // depth = W

  const faceStyle = (face: MarkFace, transform: string, w: number, h: number): React.CSSProperties => {
    const active = activeFace === face;
    return {
      position: "absolute",
      left: "50%",
      top: "50%",
      width: w,
      height: h,
      marginLeft: -w / 2,
      marginTop: -h / 2,
      transform,
      background: "#d6b084",
      border: active ? "2px solid #14b8a6" : "1px solid #8c6239",
      boxShadow: active ? "inset 0 0 0 2px rgba(20,184,166,0.45)" : "inset 0 0 12px rgba(0,0,0,0.12)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      overflow: "hidden",
      cursor: "pointer",
      backfaceVisibility: "hidden",
      userSelect: "none",
    };
  };

  const renderFaceContent = (face: MarkFace) => {
    const board = boards[face];
    const hasArt = board.elements.length > 0;
    const info = FACE_CAMERA_ANGLES[face];
    const { wMm, hMm } = facePhysicalDimsMm(face, { length: safeL, width: safeW, height: safeH });

    // Scale mark artwork proportionally to physical millimeter size relative to the face
    const rawWRatio = board.width / Math.max(1, wMm);
    const rawHRatio = board.height / Math.max(1, hMm);
    const fitScale = Math.min(1, 1 / Math.max(1, rawWRatio, rawHRatio));
    const widthPct = Math.max(1, Math.min(100, rawWRatio * fitScale * 100));
    const heightPct = Math.max(1, Math.min(100, rawHRatio * fitScale * 100));

    return (
      <>
        {hasArt ? (
          <img
            src={urls[face]}
            alt={`${tr(info.zh, info.en)} (${board.width}×${board.height} mm)`}
            draggable={false}
            style={{
              width: `${widthPct.toFixed(2)}%`,
              height: `${heightPct.toFixed(2)}%`,
              objectFit: "fill",
              pointerEvents: "none",
            }}
          />
        ) : (
          <div style={{ textAlign: "center", color: "#451a03", fontSize: 10, fontWeight: 700, padding: 2, pointerEvents: "none", lineHeight: 1.15 }}>
            <div>{productDims.sku.slice(0, 14)}</div>
            <div style={{ opacity: 0.7 }}>{tr(info.zh, info.en)} ({info.axis})</div>
          </div>
        )}
        <span
          style={{
            position: "absolute",
            top: 2,
            left: 3,
            fontSize: 9,
            fontWeight: 800,
            padding: "1px 4px",
            borderRadius: 3,
            background: activeFace === face ? "#0f766e" : "rgba(15,23,42,0.7)",
            color: "#ffffff",
            pointerEvents: "none",
          }}
        >
          {info.axis}
        </span>
      </>
    );
  };

  const handleFaceActivate = (face: MarkFace) => {
    if (dragging.current?.moved) return;
    onSelectFace(face);
  };

  const activeInfo = FACE_CAMERA_ANGLES[activeFace];

  return (
    <section
      className="mark-3d-preview"
      data-expanded={expanded}
      aria-label={tr("实时三维六面箱体预览", "Live 3D six-face carton preview")}
      style={{
        border: "1px solid var(--line, #cbd5e1)",
        borderRadius: 10,
        padding: 10,
        background: "var(--bg-surface)",
        color: "var(--text-primary)",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12, marginBottom: 6, gap: 6, flexWrap: "wrap" }}>
        <strong style={{ color: "var(--brand-primary)" }}>
          {tr("3D 实时联动预览", "Live 3D Preview")} · {tr(activeInfo.zh, activeInfo.en)} ({activeInfo.axis})
        </strong>
        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
          <button
            type="button"
            aria-label={tr("缩小预览", "Zoom out preview")}
            onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
            style={{ padding: "1px 6px", fontSize: 11, borderRadius: 4, border: "1px solid #334155", background: "#1e293b", color: "#fff", cursor: "pointer" }}
          >
            −
          </button>
          <span style={{ fontSize: 11, color: "var(--text-secondary)", minWidth: 34, textAlign: "center" }}>{Math.round(zoom * 100)}%</span>
          <button
            type="button"
            aria-label={tr("放大预览", "Zoom in preview")}
            onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))}
            style={{ padding: "1px 6px", fontSize: 11, borderRadius: 4, border: "1px solid #334155", background: "#1e293b", color: "#fff", cursor: "pointer" }}
          >
            +
          </button>
          <button
            type="button"
            aria-label={tr("适配三维视图", "Fit 3D view")}
            onClick={() => {setZoom(1);setRot({rx:activeInfo.rx,ry:activeInfo.ry});}}
            style={{ padding: "1px 6px", fontSize: 10, borderRadius: 4, border: "1px solid #334155", background: "#1e293b", color: "#94a3b8", cursor: "pointer" }}
          >
            {tr("适配","Fit")}
          </button>
          <button type="button" className="button small mark-expand-preview" aria-pressed={expanded} onClick={()=>setExpanded(value=>!value)}>
            {expanded?tr("返回编辑","Return to editing"):tr("展开预览","Expand preview")}
          </button>
        </div>
      </div>

      {/* Interactive 3D Box Stage — captures pointer only after drag threshold so face clicks are never swallowed */}
      <div
        ref={stageRef}
        className="mark-3d-stage"
        role="region"
        tabIndex={0}
        aria-label={tr("三维箱体旋转画布，可用方向键旋转", "3D carton orbit stage, use arrow keys to rotate")}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") {
            e.preventDefault();
            setRot((r) => ({ ...r, ry: r.ry - 15 }));
          } else if (e.key === "ArrowRight") {
            e.preventDefault();
            setRot((r) => ({ ...r, ry: r.ry + 15 }));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setRot((r) => ({ ...r, rx: Math.max(-89, r.rx - 15) }));
          } else if (e.key === "ArrowDown") {
            e.preventDefault();
            setRot((r) => ({ ...r, rx: Math.min(89, r.rx + 15) }));
          }
        }}
        onPointerDown={(e) => {
          if (e.button !== 0 && e.pointerType === "mouse") return;
          dragging.current = {
            pointerId: e.pointerId,
            x: e.clientX,
            y: e.clientY,
            rx: rot.rx,
            ry: rot.ry,
            moved: false,
            captured: false,
          };
        }}
        onPointerMove={(e) => {
          const d = dragging.current;
          if (!d || d.pointerId !== e.pointerId) return;
          const dx = e.clientX - d.x;
          const dy = e.clientY - d.y;
          if (!d.moved && Math.hypot(dx, dy) > DRAG_THRESHOLD_PX) {
            d.moved = true;
            setIsDragging(true);
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
              d.captured = true;
            } catch {
              // ignore if capture unavailable
            }
          }
          if (d.moved) {
            setRot({
              rx: Math.max(-89, Math.min(89, d.rx - dy * 0.55)),
              ry: d.ry + dx * 0.65,
            });
          }
        }}
        onPointerUp={() => {
          const wasMoved = dragging.current?.moved ?? false;
          clearDrag();
          if (wasMoved) {
            // Briefly suppress synthetic click after a drag gesture
            dragging.current = { pointerId: -1, x: 0, y: 0, rx: 0, ry: 0, moved: true, captured: false };
            setTimeout(() => {
              if (dragging.current?.pointerId === -1) dragging.current = null;
            }, 0);
          }
        }}
        onPointerCancel={clearDrag}
        onLostPointerCapture={clearDrag}
        style={{
          perspective: 960,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          cursor: isDragging ? "grabbing" : "grab",
          touchAction: "none",
          background: "radial-gradient(circle at 50% 45%, #ffffff 0%, #e7f0f2 100%)",
          borderRadius: 8,
          overflow: "hidden",
        }}
      >
        <div
          style={{
            position: "relative",
            width: 0,
            height: 0,
            transformStyle: "preserve-3d",
            transform: `rotateX(${rot.rx}deg) rotateY(${rot.ry}deg)`,
            transition: isDragging || reducedMotion ? "none" : "transform 360ms cubic-bezier(0.22, 1, 0.36, 1)",
          }}
        >
          {(
            [
              { face: "front" as MarkFace, transform: `translateZ(${D / 2}px)`, w: W, h: H },
              { face: "back" as MarkFace, transform: `rotateY(180deg) translateZ(${D / 2}px)`, w: W, h: H },
              { face: "side" as MarkFace, transform: `rotateY(90deg) translateZ(${W / 2}px)`, w: D, h: H },
              { face: "oppositeSide" as MarkFace, transform: `rotateY(-90deg) translateZ(${W / 2}px)`, w: D, h: H },
              { face: "top" as MarkFace, transform: `rotateX(90deg) translateZ(${H / 2}px)`, w: W, h: D },
              { face: "bottom" as MarkFace, transform: `rotateX(-90deg) translateZ(${H / 2}px)`, w: W, h: D },
            ] as const
          ).map(({ face, transform, w, h }) => {
            const info = FACE_CAMERA_ANGLES[face];
            return (
              <div
                key={face}
                role="button"
                tabIndex={0}
                aria-label={`${tr(info.zh, info.en)} (${info.axis})`}
                aria-pressed={activeFace === face}
                style={faceStyle(face, transform, w, h)}
                onClick={() => handleFaceActivate(face)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    e.stopPropagation();
                    onSelectFace(face);
                  }
                }}
              >
                {renderFaceContent(face)}
              </div>
            );
          })}
        </div>
      </div>

      {/* 2D Unfolded Carton Net Orientation Map */}
      <div className="mark-3d-face-net">
        <div className="mark-3d-net-caption">
          <span>{tr("箱体展开方位图（点击任意面定位 3D）", "Unfolded Box Net (Click any face)")}</span>
          <span>
            {safeL}×{safeW}×{safeH} mm
          </span>
        </div>
        <div className="mark-3d-net-grid">
          <div />
          <button
            type="button"
            aria-pressed={activeFace === "top"}
            onClick={() => onSelectFace("top")}
            style={{
              padding: "3px 4px",
              borderRadius: 4,
              border: activeFace === "top" ? "1.5px solid #2dd4bf" : "1px solid #334155",
              background: activeFace === "top" ? "#0f766e" : "#1e293b",
              color: "#fff",
              cursor: "pointer",
            }}
          >
            {tr("顶 +H", "Top")}
          </button>
          <div />
          <div />

          {(["oppositeSide", "front", "side", "back"] as MarkFace[]).map((f) => {
            const info = FACE_CAMERA_ANGLES[f];
            const active = activeFace === f;
            return (
              <button
                key={f}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectFace(f)}
                style={{
                  padding: "4px 3px",
                  borderRadius: 4,
                  border: active ? "1.5px solid #2dd4bf" : "1px solid #334155",
                  background: active ? "#0f766e" : "#1e293b",
                  color: "#fff",
                  cursor: "pointer",
                  fontWeight: active ? 700 : 500,
                }}
              >
                {tr(info.zh, info.en)} {info.axis}
              </button>
            );
          })}

          <div />
          <button
            type="button"
            aria-pressed={activeFace === "bottom"}
            onClick={() => onSelectFace("bottom")}
            style={{
              padding: "3px 4px",
              borderRadius: 4,
              border: activeFace === "bottom" ? "1.5px solid #2dd4bf" : "1px solid #334155",
              background: activeFace === "bottom" ? "#0f766e" : "#1e293b",
              color: "#fff",
              cursor: "pointer",
            }}
          >
            {tr("底 −H", "Bottom")}
          </button>
          <div />
          <div />
        </div>
      </div>
    </section>
  );
}
