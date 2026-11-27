export type SetupStep = "organization" | "account" | "delivery";
export const SETUP_STEP_FIELDS = {
  organization: ["organizationName", "supportAddress"],
  account: ["fullName", "email", "password"],
  delivery: ["senderAddress", "setupToken"],
} as const;
export function setupSteps(isCreate: boolean): SetupStep[] {
  return isCreate ? ["organization", "account", "delivery"] : ["organization", "delivery"];
}
export function setupErrorStep(steps: readonly SetupStep[], errors: Record<string, unknown>): SetupStep | null {
  return steps.find(step => SETUP_STEP_FIELDS[step].some(field => typeof errors[field] === "string" && errors[field] !== "")) ?? null;
}
