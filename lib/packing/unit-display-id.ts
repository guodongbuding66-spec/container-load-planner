/** Short human-readable serials. Keep original identifiers in bindings and backups. */
export function unitDisplayId(id:string){
  return id.replace(/^floor-pallet-(\d+)$/, "#$1");
}
