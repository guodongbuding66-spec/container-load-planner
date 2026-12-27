// In Chromium a single multi-line insertText can dispatch two input events per
// line and hold the main thread for several seconds before React gets control.
// Replace the selected range in one operation for large tables only.
export function bindMarkBulkInput(field: HTMLTextAreaElement, commit: (text: string) => void) {
  const snapshot = () => ({
    text: field.value,
    start: field.selectionStart,
    end: field.selectionEnd,
    direction: field.selectionDirection,
  });
  type State = ReturnType<typeof snapshot>;
  let history: {before: State; after: State; undone: boolean} | undefined;

  function insert(event: Event, text?: string | null) {
    if (!event.cancelable || event.defaultPrevented || !text || text.length < 1024 || !/[\r\n]/.test(text)) return;
    event.preventDefault();
    const before = snapshot();
    field.setRangeText(text.replace(/\r\n?/g, "\n"), before.start, before.end, "end");
    const after = snapshot();
    history = {before, after, undone: false};
    commit(after.text);
  }

  // setRangeText does not create an undo entry. Only own the shortcut when
  // this exact bulk edit is current. Native typing and IME stay untouched.
  function restore(event: Event, redo: boolean) {
    if (!history || history.undone !== redo || !event.cancelable || event.defaultPrevented) return;
    if (field.value !== (redo ? history.before : history.after).text) return;
    event.preventDefault();
    const next = redo ? history.after : history.before;
    history.undone = !redo;
    field.value = next.text;
    field.setSelectionRange(next.start, next.end, next.direction);
    commit(next.text);
  }

  const onInput = (event: InputEvent) => {
    if (event.isComposing) return;
    if (event.inputType === "insertText" || event.inputType === "insertFromPaste") insert(event, event.data);
    if (event.inputType === "historyUndo" || event.inputType === "historyRedo") restore(event, event.inputType === "historyRedo");
  };
  const onKey = (event: KeyboardEvent) => {
    if (event.isComposing || event.altKey || !(event.ctrlKey || event.metaKey)) return;
    const key = event.key.toLowerCase();
    if (key === "z" || key === "y") restore(event, event.shiftKey || key === "y");
  };
  const onPaste = (event: ClipboardEvent) => insert(event, event.clipboardData?.getData("text/plain"));
  const events = new AbortController();
  field.addEventListener("beforeinput", onInput, {signal:events.signal});
  field.addEventListener("paste", onPaste, {signal:events.signal});
  field.addEventListener("keydown", onKey, {signal:events.signal});
  return () => events.abort();
}
