import { expect, it, vi } from "vitest";
import { bindMarkBulkInput } from "./mark-bulk-input";

// Use a native EventTarget so listener disposal and default prevention are
// covered in the node suite as well as in the workbench browser probe.
class Field extends EventTarget {
  value = "abcXYZ";
  selectionStart = 1;
  selectionEnd = 5;
  selectionDirection = "backward";

  setSelectionRange(start: number, end: number, direction: string) {
    this.selectionStart = start;
    this.selectionEnd = end;
    this.selectionDirection = direction;
  }
  setRangeText(text: string, start: number, end: number) {
    this.value = this.value.slice(0, start) + text + this.value.slice(end);
    this.setSelectionRange(start + text.length, start + text.length, "none");
  }
  event(type: string, init: object) {
    return this.dispatchEvent(Object.assign(new Event(type, {cancelable:true}), init));
  }
}

const table = "Q100,P100\r\n".repeat(1500);
const rendered = "a" + table.replaceAll("\r\n", "\n") + "Z";

it("inserts a large table once, retaining selection, native undo and redo shortcuts", () => {
  const field = new Field(), commit = vi.fn();
  const release = bindMarkBulkInput(field as unknown as HTMLTextAreaElement, commit);
  expect(field.event("beforeinput", {inputType:"insertText", data:table})).toBe(false);
  expect(commit).toHaveBeenCalledExactlyOnceWith(rendered);
  expect(field.value).toBe(rendered);
  expect(field.event("keydown", {key:"z", metaKey:true})).toBe(false);
  expect(field.value).toBe("abcXYZ");
  expect([field.selectionStart, field.selectionEnd, field.selectionDirection]).toEqual([1,5,"backward"]);
  expect(field.event("keydown", {key:"Z", metaKey:true, shiftKey:true})).toBe(false);
  expect(field.value).toBe(rendered);
  expect(field.event("beforeinput", {inputType:"historyUndo"})).toBe(false);
  expect(field.event("keydown", {key:"y", ctrlKey:true})).toBe(false);
  expect(field.value).toBe(rendered);
  field.value = "another file";
  expect(field.event("keydown", {key:"z", ctrlKey:true})).toBe(true);
  expect(field.value).toBe("another file");
  release();
  expect(field.event("beforeinput", {inputType:"insertText", data:table})).toBe(true);
});

it("leaves small edits and IME composition native and reads only a paste event's plain text", () => {
  const field = new Field(), commit = vi.fn();
  const release = bindMarkBulkInput(field as unknown as HTMLTextAreaElement, commit);
  expect(field.event("beforeinput", {inputType:"insertText", data:"X\nY"})).toBe(true);
  expect(field.event("beforeinput", {inputType:"insertText", data:table, isComposing:true})).toBe(true);
  expect(field.event("beforeinput", {inputType:"insertText", data:"x".repeat(2000)})).toBe(true);
  expect(commit).not.toHaveBeenCalled();
  const getData = vi.fn(() => table);
  expect(field.event("paste", {clipboardData:{getData}})).toBe(false);
  expect(getData).toHaveBeenCalledExactlyOnceWith("text/plain");
  expect(commit).toHaveBeenCalledExactlyOnceWith(rendered);
  release();
});
