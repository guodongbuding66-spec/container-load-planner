import { strToU8, zipSync } from "fflate";
import {
  BATCH_MARKS_MAX_EXPORT_BYTES,
  generateBatchMarks,
  utf8ByteLength,
  validateBatchBoardsBinding,
  type BatchBindingError,
  type BatchBoardLike,
  type BatchMarkResult,
} from "./batch-marks";
import type { BatchMarksWorkerRequest, BatchMarksWorkerResponse } from "./batch-marks.worker";

let nextRequestId = 1;

export interface BatchParseOutput {
  result: BatchMarkResult;
  bindingErrors: BatchBindingError[];
  usedWorker: boolean;
}

export interface BatchZipExportOutput {
  bytes: Uint8Array;
  totalUncompressedBytes: number;
  usedWorker: boolean;
}

function createBatchMarksWorker(): Worker | null {
  if (typeof Worker === "undefined") return null;
  try {
    return new Worker(new URL("./batch-marks.worker.ts", import.meta.url), { type: "module" });
  } catch {
    return null;
  }
}

/**
 * Off-main-thread CSV parsing + six-face binding validation with AbortSignal cancellation
 * and synchronous fallback for non-Worker environments (SSR/Node tests).
 */
export function parseBatchMarksInWorker(params: {
  csvText: string;
  template: string;
  boardsByFace: Record<string, BatchBoardLike | undefined>;
  targetFaces: string[];
  signal?: AbortSignal;
}): Promise<BatchParseOutput> {
  const { csvText, template, boardsByFace, targetFaces, signal } = params;

  const worker = createBatchMarksWorker();
  if (!worker) {
    const result = generateBatchMarks(csvText, template);
    const bindingErrors =
      result.hasStructuralError || result.rows.length === 0
        ? []
        : validateBatchBoardsBinding(result.rows, result.headers, boardsByFace, targetFaces);
    return Promise.resolve({ result, bindingErrors, usedWorker: false });
  }

  return new Promise<BatchParseOutput>((resolve, reject) => {
    const requestId = nextRequestId++;
    let settled = false;

    const cleanup = () => {
      signal?.removeEventListener("abort", onAbort);
      worker.terminate();
    };

    const onAbort = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new DOMException("Batch parse aborted.", "AbortError"));
    };

    if (signal?.aborted) {
      onAbort();
      return;
    }
    signal?.addEventListener("abort", onAbort, { once: true });

    worker.onmessage = (event: MessageEvent<BatchMarksWorkerResponse>) => {
      const msg = event.data;
      if (!msg || msg.requestId !== requestId || settled) return;
      if (msg.type === "parsed") {
        settled = true;
        cleanup();
        resolve({ result: msg.result, bindingErrors: msg.bindingErrors, usedWorker: true });
      } else if (msg.type === "error") {
        settled = true;
        cleanup();
        reject(new Error(msg.message));
      }
    };

    worker.onerror = () => {
      if (settled) return;
      settled = true;
      cleanup();
      // Fallback safely if Worker bundle fails in restricted runtime
      const result = generateBatchMarks(csvText, template);
      const bindingErrors =
        result.hasStructuralError || result.rows.length === 0
          ? []
          : validateBatchBoardsBinding(result.rows, result.headers, boardsByFace, targetFaces);
      resolve({ result, bindingErrors, usedWorker: false });
    };

    const req: BatchMarksWorkerRequest = {
      type: "parse",
      requestId,
      csvText,
      template,
      boardsByFace,
      targetFaces,
    };
    worker.postMessage(req);
  });
}

/**
 * Off-main-thread ZIP compression with explicit uncompressed byte budget, progress reporting,
 * and immediate worker termination upon cancellation.
 */
export function exportBatchZipInWorker(params: {
  entries: Array<{ path: string; svg: string }>;
  manifestJson: string;
  maxUncompressedBytes?: number;
  onProgress?: (done: number, total: number) => void;
  signal?: AbortSignal;
}): Promise<BatchZipExportOutput> {
  const {
    entries,
    manifestJson,
    maxUncompressedBytes = BATCH_MARKS_MAX_EXPORT_BYTES,
    onProgress,
    signal,
  } = params;

  const runSyncFallback = (): BatchZipExportOutput => {
    const files: Record<string, Uint8Array> = {};
    let totalUncompressedBytes = 0;
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      const len = utf8ByteLength(entry.svg);
      if (totalUncompressedBytes + len > maxUncompressedBytes) {
        throw new Error(
          `Batch ZIP uncompressed payload exceeds ${Math.round(maxUncompressedBytes / (1024 * 1024))} MiB safety budget.`,
        );
      }
      files[entry.path] = strToU8(entry.svg);
      totalUncompressedBytes += len;
    }
    const manifestLen = utf8ByteLength(manifestJson);
    if (totalUncompressedBytes + manifestLen > maxUncompressedBytes) {
      throw new Error(
        `Batch ZIP manifest exceeds ${Math.round(maxUncompressedBytes / (1024 * 1024))} MiB safety budget.`,
      );
    }
    files["manifest.json"] = strToU8(manifestJson);
    totalUncompressedBytes += manifestLen;
    return {
      bytes: zipSync(files, { level: 6 }),
      totalUncompressedBytes,
      usedWorker: false,
    };
  };

  const worker = createBatchMarksWorker();
  if (!worker) {
    try {
      return Promise.resolve(runSyncFallback());
    } catch (err) {
      return Promise.reject(err);
    }
  }

  return new Promise<BatchZipExportOutput>((resolve, reject) => {
    const requestId = nextRequestId++;
    let settled = false;

    const cleanup = () => {
      signal?.removeEventListener("abort", onAbort);
      worker.terminate();
    };

    const onAbort = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new DOMException("Batch ZIP export aborted.", "AbortError"));
    };

    if (signal?.aborted) {
      onAbort();
      return;
    }
    signal?.addEventListener("abort", onAbort, { once: true });

    worker.onmessage = (event: MessageEvent<BatchMarksWorkerResponse>) => {
      const msg = event.data;
      if (!msg || msg.requestId !== requestId || settled) return;
      if (msg.type === "progress") {
        onProgress?.(msg.done, msg.total);
      } else if (msg.type === "zipDone") {
        settled = true;
        cleanup();
        resolve({
          bytes: msg.bytes,
          totalUncompressedBytes: msg.totalUncompressedBytes,
          usedWorker: true,
        });
      } else if (msg.type === "error") {
        settled = true;
        cleanup();
        reject(new Error(msg.message));
      }
    };

    worker.onerror = () => {
      if (settled) return;
      settled = true;
      cleanup();
      try {
        resolve(runSyncFallback());
      } catch (err) {
        reject(err);
      }
    };

    const req: BatchMarksWorkerRequest = {
      type: "exportZip",
      requestId,
      entries,
      manifestJson,
      maxUncompressedBytes,
    };
    worker.postMessage(req);
  });
}
