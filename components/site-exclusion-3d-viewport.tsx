"use client";
import { scenePointerEvents } from "./scene-pointer-events";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useThree, type ThreeEvent } from "@react-three/fiber";
import { Line, OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { useWizardCanvasActivity } from "./wizard-canvas-activity";
import type { ContainerSpec } from "../lib/packing/types";
import { snapSiteRegionAxis, type SiteExclusion } from "../lib/packing/site-exclusions";
import {displayContainer,displayZone} from "../lib/packing/display-examples";
import { tr, useLanguage } from "./language";
import { useDisplayMeasures } from "./workbench-units";
import { SceneDimensions } from "./scene-dimensions";
import { useTransportAppearance } from "./transport-appearance";
import { calculateCameraDirectionFit } from "../lib/packing/camera-fit";

const SCALE = 0.001; // 1000 mm = 1 world unit (meter)

type DragMode =
  | "move-xy"
  | "move-x"
  | "move-y"
  | "move-z"
  | "resize-x"
  | "resize-y"
  | "resize-z";

interface ActiveDrag {
  id: string;
  mode: DragMode;
  plane: THREE.Plane;
  startHit: THREE.Vector3;
  orig: SiteExclusion;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function snapSize(val: number, minVal: number, maxVal: number, step: number): number {
  const snapped = step > 0 ? Math.round(val / step) * step : Math.round(val);
  return clamp(snapped, minVal, Math.max(minVal, maxVal));
}

function ExclusionMesh({
  zone,
  selected,
  onSelect,
  onStartDrag,
}: {
  zone: SiteExclusion;
  selected: boolean;
  onSelect: () => void;
  onStartDrag: (e: ThreeEvent<PointerEvent>, mode: DragMode, zone: SiteExclusion) => void;
}) {
  const sx = Math.max(0.01, zone.dx * SCALE);
  const sy = Math.max(0.01, zone.dz * SCALE); // Three Y = Cargo Z (height)
  const sz = Math.max(0.01, zone.dy * SCALE); // Three Z = Cargo Y (width)
  const cx = (zone.x + zone.dx / 2) * SCALE;
  const cy = (zone.z + zone.dz / 2) * SCALE;
  const cz = (zone.y + zone.dy / 2) * SCALE;

  const baseColor = zone.accessory?.support
    ? "#0f766e"
    : zone.accessory
      ? "#0284c7"
      : zone.kind === "obstacle"
        ? "#d97706"
        : "#7c3aed";
  const opacity = selected ? 0.82 : 0.56;
  const shape = zone.shape ?? "box";
  const editable = !zone.locked;

  const wedgeGeo = useMemo(() => {
    if (shape !== "wedge") return null;
    const s = new THREE.Shape();
    s.moveTo(-sx / 2, -sy / 2);
    s.lineTo(sx / 2, -sy / 2);
    s.lineTo(-sx / 2, sy / 2);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: sz, bevelEnabled: false });
    g.translate(0, 0, -sz / 2);
    return g;
  }, [shape, sx, sy, sz]);

  const handlePointerDown = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    onSelect();
    if (editable) {
      onStartDrag(e, "move-xy", zone);
    }
  };

  const gizmoLen = Math.min(0.42, Math.max(0.18, Math.max(sx, sy, sz) * 0.45));

  return (
    <group position={[cx, cy, cz]}>
      {shape === "cylinder" ? (
        <mesh scale={[sx / 2, 1, sz / 2]} onPointerDown={handlePointerDown}>
          <cylinderGeometry args={[1, 1, sy, 28]} />
          <meshStandardMaterial color={baseColor} transparent opacity={opacity} roughness={0.45} />
        </mesh>
      ) : shape === "wedge" && wedgeGeo ? (
        <mesh geometry={wedgeGeo} onPointerDown={handlePointerDown}>
          <meshStandardMaterial color={baseColor} transparent opacity={opacity} roughness={0.45} />
        </mesh>
      ) : shape === "l-shape" ? (
        <group onPointerDown={handlePointerDown}>
          <mesh position={[-sx * 0.25, 0, 0]}>
            <boxGeometry args={[sx * 0.5, sy, sz]} />
            <meshStandardMaterial color={baseColor} transparent opacity={opacity} roughness={0.45} />
          </mesh>
          <mesh position={[sx * 0.25, 0, -sz * 0.25]}>
            <boxGeometry args={[sx * 0.5, sy, sz * 0.5]} />
            <meshStandardMaterial color={baseColor} transparent opacity={opacity} roughness={0.45} />
          </mesh>
        </group>
      ) : shape === "u-shape" ? (
        <group onPointerDown={handlePointerDown}>
          <mesh position={[-sx * 0.34, 0, 0]}>
            <boxGeometry args={[sx * 0.32, sy, sz]} />
            <meshStandardMaterial color={baseColor} transparent opacity={opacity} roughness={0.45} />
          </mesh>
          <mesh position={[sx * 0.34, 0, 0]}>
            <boxGeometry args={[sx * 0.32, sy, sz]} />
            <meshStandardMaterial color={baseColor} transparent opacity={opacity} roughness={0.45} />
          </mesh>
          <mesh position={[0, 0, -sz * 0.34]}>
            <boxGeometry args={[sx * 0.36, sy, sz * 0.32]} />
            <meshStandardMaterial color={baseColor} transparent opacity={opacity} roughness={0.45} />
          </mesh>
        </group>
      ) : (
        <mesh onPointerDown={handlePointerDown}>
          <boxGeometry args={[sx, sy, sz]} />
          <meshStandardMaterial color={baseColor} transparent opacity={opacity} roughness={0.45} />
        </mesh>
      )}

      {/* Conservative AABB wireframe highlight when selected or non-rectangular */}
      {(selected || shape !== "box") && (
        <lineSegments>
          <edgesGeometry args={[new THREE.BoxGeometry(sx, sy, sz)]} />
          <lineBasicMaterial color={selected ? "#ffffff" : "#f59e0b"} />
        </lineSegments>
      )}

      {/* CF-210: World-axis RGB XYZ Translation Gizmo + 3-Axis Resize Handles (supports zones & accessories) */}
      {selected && editable && (
        <group>
          {/* +X Move Arrow (Red) */}
          <group
            position={[sx / 2 + 0.08, 0, 0]}
            onPointerDown={(e) => {
              e.stopPropagation();
              onStartDrag(e, "move-x", zone);
            }}
          >
            <mesh position={[gizmoLen / 2, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
              <cylinderGeometry args={[0.016, 0.016, gizmoLen, 8]} />
              <meshStandardMaterial color="#ef4444" emissive="#b91c1c" emissiveIntensity={0.4} />
            </mesh>
            <mesh position={[gizmoLen, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
              <coneGeometry args={[0.048, 0.11, 10]} />
              <meshStandardMaterial color="#ef4444" emissive="#dc2626" emissiveIntensity={0.5} />
            </mesh>
          </group>

          {/* +Y Cargo (Three +Z) Move Arrow (Green) */}
          <group
            position={[0, 0, sz / 2 + 0.08]}
            onPointerDown={(e) => {
              e.stopPropagation();
              onStartDrag(e, "move-y", zone);
            }}
          >
            <mesh position={[0, 0, gizmoLen / 2]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.016, 0.016, gizmoLen, 8]} />
              <meshStandardMaterial color="#22c55e" emissive="#15803d" emissiveIntensity={0.4} />
            </mesh>
            <mesh position={[0, 0, gizmoLen]} rotation={[Math.PI / 2, 0, 0]}>
              <coneGeometry args={[0.048, 0.11, 10]} />
              <meshStandardMaterial color="#22c55e" emissive="#16a34a" emissiveIntensity={0.5} />
            </mesh>
          </group>

          {/* +Z Cargo (Three +Y) Vertical Move Arrow (Blue) */}
          {!zone.accessory?.support && (
            <group
              position={[0, sy / 2 + 0.08, 0]}
              onPointerDown={(e) => {
                e.stopPropagation();
                onStartDrag(e, "move-z", zone);
              }}
            >
              <mesh position={[0, gizmoLen / 2, 0]}>
                <cylinderGeometry args={[0.016, 0.016, gizmoLen, 8]} />
                <meshStandardMaterial color="#38bdf8" emissive="#0284c7" emissiveIntensity={0.45} />
              </mesh>
              <mesh position={[0, gizmoLen, 0]}>
                <coneGeometry args={[0.048, 0.11, 10]} />
                <meshStandardMaterial color="#38bdf8" emissive="#0ea5e9" emissiveIntensity={0.55} />
              </mesh>
            </group>
          )}

          {/* 3-Axis Resize Cubes on +X / +Y / +Z faces */}
          <mesh
            position={[sx / 2 + 0.025, -sy / 2 + 0.06, 0]}
            onPointerDown={(e) => {
              e.stopPropagation();
              onStartDrag(e, "resize-x", zone);
            }}
          >
            <boxGeometry args={[0.065, 0.065, 0.065]} />
            <meshStandardMaterial color="#fca5a5" emissive="#ef4444" emissiveIntensity={0.35} />
          </mesh>
          <mesh
            position={[0, -sy / 2 + 0.06, sz / 2 + 0.025]}
            onPointerDown={(e) => {
              e.stopPropagation();
              onStartDrag(e, "resize-y", zone);
            }}
          >
            <boxGeometry args={[0.065, 0.065, 0.065]} />
            <meshStandardMaterial color="#86efac" emissive="#22c55e" emissiveIntensity={0.35} />
          </mesh>
          <mesh
            position={[sx * 0.25, sy / 2 + 0.035, 0]}
            onPointerDown={(e) => {
              e.stopPropagation();
              onStartDrag(e, "resize-z", zone);
            }}
          >
            <boxGeometry args={[0.065, 0.065, 0.065]} />
            <meshStandardMaterial color="#7dd3fc" emissive="#0284c7" emissiveIntensity={0.45} />
          </mesh>
        </group>
      )}


    </group>
  );
}

function ContainerShell({ container }: { container: ContainerSpec }) {
  const L = container.length * SCALE;
  const W = container.width * SCALE;
  const H = container.height * SCALE;

  return (
    <group>
      <mesh position={[L / 2, -0.02, W / 2]} receiveShadow>
        <boxGeometry args={[L, 0.04, W]} />
        <meshStandardMaterial color="#8c6d46" roughness={0.85} />
      </mesh>
      <mesh position={[L / 2, H / 2, W / 2]}>
        <boxGeometry args={[L, H, W]} />
        <meshStandardMaterial color="#334155" transparent opacity={0.1} side={THREE.BackSide} depthWrite={false} />
      </mesh>
      <lineSegments position={[L / 2, H / 2, W / 2]}>
        <edgesGeometry args={[new THREE.BoxGeometry(L, H, W)]} />
        <lineBasicMaterial color="#64748b" />
      </lineSegments>
      <Line
        points={[
          [L, 0, 0],
          [L, H, 0],
          [L, H, W],
          [L, 0, W],
          [L, 0, 0],
        ]}
        color="#22c55e"
        lineWidth={2}
      />

    </group>
  );
}

/**
 * Inner scene controller using camera-aligned world-axis raycast planes (CF-210).
 * Start point and move points intersect the EXACT same THREE.Plane so there is zero jump at any angle.
 */
function ExclusionSceneContent({
  container,
  zones,
  selectedId,
  snapStep,
  onSelect,
  onMoveZone,
  onCommitDrag,
  activeDragRef,
  dragging,
  setDragging,
}: {
  container: ContainerSpec;
  zones: readonly SiteExclusion[];
  selectedId: string | null;
  snapStep: number;
  onSelect: (id: string) => void;
  onMoveZone: (id: string, patch: Partial<Pick<SiteExclusion, "x" | "y" | "z" | "dx" | "dy" | "dz">>, cancel?: boolean) => boolean;
  onCommitDrag?: (original: SiteExclusion) => void;
  activeDragRef: React.MutableRefObject<ActiveDrag | null>;
  dragging: boolean;
  setDragging: (v: boolean) => void;
}) {
  const { camera, gl, size, get } = useThree();
  const active=useWizardCanvasActivity("always");
  const appearance = useTransportAppearance();
  const raycaster = useMemo(() => new THREE.Raycaster(), []);
  const ndc = useMemo(() => new THREE.Vector2(), []);

  const L = container.length * SCALE;
  const W = container.width * SCALE;
  const H = container.height * SCALE;

  useEffect(() => {
    const sceneCamera = get().camera;
    if (!(sceneCamera instanceof THREE.OrthographicCamera)) return;
    const fit = calculateCameraDirectionFit([L,H,W], size, [0.62,0.54,1], [0,1,0]);
    sceneCamera.zoom = Math.max(1, size.height-72) / (2 * fit.orthographicHalfHeight);
    sceneCamera.updateProjectionMatrix();
  }, [get, camera, size, L, W, H]);

  const startDrag = useCallback(
    (e: ThreeEvent<PointerEvent>, mode: DragMode, zone: SiteExclusion) => {
      if(!active || gl.domElement.closest("[hidden],[inert]"))return;
      const origin = e.point.clone();
      let normal: THREE.Vector3;

      if (mode === "move-z" || mode === "resize-z") {
        // Vertical plane facing the camera horizontally (contains world Y = cargo Z)
        const camDir = new THREE.Vector3();
        camera.getWorldDirection(camDir);
        camDir.y = 0;
        if (camDir.lengthSq() < 1e-4) camDir.set(0, 0, 1);
        normal = camDir.normalize();
      } else {
        // Horizontal plane at the EXACT elevation of the initial hit point (zero jump!)
        normal = new THREE.Vector3(0, 1, 0);
      }

      const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, origin);
      const startHit = new THREE.Vector3();
      if (!e.ray.intersectPlane(plane, startHit)) {
        startHit.copy(origin);
      }
      activeDragRef.current = { id: zone.id, mode, plane, startHit, orig: { ...zone } };
      setDragging(true);
    },
    [active, gl, camera, activeDragRef, setDragging],
  );

  useEffect(() => {
    const dom = gl.domElement;
    const clearDrag = () => {
      const drag=activeDragRef.current;
      if(drag){activeDragRef.current=null;setDragging(false);}
      return drag;
    };
    const abortDrag = () => {
      const drag=clearDrag();
      // Parking can happen because a different workspace was restored; never
      // write the previous editor's coordinates after its owner has gone.
      if(!drag||dom.closest("[hidden],[inert]"))return;
      const {id,orig}=drag;
      onMoveZone(id,{x:orig.x,y:orig.y,z:orig.z,dx:orig.dx,dy:orig.dy,dz:orig.dz},true);
    };
    if(!active){clearDrag();return;}
    const onPointerMove = (ev: PointerEvent) => {
      if(dom.closest("[hidden],[inert]"))return;
      const drag = activeDragRef.current;
      if (!drag) return;
      const rect = dom.getBoundingClientRect();
      ndc.x = ((ev.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      ndc.y = -((ev.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
      raycaster.setFromCamera(ndc, camera);

      const hit = new THREE.Vector3();
      if (!raycaster.ray.intersectPlane(drag.plane, hit)) return;

      const dWorldX = (hit.x - drag.startHit.x) / SCALE; // Cargo X
      const dWorldZ = (hit.z - drag.startHit.z) / SCALE; // Cargo Y
      const dWorldY = (hit.y - drag.startHit.y) / SCALE; // Cargo Z (height/elevation)

      const position = { x: drag.orig.x + dWorldX, y: drag.orig.y + dWorldZ, z: drag.orig.z + dWorldY };
      if (drag.mode === "move-x") position.y = drag.orig.y;
      if (drag.mode === "move-y") position.x = drag.orig.x;
      if (drag.mode !== "move-z") position.z = drag.orig.z;
      if (drag.mode === "move-z") {
        position.x = drag.orig.x;
        position.y = drag.orig.y;
      }
      const snap = (axis: "x" | "y" | "z", limit: number) =>
        snapSiteRegionAxis(drag.orig, position, axis, limit, snapStep, zones);

      switch (drag.mode) {
        case "move-xy": {
          const nextX = snap("x", container.length);
          const nextY = snap("y", container.width);
          onMoveZone(drag.id, { x: nextX, y: nextY });
          break;
        }
        case "move-x": {
          const nextX = snap("x", container.length);
          onMoveZone(drag.id, { x: nextX });
          break;
        }
        case "move-y": {
          const nextY = snap("y", container.width);
          onMoveZone(drag.id, { y: nextY });
          break;
        }
        case "move-z": {
          const nextZ = snap("z", container.height);
          onMoveZone(drag.id, { z: nextZ });
          break;
        }
        case "resize-x": {
          const nextDx = snapSize(drag.orig.dx + dWorldX, 50, container.length - drag.orig.x, snapStep);
          onMoveZone(drag.id, { dx: nextDx });
          break;
        }
        case "resize-y": {
          const nextDy = snapSize(drag.orig.dy + dWorldZ, 50, container.width - drag.orig.y, snapStep);
          onMoveZone(drag.id, { dy: nextDy });
          break;
        }
        case "resize-z": {
          const nextDz = snapSize(drag.orig.dz + dWorldY, 50, container.height - drag.orig.z, snapStep);
          onMoveZone(drag.id, { dz: nextDz });
          break;
        }
      }
    };

    const onPointerUp = () => {
      const drag = clearDrag();
      if (!drag||dom.closest("[hidden],[inert]")) return;
      const moved = zones.find(zone => zone.id === drag.id);
      if (moved && (["x", "y", "z", "dx", "dy", "dz"] as const).some(axis => moved[axis] !== drag.orig[axis])) {
        onCommitDrag?.(drag.orig);
      }
    };

    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") abortDrag();
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    const cancel = () => onKeyDown(new KeyboardEvent("keydown",{key:"Escape"}));
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("blur", cancel);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("blur", cancel);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [active, gl, camera, raycaster, ndc, zones, container, snapStep, onMoveZone, onCommitDrag, activeDragRef, setDragging]);

  return (
    <>
      <ambientLight intensity={0.75} />
      <directionalLight position={[L, H * 3, W * 2]} intensity={0.95} />
      <directionalLight position={[-L, H * 2, -W]} intensity={0.35} />
      <ContainerShell container={container} />
      {appearance.dimensions && <SceneDimensions bounds={{min:[0,0,0],max:[L,H,W]}}
        values={{L:container.length,W:container.width,H:container.height}} unit={appearance.dimensionUnit}
        fontSize={appearance.dimensionFontSize} style={appearance.dimensionStyle}
        rulerStep={appearance.dimensionRulerStep} precision={appearance.dimensionPrecision}
        lineColor={appearance.dimensionLineColor} textColor={appearance.dimensionTextColor} />}

      {zones.map((z) => (
        <ExclusionMesh
          key={z.id}
          zone={z}
          selected={z.id === selectedId}
          onSelect={() => onSelect(z.id)}
          onStartDrag={startDrag}
        />
      ))}

      <OrbitControls enabled={active&&!dragging} target={[L / 2, H * 0.4, W / 2]} makeDefault />
    </>
  );
}

export function SiteExclusion3DViewport({
  container,
  zones,
  selectedId,
  snapStep,
  onSelect,
  onMoveZone,
  onCommitDrag,
}: {
  container: ContainerSpec;
  zones: readonly SiteExclusion[];
  selectedId: string | null;
  snapStep: number;
  onSelect: (id: string) => void;
  onMoveZone: (id: string, patch: Partial<Pick<SiteExclusion, "x" | "y" | "z" | "dx" | "dy" | "dz">>, cancel?: boolean) => boolean;
  onCommitDrag?: (original: SiteExclusion) => void;
}) {
  const units=useDisplayMeasures();
  const displayLocale=useLanguage();
  const [dragging, setDragging] = useState(false);
  const activeDragRef = useRef<ActiveDrag | null>(null);

  const L = container.length * SCALE;
  const W = container.width * SCALE;
  const H = container.height * SCALE;
  const camDist = Math.max(L, W, H) * 1.15;
  const selected = zones.find(zone => zone.id === selectedId);

  return (
    <div
      data-testid="site-exclusion-3d-canvas"
      style={{
        width: "100%",
        height: "clamp(285px, 50dvh, 560px)",
        borderRadius: 10,
        overflow: "hidden",
        background: "#ffffff",
        position: "relative",
        isolation: "isolate",
        border: "1px solid rgba(148,163,184,0.28)",
      }}
    >
      <div
        style={{
          position: "absolute",
          top: 8,
          left: 10,
          zIndex: 4,
          fontSize: 11,
          color: "#315467",
          background: "#f4f8fa",
          padding: "4px 8px",
          borderRadius: 6,
          pointerEvents: "none",
          fontVariantNumeric: "tabular-nums",
        }}
      >
        <strong>{displayContainer(container,displayLocale)}</strong> · {units.dimensions(container.length,container.width,container.height)} ·{" "}
        {tr(
          "拖动实体水平平移 / 红绿蓝三轴箭头沿单轴移动 / 末端方块拉伸 LWH / Esc 取消",
          "Drag body for XY · RGB arrows for X/Y/Z axis move · Cubes to resize L/W/H · Esc cancels",
        )}
      </div>

      {selected && <div className="site-exclusion-selection-label">
        <strong>{displayZone(selected,displayLocale)}</strong> · {units.dimensions(selected.dx,selected.dy,selected.dz)}
        <div>XYZ ({units.length(selected.x)} / {units.length(selected.y)} / {units.length(selected.z)}) {units.lengthUnit}</div>
      </div>}
      <Canvas events={scenePointerEvents}
        orthographic
        camera={{
          position: [L / 2 + camDist * .62, H * .4 + camDist * .54, W / 2 + camDist],
          near: 0.05,
          far: 200,
        }}
      >
        <ExclusionSceneContent
          container={container}
          zones={zones}
          selectedId={selectedId}
          snapStep={snapStep}
          onSelect={onSelect}
          onMoveZone={onMoveZone}
          onCommitDrag={onCommitDrag}
          activeDragRef={activeDragRef}
          dragging={dragging}
          setDragging={setDragging}
        />
      </Canvas>
    </div>
  );
}
