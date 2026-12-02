"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Command, CornerDownLeft, Search, X } from "lucide-react";
import { tr, useLanguage } from "./language";
import { activeCommand, commandInputAction, moveCommand, searchCommands } from "../lib/packing/command-search";

export interface CommandItem {
  id: string;
  group: string;
  label: string;
  keywords?: string;
  disabled?: boolean;
  run: () => void;
}

type PaletteProps = { onClose: () => void; items: readonly CommandItem[] };

/** Mount a fresh session each time; no stale query or active row on reopen. */
export function CommandPalette({ open, ...props }: PaletteProps & { open: boolean }) {
  return open ? <OpenCommandPalette {...props} /> : null;
}

function OpenCommandPalette({ onClose, items }: PaletteProps) {
  useLanguage();
  const [query, setQuery] = useState("");
  const [activeId, setActiveId] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const selectedRef = useRef<HTMLButtonElement>(null);
  const composing = useRef(false);
  const completed = useRef(false);
  const listId = useId();
  const filtered = useMemo(() => searchCommands(items, query), [items, query]);
  const active = activeCommand(filtered, activeId);
  const optionId = (id: string) => `${listId}-${id}`;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    // Native modal dialog makes the background inert and restores prior focus.
    if (!dialog.open) dialog.showModal();
    inputRef.current?.focus({ preventScroll: true });
    return () => { if (dialog.open) dialog.close(); };
  }, []);

  useEffect(() => {
    selectedRef.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [active?.id]);

  const close = (item?: CommandItem) => {
    if (completed.current || item?.disabled) return;
    completed.current = true;
    // Close before executing: the command may itself open a modal or move focus.
    if (dialogRef.current?.open) dialogRef.current.close();
    onClose();
    item?.run();
  };

  return (
    <dialog
      ref={dialogRef}
      className="command-palette-dialog"
      aria-modal="true"
      aria-label={tr("全局命令搜索", "Command palette")}
      onCancel={e => { e.preventDefault(); if (!composing.current) close(); }}
      onClick={e => {
        if (e.target !== e.currentTarget) return;
        const r = e.currentTarget.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close();
      }}
    >
      <div className="command-palette-head">
        <Search size={16} strokeWidth={1.75} aria-hidden="true" />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded="true"
          aria-controls={listId}
          aria-activedescendant={active ? optionId(active.id) : undefined}
          value={query}
          placeholder={tr("搜索功能、步骤、单位、主题…", "Search commands, steps, units, theme…")}
          aria-label={tr("搜索命令", "Search commands")}
          onCompositionStart={() => { composing.current = true; }}
          onCompositionEnd={() => { composing.current = false; }}
          onChange={e => { setQuery(e.target.value); setActiveId(null); }}
          onKeyDown={e => {
            if (composing.current) return;
            const action = commandInputAction(e.nativeEvent);
            if (!action) return;
            e.preventDefault();
            if (action === "execute") { if (active) close(active); }
            else setActiveId(moveCommand(filtered, active?.id ?? null, action === "next" ? 1 : -1));
          }}
        />
        <button type="button" className="icon-button" aria-label={tr("关闭命令面板", "Close command palette")} onClick={() => close()}>
          <X size={16} strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>
      <div className="command-palette-list" id={listId} role="listbox" aria-label={tr("搜索命令", "Search commands")}>
        {filtered.map(item => (
          <button
            key={item.id}
            id={optionId(item.id)}
            ref={active?.id === item.id ? selectedRef : undefined}
            type="button"
            role="option"
            tabIndex={-1}
            aria-selected={active?.id === item.id}
            className={`command-palette-item${active?.id === item.id ? " is-active" : ""}`}
            onMouseEnter={() => setActiveId(item.id)}
            onMouseDown={e => e.preventDefault()}
            onClick={() => close(item)}
          >
            <span className="command-palette-group">{item.group}</span>
            <span className="command-palette-label">{item.label}</span>
            {active?.id === item.id && <CornerDownLeft size={13} strokeWidth={1.75} aria-hidden="true" />}
          </button>
        ))}
      </div>
      {filtered.length === 0 && <p className="command-palette-empty" role="status">{tr("未找到匹配的命令。", "No matching commands.")}</p>}
      <div className="command-palette-foot">
        <span><Command size={12} strokeWidth={1.75} aria-hidden="true" /> Ctrl+K / ⌘K</span>
        <span>{tr("↑↓ 选择 · Enter 执行 · Esc 关闭", "↑↓ Navigate · Enter Run · Esc Close")}</span>
      </div>
    </dialog>
  );
}
