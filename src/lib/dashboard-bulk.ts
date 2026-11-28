export type BulkRow = {
  id: string;
  status: "draft" | "sent" | "completed" | "declined" | "voided";
  expired?: boolean;
  delivery?: "email" | "embedded";
};
export type BulkAction = "download" | "remind" | "delete";
export function eligibleBulkRows<T extends BulkRow>(
  rows: readonly T[],
  selected: readonly string[],
  action: BulkAction,
  ownerView: boolean,
): T[] {
  const ids = new Set(selected);
  return rows.filter(
    (row) =>
      ids.has(row.id) &&
      (action === "download"
        ? row.status === "completed"
        : ownerView &&
          (action === "delete"
            ? row.status === "draft"
            : row.status === "sent" &&
              !row.expired &&
              row.delivery !== "embedded")),
  );
}
export type BulkOutcome = {
  id: string;
  state: "ok" | "refused" | "failed" | "unknown";
};
/** Sequential requests avoid a burst of reminders or storage mutations. No automatic retries. */
export async function runBulkMutation(
  rows: readonly BulkRow[],
  action: Exclude<BulkAction, "download">,
  request: typeof fetch = fetch,
  onOutcome?: (outcome: BulkOutcome, completed: number, total: number) => void,
): Promise<BulkOutcome[]> {
  const outcomes: BulkOutcome[] = [];
  const targets = [...new Map(rows.map((row) => [row.id, row])).values()];
  for (const row of targets) {
    try {
      const path =
        "/api/envelopes/" +
        encodeURIComponent(row.id) +
        (action === "remind" ? "/nudge" : "");
      const response = await request(path, {
        method: action === "remind" ? "POST" : "DELETE",
        credentials: "same-origin",
        redirect: "error",
      });
      const contentType = response.headers.get("content-type") ?? "";
      let state: BulkOutcome["state"];
      if (response.ok) {
        const body: unknown = contentType.includes("application/json")
          ? await response.json().catch(() => null)
          : null;
        const key = action === "delete" ? "deletedEnvelopeId" : "envelopeId";
        state =
          body !== null &&
          typeof body === "object" &&
          key in body &&
          (body as Record<string, unknown>)[key] === row.id
            ? "ok"
            : "unknown";
      } else {
        state = [401, 403, 404, 409, 429].includes(response.status)
          ? "refused"
          : response.status >= 500
            ? "unknown"
            : "failed";
      }
      outcomes.push({ id: row.id, state });
    } catch {
      // A connection error cannot establish whether a server mutation committed.
      outcomes.push({ id: row.id, state: "unknown" });
    }
    onOutcome?.(outcomes.at(-1)!, outcomes.length, targets.length);
  }
  return outcomes;
}

/** A confirmation is bound to the exact visible and still eligible targets. */
export function resolveConfirmedBulkRows<T extends BulkRow>(
  rows: readonly T[],
  confirmed: readonly string[],
  action: BulkAction,
  ownerView: boolean,
): T[] | null {
  const ids = new Set(confirmed);
  const targets = eligibleBulkRows(rows, confirmed, action, ownerView);
  return ids.size > 0 &&
    ids.size === confirmed.length &&
    targets.length === ids.size &&
    new Set(targets.map((row) => row.id)).size === ids.size
    ? targets
    : null;
}

export function summarizeBulkOutcomes(outcomes: readonly BulkOutcome[]) {
  const counts = { ok: 0, refused: 0, failed: 0, unknown: 0 };
  for (const outcome of outcomes) counts[outcome.state]++;
  return counts;
}

export function selectableDashboardIds(
  rows: readonly BulkRow[],
  blocked: readonly string[],
): string[] {
  const excluded = new Set(blocked);
  return [
    ...new Set(rows.map((row) => row.id).filter((id) => !excluded.has(id))),
  ];
}
