import * as THREE from "three";

export const LABEL_RENDER_ORDER = 10000;
export function createSceneLabelMaterial(map: THREE.Texture) {
  return new THREE.MeshBasicMaterial({ map, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
}
import type { LabelRect } from "./scene-label-layout";
export { tryLayoutSceneLabel, labelsOverlap, type LabelRect } from "./scene-label-layout";
export { tryLayoutSceneLabel as layoutSceneLabel } from "./scene-label-layout";

const frames = new WeakMap<THREE.Camera, { time: number; occupied: LabelRect[] }>();
export function sceneLabelFrame(camera: THREE.Camera, time: number) {
  let frame = frames.get(camera);
  if (!frame || frame.time !== time) { frame = { time, occupied: [] }; frames.set(camera, frame); }
  return frame.occupied;
}

/** Place a screen-facing label at a fixed pixel size, for either camera projection. */
export function sceneLabelPose(camera: THREE.Camera, anchor: THREE.Vector3, viewport: { width: number; height: number }, rect: LabelRect, pixelHeight: number) {
  const forward = camera.getWorldDirection(new THREE.Vector3());
  const position = camera.getWorldPosition(new THREE.Vector3());
  const depth = Math.max(camera instanceof THREE.PerspectiveCamera ? camera.near * 2 : .1, anchor.clone().sub(position).dot(forward));
  const halfHeight = camera instanceof THREE.OrthographicCamera ? (camera.top - camera.bottom) / (2 * camera.zoom) : camera instanceof THREE.PerspectiveCamera ? depth * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / camera.zoom : 1;
  const halfWidth = halfHeight * viewport.width / viewport.height;
  const x = ((rect.x + rect.width / 2) / viewport.width * 2 - 1) * halfWidth;
  const y = (1 - (rect.y + rect.height / 2) / viewport.height * 2) * halfHeight;
  position.addScaledVector(forward, depth).addScaledVector(new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion), x).addScaledVector(new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion), y);
  return { position, scale: halfHeight * 2 / viewport.height * Math.min(pixelHeight, rect.height) };
}
