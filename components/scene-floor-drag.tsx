"use client";

import { useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { Box3, Plane, Raycaster, Vector2, Vector3 } from "three";
import type { PlacedBox } from "../lib/packing/types";
import type { EditGroup } from "../lib/packing/plan-edit";
import type { PlanEditor } from "./use-plan-editor";

type Props = {
  editor: PlanEditor;
  boxes: PlacedBox[];
  scale: number;
  offset: Vector3;
  onDragging: (value: boolean) => void;
};

/** Keep the grabbed surface under the pointer, including on tall stacks in perspective. */
export function SceneFloorDrag(props: Props) {
  const { gl, get } = useThree();
  const latest = useRef(props);
  useEffect(() => { latest.current = props; }, [props]);

  useEffect(() => {
    const canvas = gl.domElement;
    const ray = new Raycaster();
    const plane = new Plane(new Vector3(0, 1, 0));
    const hit = new Vector3();
    const box = new Box3();
    let gesture: { id: number; x: number; y: number; origin: Vector3; ids: string[]; group: EditGroup; plan: PlanEditor["plan"] } | null = null;
    let raf = 0;

    const project = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      ray.setFromCamera(new Vector2((event.clientX - rect.left) / rect.width * 2 - 1, 1 - (event.clientY - rect.top) / rect.height * 2), get().camera);
    };
    const dragPoint = () => {
      if (Math.abs(ray.ray.direction.y) < 0.08) return null;
      return ray.ray.intersectPlane(plane, new Vector3());
    };
    const consume = (event: PointerEvent) => { event.preventDefault(); event.stopImmediatePropagation(); };

    const onDown = (event: PointerEvent) => {
      if (gesture) { consume(event); return; }
      if (event.button !== 0 || !event.isPrimary) return;
      const { editor, boxes, scale, offset, onDragging } = latest.current;
      project(event);
      const origin = new Vector3();
      let picked: PlacedBox | undefined;
      let nearest = Infinity;
      for (const candidate of boxes) {
        const min = box.min.set(candidate.x * scale, candidate.z * scale, candidate.y * scale).add(offset);
        box.max.set(candidate.dx * scale, candidate.dz * scale, candidate.dy * scale).add(min);
        if (!ray.ray.intersectBox(box, hit)) continue;
        const distance = hit.distanceToSquared(ray.ray.origin);
        if (distance < nearest) { nearest = distance; picked = candidate; origin.copy(hit); }
      }
      if (!picked) { editor.selectMany([]); return; }
      if (Math.abs(ray.ray.direction.y) < 0.08) return;
      plane.constant = -origin.y;
      const palletId = picked.supportOnly ? picked.id : editor.group === "pallet" ? picked.palletIds?.[0] : undefined;
      const id = palletId ?? picked.id;
      const group = palletId ? "pallet" : editor.group;
      const ids = event.shiftKey ? [...new Set([...editor.ids, id])] : editor.ids.includes(id) ? editor.ids : [id];
      editor.update({ ids, group, lastDiagnostic: null });
      gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, origin, ids, group, plan: editor.plan };
      canvas.setPointerCapture(event.pointerId);
      onDragging(true);
      consume(event);
    };
    const displacement = (event: PointerEvent) => {
      if (!gesture || Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) < 3) return null;
      project(event);
      const position = dragPoint();
      if (!position) return null;
      const d = position.sub(gesture.origin).divideScalar(latest.current.scale);
      const lock = latest.current.editor.axisLock;
      return { x: lock === "y" || lock === "z" ? 0 : d.x, y: lock === "x" || lock === "z" ? 0 : d.z, z: 0 };
    };
    const end = () => {
      const id = gesture?.id;
      if (id === undefined) return;
      gesture = null;
      window.cancelAnimationFrame(raf);
      if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
      latest.current.editor.setDragPreview(null);
      latest.current.onDragging(false);
    };
    const onMove = (event: PointerEvent) => {
      if (event.pointerId !== gesture?.id) return;
      consume(event);
      if (gesture.plan !== latest.current.editor.plan) { end(); return; }
      const delta = displacement(event);
      window.cancelAnimationFrame(raf);
      raf = window.requestAnimationFrame(() => latest.current.editor.setDragPreview(delta));
    };
    const onUp = (event: PointerEvent) => {
      const current = gesture;
      if (event.pointerId !== current?.id) return;
      consume(event);
      const editor = latest.current.editor;
      const delta = current.plan === editor.plan ? displacement(event) : null;
      end();
      if (delta && (Math.abs(delta.x) > 0.01 || Math.abs(delta.y) > 0.01)) editor.moveFloorSelection(current.ids, current.group, delta);
    };
    const cancelPointer = (event: PointerEvent) => {
      if (event.pointerId === gesture?.id) end();
    };
    const cancelByKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !gesture) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      end();
    };
    canvas.addEventListener("pointerdown", onDown, true);
    canvas.addEventListener("pointermove", onMove, true);
    canvas.addEventListener("pointerup", onUp, true);
    canvas.addEventListener("pointercancel", cancelPointer);
    canvas.addEventListener("lostpointercapture", cancelPointer);
    window.addEventListener("keydown", cancelByKey, true);
    window.addEventListener("blur", end);
    return () => {
      end();
      canvas.removeEventListener("pointerdown", onDown, true);
      canvas.removeEventListener("pointermove", onMove, true);
      canvas.removeEventListener("pointerup", onUp, true);
      canvas.removeEventListener("pointercancel", cancelPointer);
      canvas.removeEventListener("lostpointercapture", cancelPointer);
      window.removeEventListener("keydown", cancelByKey, true);
      window.removeEventListener("blur", end);
    };
  }, [get, gl]);
  return null;
}
