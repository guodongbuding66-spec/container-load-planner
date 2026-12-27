// A localized browser filename never changes the payload's schema, IDs or enums.
// Keep the reference short and separate so a long label cannot erase the revision.
export function downloadName(label: string, extension: "json" | "xlsx" | "csv" | "pdf", reference = "") {
  const clean = (text: string, limit: number) => {
    const readable = text.normalize("NFC").replace(/[^\p{L}\p{M}\p{N} _()·×.-]+/gu, " ").replace(/\s+/g, " ").trim();
    return Array.from(readable).slice(0, limit).join("").replace(/[ .]+$/, "");
  };
  const name = clean(label, 66);
  const id = clean(reference, 55);
  return ["CargoFit", name, id].filter(Boolean).join(" - ") + "." + extension;
}
