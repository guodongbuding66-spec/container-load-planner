export const WORKBENCH_ROLES = ["quick", "pro", "packaging", "field", "enterprise", "developer"] as const;
export type RoleWorkbenchPreset = typeof WORKBENCH_ROLES[number];
