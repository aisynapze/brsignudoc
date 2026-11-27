export type BulkRow = {
  id: string;
  status: "draft" | "sent" | "completed" | "declined" | "voided";
  expired?: boolean;
};
export type BulkAction = "download" | "remind" | "delete";
export function eligibleBulkRows<T extends BulkRow>(
  rows: readonly T[], selected: readonly string[], action: BulkAction, ownerView: boolean,
): T[] {
  const ids = new Set(selected);
  return rows.filter(row => ids.has(row.id) && (
    action === "download" ? row.status === "completed" :
    ownerView && (action === "delete" ? row.status === "draft" : row.status === "sent" && !row.expired)
  ));
}
export type BulkOutcome = { id: string; state: "ok" | "refused" | "failed" | "unknown" };
/** Sequential requests avoid a burst of reminders or storage mutations. No automatic retries. */
export async function runBulkMutation(
  rows: readonly BulkRow[], action: Exclude<BulkAction, "download">,
  request: typeof fetch = fetch,
): Promise<BulkOutcome[]> {
  const outcomes: BulkOutcome[] = [];
  for (const row of rows) {
    try {
      const path = "/api/envelopes/" + encodeURIComponent(row.id) + (action === "remind" ? "/nudge" : "");
      const response = await request(path, { method: action === "remind" ? "POST" : "DELETE", credentials: "same-origin", redirect: "error" });
      const contentType = response.headers.get("content-type") ?? "";
      const state = response.ok
        ? contentType.includes("application/json") ? "ok" : "unknown"
        : [401, 403, 404, 409, 429].includes(response.status) ? "refused"
        : response.status >= 500 ? "unknown" : "failed";
      outcomes.push({ id: row.id, state });
    } catch {
      // A connection error cannot establish whether a server mutation committed.
      outcomes.push({ id: row.id, state: "unknown" });
    }
  }
  return outcomes;
}
