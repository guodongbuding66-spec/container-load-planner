/** Business spreadsheets never contain editable print artwork. The regular
 * workbench, workspace restore, and import validation use the full parser. */
export function parseShippingMark(mark:unknown):undefined {
  if (mark !== undefined) throw new Error("unexpected-manifest-mark");
  return undefined;
}
