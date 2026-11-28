/// <reference lib="webworker" />
import { runHybridPackingOptimizer, type HybridSolverOptions } from "./hybrid-solver";
import type { PackingRequest } from "./types";
self.onmessage = (event: MessageEvent<{ request: PackingRequest; options: HybridSolverOptions }>) => {
  try {
    const report = runHybridPackingOptimizer(event.data.request, {
      ...event.data.options,
      onProgress: progress => self.postMessage({ type: "progress", progress }),
    });
    self.postMessage({ type: "result", report });
  } catch (error) {
    self.postMessage({ type: "error", message: error instanceof Error ? error.message : String(error) });
  }
};
export {};
