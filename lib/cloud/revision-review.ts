/** Explicit approval is scoped to the exact observed head, not merely a project name. */
export type RevisionTarget = { id: string; head: string };
export function revisionReviewKey(target: RevisionTarget | undefined): string | null {
  return target?.id && target.head ? JSON.stringify([target.id, target.head]) : null;
}
export function reviewedRevision(target: RevisionTarget | undefined, approved: string | null): boolean {
  const key = revisionReviewKey(target);
  return key !== null && key === approved;
}
