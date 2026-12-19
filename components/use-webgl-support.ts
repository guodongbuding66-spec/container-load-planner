"use client";

import { useSyncExternalStore } from "react";
import { supportsWebGL } from "../lib/packing/webgl-support";

const subscribe = () => () => undefined;
const getServerSnapshot = () => null;

export function useWebGLSupport(enabled=true): boolean | null {
  return useSyncExternalStore<boolean | null>(subscribe, enabled?supportsWebGL:getServerSnapshot, getServerSnapshot);
}
