/** Navigation policy only: no solver or draft mutation. */
export type WorkflowStep = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
export const EXPERT_STEPS = [1,2,3,4,5,6,7,8] as const;
export const SIMPLE_STEPS = [1,3,7] as const;
export function isSimpleStep(step: WorkflowStep): boolean {
  return SIMPLE_STEPS.some(id=>id===step);
}
export function navigationMode(simple: boolean, step: WorkflowStep): boolean {
  return simple && isSimpleStep(step);
}
export function modeSwitchTarget(simple: boolean, step: WorkflowStep): WorkflowStep {
  return !simple && !isSimpleStep(step) ? 3 : step;
}
export function stepAvailability(step: WorkflowStep, current: WorkflowStep, maxUnlocked: number): 'current'|'available'|'locked' {
  return step===current?'current':step<=Math.max(current,maxUnlocked)?'available':'locked';
}
