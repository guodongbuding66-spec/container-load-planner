"use client";
import { useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import { useThree } from "@react-three/fiber";
import { Html, TransformControls } from "@react-three/drei";
import * as THREE from "three";
import type { PlacedBox } from "../lib/packing/types";
import { selectionBounds } from "../lib/packing/plan-edit";
import type { PlanEditor } from "./use-plan-editor";
import { tr } from "./language";

export function SceneEditHandles({
  editor,
  boxes,
  scale,
  offset,
  onDragging,
}: {
  editor: PlanEditor;
  boxes: PlacedBox[];
  scale: number;
  offset: THREE.Vector3;
  onDragging: (v: boolean) => void;
}) {
  const { gl, camera, size } = useThree();
  const anchor = useMemo(() => new THREE.Object3D(), []);
  const start = useRef<THREE.Vector3 | null>(null);
  const rafRef = useRef<number | null>(null);
  const editorRef = useRef(editor);
  const onDraggingRef = useRef(onDragging);
  useEffect(() => {
    editorRef.current = editor;
    onDraggingRef.current = onDragging;
  });

  const bounds = useMemo(() => editor.bounds ?? selectionBounds(editor.selected ?? []), [editor.bounds, editor.selected]);
  const controls = useRef<ComponentRef<typeof TransformControls>>(null);
  const [generation, setGeneration] = useState(0);
  const [rect, setRect] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const selectionKey = (editor.ids ?? []).join(",");
  const planRef = editor.plan;

  // Sync anchor to selection bounds when not actively dragging
  useEffect(() => {
    if (bounds && !start.current) {
      anchor.position.set(
        (bounds.x + bounds.dx / 2) * scale + offset.x,
        (bounds.z + bounds.dz / 2) * scale + offset.y,
        (bounds.y + bounds.dy / 2) * scale + offset.z,
      );
    }
  }, [anchor, bounds, scale, offset]);

  // Cancel active drag ONLY if plan or selection identity changes externally
  const prevDragContext = useRef<{ plan: PlanEditor["plan"]; sel: string }>({ plan: planRef, sel: selectionKey });
  useEffect(() => {
    const prev = prevDragContext.current;
    prevDragContext.current = { plan: planRef, sel: selectionKey };
    if ((prev.plan !== planRef || prev.sel !== selectionKey) && start.current) {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      anchor.position.copy(start.current);
      start.current = null;
      editorRef.current.setDragPreview?.(null);
      controls.current?.reset();
      setGeneration((n) => n + 1);
      onDraggingRef.current(false);
    }
  }, [anchor, planRef, selectionKey]);

  // Pointer cancel / Escape / blur atomic restore — stable lifecycle (never torn down on preview re-renders)
  useEffect(() => {
    const cancel = () => {
      if (!start.current) return;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      anchor.position.copy(start.current);
      start.current = null;
      editorRef.current.setDragPreview?.(null);
      controls.current?.reset();
      setGeneration((n) => n + 1);
      onDraggingRef.current(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && start.current) {
        e.preventDefault();
        e.stopPropagation();
        cancel();
      }
    };
    const canvas = gl?.domElement;
    canvas?.addEventListener?.("pointercancel", cancel);
    if (typeof window !== "undefined") {
      window.addEventListener("keydown", onKeyDown, true);
      window.addEventListener("blur", cancel);
    }
    return () => {
      canvas?.removeEventListener?.("pointercancel", cancel);
      if (typeof window !== "undefined") {
        window.removeEventListener("keydown", onKeyDown, true);
        window.removeEventListener("blur", cancel);
      }
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (start.current) {
        anchor.position.copy(start.current);
        start.current = null;
        editorRef.current.setDragPreview?.(null);
        onDraggingRef.current(false);
      }
    };
  }, [gl, anchor]);

  const anchorObject = useMemo(() => ({ current: anchor }), [anchor]);

  // Marquee rectangle selection
  useEffect(() => {
    if (!editor.rectangle) return;
    const canvas = gl.domElement;
    let begin: { x: number; y: number; add: boolean } | null = null;
    const down = (e: PointerEvent) => {
      if (e.button !== 0) return;
      const r = canvas.getBoundingClientRect();
      begin = { x: e.clientX - r.left, y: e.clientY - r.top, add: e.shiftKey };
      canvas.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (!begin) return;
      const r = canvas.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      setRect({ x: Math.min(x, begin.x), y: Math.min(y, begin.y), w: Math.abs(x - begin.x), h: Math.abs(y - begin.y) });
    };
    const up = (e: PointerEvent) => {
      if (!begin) return;
      const r = canvas.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      const loX = Math.min(x, begin.x);
      const hiX = Math.max(x, begin.x);
      const loY = Math.min(y, begin.y);
      const hiY = Math.max(y, begin.y);
      const ids = boxes
        .filter((b) => {
          const p = new THREE.Vector3(
            (b.x + b.dx / 2) * scale + offset.x,
            (b.z + b.dz / 2) * scale + offset.y,
            (b.y + b.dy / 2) * scale + offset.z,
          ).project(camera);
          const px = ((p.x + 1) * size.width) / 2;
          const py = ((1 - p.y) * size.height) / 2;
          return p.z >= -1 && p.z <= 1 && px >= loX && px <= hiX && py >= loY && py <= hiY;
        })
        .map((b) => b.id);
      editorRef.current.selectMany(ids, begin.add);
      begin = null;
      setRect(null);
    };
    const cancel = () => {
      begin = null;
      setRect(null);
    };
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", cancel);
    return () => {
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", cancel);
    };
  }, [editor.rectangle, boxes, gl, camera, size, scale, offset]);

  const previewDelta = editor.previewDelta;
  const previewValid = !editor.previewDiagnostic || editor.previewDiagnostic.type === "none";
  const previewColor = previewValid ? "#10b981" : "#ef4444";

  const originEdgeGeo = useMemo(() => {
    if (!bounds) return null;
    const box = new THREE.BoxGeometry(bounds.dx * scale, bounds.dz * scale, bounds.dy * scale);
    const edges = new THREE.EdgesGeometry(box);
    box.dispose();
    return edges;
  }, [bounds, scale]);

  useEffect(() => {
    return () => {
      originEdgeGeo?.dispose();
    };
  }, [originEdgeGeo]);

  return (
    <>
      <primitive object={anchor} />
      {rect && (
        <Html fullscreen style={{ pointerEvents: "none" }}>
          <div className="scene-marquee" style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h }} />
        </Html>
      )}

      {/* Real-entity drag feedback: ContainerModel translates actual cartons/pallets/crates/labels live;
          here we draw a subtle origin reference outline, a live validity frame around the moving entity,
          and the coordinate / snap / conflict HUD without duplicating solid geometry. */}
      {bounds && previewDelta && originEdgeGeo && (
        <group>
          {/* Subtle wireframe reference at original start position (no duplicate solid entity) */}
          <lineSegments
            geometry={originEdgeGeo}
            position={[
              (bounds.x + bounds.dx / 2) * scale + offset.x,
              (bounds.z + bounds.dz / 2) * scale + offset.y,
              (bounds.y + bounds.dy / 2) * scale + offset.z,
            ]}
          >
            <lineBasicMaterial color="#64748b" transparent opacity={0.45} />
          </lineSegments>

          {/* Validity highlight outline around the live-translated entity */}
          <lineSegments
            geometry={originEdgeGeo}
            position={[
              (bounds.x + previewDelta.x + bounds.dx / 2) * scale + offset.x,
              (bounds.z + previewDelta.z + bounds.dz / 2) * scale + offset.y,
              (bounds.y + previewDelta.y + bounds.dy / 2) * scale + offset.z,
            ]}
          >
            <lineBasicMaterial color={previewColor} transparent opacity={0.95} />
          </lineSegments>

          {/* Live coordinate & conflict HUD */}
          <Html
            position={[
              (bounds.x + previewDelta.x + bounds.dx / 2) * scale + offset.x,
              (bounds.z + previewDelta.z + bounds.dz) * scale + offset.y + 0.14,
              (bounds.y + previewDelta.y + bounds.dy / 2) * scale + offset.z,
            ]}
            center
            style={{ pointerEvents: "none" }}
          >
            <div
              data-testid="cad-drag-hud"
              style={{
                background: previewValid ? "rgba(6, 78, 59, 0.92)" : "rgba(127, 29, 29, 0.94)",
                color: "#fff",
                padding: "4px 9px",
                borderRadius: 6,
                fontSize: 11,
                fontWeight: 600,
                whiteSpace: "nowrap",
                boxShadow: "0 4px 14px rgba(0,0,0,0.35)",
                border: `1px solid ${previewColor}`,
              }}
            >
              <div>
                X {Math.round(bounds.x + previewDelta.x)} · Y {Math.round(bounds.y + previewDelta.y)} · Z{" "}
                {Math.round(bounds.z + previewDelta.z)} mm
              </div>
              <div style={{ fontSize: 10, opacity: 0.9 }}>
                {previewValid
                  ? editor.previewSnaps.length > 0
                    ? `${tr("吸附", "Snap")}: ${editor.previewSnaps.map((s) => `${s.axis.toUpperCase()}→${s.source}`).join(", ")}`
                    : tr("合法位置 · 松开提交", "Valid · release to commit")
                  : tr(editor.previewDiagnostic?.messageZh ?? "非法位置", editor.previewDiagnostic?.messageEn ?? "Invalid position")}
              </div>
            </div>
          </Html>
        </group>
      )}

      {bounds && !editor.rectangle && (
        <TransformControls
          key={generation}
          ref={controls}
          object={anchorObject}
          mode="translate"
          size={0.85}
          translationSnap={editor.grid > 0 ? editor.grid * scale : undefined}
          onMouseDown={() => {
            start.current = anchor.position.clone();
            onDraggingRef.current(true);
          }}
          onObjectChange={() => {
            if (!start.current) return;
            const p = start.current;
            const d = anchor.position.clone().sub(p);
            const rawDelta = { x: d.x / scale, y: d.z / scale, z: d.y / scale };
            if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
            rafRef.current = requestAnimationFrame(() => {
              rafRef.current = null;
              if (start.current) {
                editorRef.current.setDragPreview?.(rawDelta);
              }
            });
          }}
          onMouseUp={() => {
            if (rafRef.current !== null) {
              cancelAnimationFrame(rafRef.current);
              rafRef.current = null;
            }
            const p = start.current;
            start.current = null;
            onDraggingRef.current(false);
            if (p) {
              const d = anchor.position.clone().sub(p);
              const rawDelta = { x: d.x / scale, y: d.z / scale, z: d.y / scale };
              editorRef.current.setDragPreview?.(null);
              if (Math.abs(rawDelta.x) > 0.1 || Math.abs(rawDelta.y) > 0.1 || Math.abs(rawDelta.z) > 0.1) {
                editorRef.current.move(rawDelta);
              }
              anchor.position.copy(p);
            }
          }}
        />
      )}
    </>
  );
}
