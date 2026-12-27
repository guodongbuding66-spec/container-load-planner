// Keep private share tokens in the browser fragment, never in route queries.
export const CLOUD_RETURN = "#cloudPayment=return";

export function isWorkbenchFragment(hash: string) {
  return hash === CLOUD_RETURN || /^#cloudShare=[\w-]{43}$/.test(hash);
}

export function workbenchLink(origin: string, hash: string) {
  if (!isWorkbenchFragment(hash)) throw new Error("Invalid workbench fragment");
  return new URL("/app" + hash, origin).href;
}
