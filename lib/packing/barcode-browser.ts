// Only the Pages browser build aliases barcode-provider to this entry.
type Encoder = typeof import("./barcode-encoder").encoder;
let engine: Encoder | undefined;
let loading: Promise<void> | undefined;
export function prepareBarcodeEncoder(): Promise<void> {
  if (engine) return Promise.resolve();
  return loading ??= import("./barcode-encoder").then(module => {
    engine = module.encoder;
  }).finally(() => { loading = undefined; });
}

// Fail closed. No fallback layout or reduced validation for saved projects.
export const encoder: Encoder = {
  raw(options) {
    if (!engine) throw Error("Barcode encoder is not ready");
    return engine.raw(options);
  },
};
