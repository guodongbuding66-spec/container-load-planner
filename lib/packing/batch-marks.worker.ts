/// <reference lib="webworker" />
import { strToU8, zipSync } from "fflate";
import {
  BATCH_MARKS_MAX_EXPORT_BYTES,
  generateBatchMarks,
  utf8ByteLength,
  validateBatchBoardsBinding,
  type BatchBoardLike,
  type BatchBindingError,
  type BatchMarkResult,
} from "./batch-marks";

export type BatchMarksWorkerRequest =
  | {
      type: "parse";
      requestId: number;
      csvText: string;
      template: string;
      boardsByFace: Record<string, BatchBoardLike | undefined>;
      targetFaces: string[];
    }
  | {
      type: "exportZip";
      requestId: number;
      entries: Array<{ path: string; svg: string }>;
      manifestJson: string;
      maxUncompressedBytes?: number;
    };

export type BatchMarksWorkerResponse =
  | {
      type: "parsed";
      requestId: number;
      result: BatchMarkResult;
      bindingErrors: BatchBindingError[];
    }
  | {
      type: "progress";
      requestId: number;
      done: number;
      total: number;
    }
  | {
      type: "zipDone";
      requestId: number;
      bytes: Uint8Array;
      totalUncompressedBytes: number;
    }
  | {
      type: "error";
      requestId: number;
      message: string;
    };

const ctx = self as unknown as DedicatedWorkerGlobalScope;

ctx.onmessage = (event: MessageEvent<BatchMarksWorkerRequest>) => {
  const msg = event.data;
  if (!msg) return;

  try {
    if (msg.type === "parse") {
      const result = generateBatchMarks(msg.csvText, msg.template);
      const bindingErrors =
        result.hasStructuralError || result.rows.length === 0
          ? []
          : validateBatchBoardsBinding(result.rows, result.headers, msg.boardsByFace, msg.targetFaces);
      const response: BatchMarksWorkerResponse = {
        type: "parsed",
        requestId: msg.requestId,
        result,
        bindingErrors,
      };
      ctx.postMessage(response);
      return;
    }

    if (msg.type === "exportZip") {
      const budget = msg.maxUncompressedBytes ?? BATCH_MARKS_MAX_EXPORT_BYTES;
      const files: Record<string, Uint8Array> = {};
      let totalUncompressedBytes = 0;
      const total = msg.entries.length;
      const CHUNK = 50;

      for (let i = 0; i < total; i++) {
        const entry = msg.entries[i];
        const byteLen = utf8ByteLength(entry.svg);
        if (totalUncompressedBytes + byteLen > budget) {
          const response: BatchMarksWorkerResponse = {
            type: "error",
            requestId: msg.requestId,
            message: `Batch ZIP uncompressed payload exceeds ${Math.round(budget / (1024 * 1024))} MiB safety budget.`,
          };
          ctx.postMessage(response);
          return;
        }
        files[entry.path] = strToU8(entry.svg);
        totalUncompressedBytes += byteLen;
        if ((i + 1) % CHUNK === 0 || i === total - 1) {
          const progress: BatchMarksWorkerResponse = {
            type: "progress",
            requestId: msg.requestId,
            done: i + 1,
            total,
          };
          ctx.postMessage(progress);
        }
      }

      const manifestBytes = utf8ByteLength(msg.manifestJson);
      if (totalUncompressedBytes + manifestBytes > budget) {
        const response: BatchMarksWorkerResponse = {
          type: "error",
          requestId: msg.requestId,
          message: `Batch ZIP manifest exceeds ${Math.round(budget / (1024 * 1024))} MiB safety budget.`,
        };
        ctx.postMessage(response);
        return;
      }
      files["manifest.json"] = strToU8(msg.manifestJson);
      totalUncompressedBytes += manifestBytes;

      const zipped = zipSync(files, { level: 6 });
      const doneMsg: BatchMarksWorkerResponse = {
        type: "zipDone",
        requestId: msg.requestId,
        bytes: zipped,
        totalUncompressedBytes,
      };
      ctx.postMessage(doneMsg, [zipped.buffer]);
    }
  } catch (err) {
    const response: BatchMarksWorkerResponse = {
      type: "error",
      requestId: msg.requestId,
      message: err instanceof Error ? err.message : String(err),
    };
    ctx.postMessage(response);
  }
};
