export type SetupStep = "organization" | "account" | "delivery";
export const SETUP_STEP_FIELDS = {
  organization: ["organizationName", "supportAddress"],
  account: ["fullName", "email", "password"],
  delivery: ["senderAddress", "setupToken"],
} as const;
export function setupSteps(isCreate: boolean): SetupStep[] {
  return isCreate
    ? ["organization", "account", "delivery"]
    : ["organization", "delivery"];
}
export function setupErrorStep(
  steps: readonly SetupStep[],
  errors: Record<string, unknown>,
): SetupStep | null {
  return (
    steps.find((step) =>
      SETUP_STEP_FIELDS[step].some(
        (field) => typeof errors[field] === "string" && errors[field] !== "",
      ),
    ) ?? null
  );
}

/** Only known first-run destinations are permitted after the server commits. */
export function setupSuccessPath(
  value: unknown,
): "/settings#organization" | "/login" | null {
  if (!value || typeof value !== "object" || !("redirectTo" in value))
    return null;
  return value.redirectTo === "/settings#organization" ||
    value.redirectTo === "/login"
    ? value.redirectTo
    : null;
}

export function setupRecoveryKind(
  status: number | null,
  body: unknown,
): "confirmed" | "retryable" | "reconcile" {
  if (status === 201 && setupSuccessPath(body)) return "confirmed";
  // A successful write with missing receipt, a connection failure or a
  // conflict may mean another setup request already committed.
  if (
    status === null ||
    status >= 500 ||
    status === 409 ||
    (status >= 200 && status < 300)
  )
    return "reconcile";
  return "retryable";
}
