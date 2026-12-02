/** Command discovery is independent of rendering, language and execution. */
export interface SearchableCommand {
  id: string;
  group: string;
  label: string;
  keywords?: string;
  disabled?: boolean;
}

const normalized = (value: string) => value.normalize('NFKC').toLowerCase().trim();

/** All words must occur within one enabled command. Stable source ordering. */
export function searchCommands<T extends SearchableCommand>(items: readonly T[], query: string): T[] {
  const words = normalized(query).split(/\s+/u).filter(Boolean);
  return items.filter(item => !item.disabled && words.every(word =>
    normalized(`${item.id} ${item.group} ${item.label} ${item.keywords ?? ''}`).includes(word),
  ));
}

/** Preserve active identity across result changes; otherwise select first. */
export function activeCommand<T extends SearchableCommand>(items: readonly T[], activeId: string | null): T | undefined {
  return items.find(item => item.id === activeId) ?? items[0];
}

export function moveCommand<T extends SearchableCommand>(items: readonly T[], activeId: string | null, direction: 1 | -1): string | null {
  if (!items.length) return null;
  const index = Math.max(0, items.findIndex(item => item.id === activeId));
  return items[(index + direction + items.length) % items.length].id;
}

interface KeyState {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  repeat?: boolean;
  defaultPrevented?: boolean;
  isComposing?: boolean;
  keyCode?: number;
}

export function isCompositionKey(event: KeyState): boolean {
  return !!event.isComposing || event.keyCode === 229 || event.key === 'Process';
}

export function isCommandShortcut(event: KeyState): boolean {
  return !event.defaultPrevented && !event.repeat && !isCompositionKey(event) &&
    !!(event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'k';
}

/** Do not intercept IME, auto-repeated execution or modified typing shortcuts. */
export function commandInputAction(event: KeyState): 'next' | 'previous' | 'execute' | null {
  if (event.defaultPrevented || isCompositionKey(event) || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return null;
  if (event.key === 'ArrowDown') return 'next';
  if (event.key === 'ArrowUp') return 'previous';
  if (event.key === 'Enter' && !event.repeat) return 'execute';
  return null;
}
