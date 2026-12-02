let cached: boolean | undefined;
export function supportsWebGL() {
  if (cached !== undefined) return cached;
  if (typeof document === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    // Three.js WebGLRenderer requires WebGL 2; WebGL 1 is not a usable fallback.
    const context = canvas.getContext("webgl2");
    cached = Boolean(context);
    context?.getExtension("WEBGL_lose_context")?.loseContext();
  } catch { cached = false; }
  return cached;
}
