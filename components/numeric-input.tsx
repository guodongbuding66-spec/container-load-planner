"use client";

import { flushSync } from "react-dom";
import { useLayoutEffect, useId, useRef, useState } from "react";
import { useLanguage } from "./language";
import { numericErrorMessage } from "../lib/packing/numeric-error-message";
import { formatEditableNumber, normalizeNumericDraft, parseNumericDraft } from "../lib/packing/numeric-draft";

type Props = {
  value: number;
  onValueChange: (value: number) => void;
  empty?: boolean;
  onEmpty?: () => void;
  placeholder?: string;
  onValidityChange?: (valid: boolean) => void;
  onFocusChange?: (focused: boolean) => void;
  ariaLabel: string;
  numberLocale?: string;
  describedBy?: string;
  integer?: boolean;
  min?: number;
  max?: number;
  precision?: number | "full";
  /** Idle formatting must not round the model; expose its editable precision on focus. */
  expandPrecisionOnFocus?: boolean;
  className?: string;
  resetToken?: number;
  showError?: boolean;
  disabled?: boolean;
};

export function NumericInput({
  value,
  onValueChange,
  empty = false,
  onEmpty,
  placeholder,
  onValidityChange,
  onFocusChange,
  ariaLabel,
  numberLocale,
  describedBy,
  integer = false,
  min = 0,
  max = Number.MAX_SAFE_INTEGER,
  precision = integer ? 0 : 4,
  expandPrecisionOnFocus = false,
  className,
  resetToken,
  showError = false,
  disabled = false,
}: Props) {
  const language = useLanguage();
  const errorId = useId();
  const [draft, setDraft] = useState(() => empty ? "" : formatEditableNumber(value, precision));
  const [valid, setValid] = useState(true);
  const focusedRef = useRef(false);
  const pointerFocus = useRef(false);
  const previousResetToken = useRef(resetToken);

  // Reset the draft before paint. A passive update can overwrite a new edit
  // if the user types immediately after an external reset or undo.
  useLayoutEffect(() => {
    const resetRequested = previousResetToken.current !== resetToken;
    previousResetToken.current = resetToken;
    if (!focusedRef.current || resetRequested) {
      setDraft(empty ? "" : formatEditableNumber(value, precision));
      setValid(true);
    }
  }, [empty, precision, resetToken, value]);

  const updateValidity = (nextValid: boolean) => {
    setValid(nextValid);
    onValidityChange?.(nextValid);
  };

  const error = showError && !valid ? (() => {
    const normalized = normalizeNumericDraft(draft, numberLocale);
    if (!normalized) return numericErrorMessage(language, "empty");
    if (/^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(normalized)) {
      const value = Number(normalized);
      if (Number.isFinite(value)) {
        if (value < min) return min === 0 ? numericErrorMessage(language, "nonnegative")
          : numericErrorMessage(language, "minimum", min, numberLocale);
        if (value > max) return numericErrorMessage(language, "maximum", max, numberLocale);
      }
    }
    return numericErrorMessage(language, integer ? "integer" : "number");
  })() : "";
  return (
    <>
    <input
      aria-label={ariaLabel}
      title={expandPrecisionOnFocus && valid && !empty && draft !== formatEditableNumber(value, "full")
        ? formatEditableNumber(value, "full") : undefined}
      aria-invalid={!valid}
      aria-describedby={[describedBy,error?errorId:undefined].filter(Boolean).join(" ")||undefined}
      className={["numeric-input", className].filter(Boolean).join(" ")}
      inputMode={integer ? "numeric" : "decimal"}
      type="text"
      disabled={disabled}
      placeholder={placeholder}
      value={draft}
      onPointerDown={() => { pointerFocus.current = true; }}
      onPointerUp={() => { pointerFocus.current = false; }}
      onPointerCancel={() => { pointerFocus.current = false; }}
      onFocus={(event) => {
        focusedRef.current = true;
        // Complete expansion before the browser places/selects the caret (e.g. Tab,
        // accessibility focus or select-all/paste); a later render loses that selection.
        if (expandPrecisionOnFocus && valid && !empty) {
          const el = event.currentTarget;
          const full = formatEditableNumber(value, "full");
          if (full !== el.value) {
            const { selectionStart, selectionEnd, selectionDirection } = el;
            const oldLength = el.value.length;
            flushSync(() => setDraft(full));
            const offset = (n: number) => n === oldLength ? full.length : Math.min(full.length,n);
            // Keyboard/programmatic entry into a number field selects the value
            // for replacement. On pointer entry the click decides the caret.
            if (!pointerFocus.current && selectionStart === selectionEnd) el.select();
            else if (selectionStart !== null && selectionEnd !== null)
              el.setSelectionRange(offset(selectionStart),offset(selectionEnd),selectionDirection ?? undefined);
          }
        }
        onFocusChange?.(true);
      }}
      onChange={(event) => {
        const nextDraft = event.target.value;
        setDraft(nextDraft);
        const parsed = parseNumericDraft(nextDraft, { integer, min, max, locale:numberLocale });
        if (parsed.state === "empty" && onEmpty) {
          updateValidity(true);
          onEmpty();
          return;
        }
        if (parsed.state !== "valid") {
          updateValidity(false);
          return;
        }
        updateValidity(true);
        onValueChange(parsed.value);
      }}
      onBlur={() => {
        focusedRef.current = false;
        pointerFocus.current = false;
        const parsed = parseNumericDraft(draft, { integer, min, max, locale:numberLocale });
        if (parsed.state === "valid") setDraft(formatEditableNumber(parsed.value, precision));
        if (parsed.state === "empty" && onEmpty) setDraft("");
        onFocusChange?.(false);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
      }}
    />
    {error&&<small className="numeric-error" id={errorId}>{error}</small>}
    </>
  );
}
