/** Keep the canonical order of formatted numeric pairs/triples within translated text. */
export function wrapOrderedNumerals(value: string) {
  const parts = value.split(/([+−-]?\d+(?:[.,]\d+)*(?:\s*\/\s*[+−-]?\d+(?:[.,]\d+)*)+)/);
  if (parts.length === 1) return value;
  return parts.map((part, index) => index % 2 === 0 ? part : <bdi dir="ltr" key={index}>{part}</bdi>);
}
