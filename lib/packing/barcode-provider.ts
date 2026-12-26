// Synchronous by default, including Node, worker bundles and tests.
export {encoder} from "./barcode-encoder";
export function prepareBarcodeEncoder():Promise<void> {
  return Promise.resolve();
}
