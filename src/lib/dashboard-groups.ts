type DocumentDate = { createdAt?: number; createdAtLabel: string };

/** Preserve the server's page order and group only rows actually loaded.
 * The UTC day matches the existing dashboard's date labels. */
export function groupDashboardDocuments<T extends DocumentDate>(
  documents: readonly T[],
): { key: string; label: string; documents: T[] }[] {
  const groups = new Map<
    string,
    { key: string; label: string; documents: T[] }
  >();
  for (const document of documents) {
    const key =
      document.createdAt === undefined
        ? document.createdAtLabel
        : new Date(document.createdAt * 1000).toISOString().slice(0, 10);
    const group = groups.get(key);
    if (group) group.documents.push(document);
    else
      groups.set(key, {
        key,
        label: document.createdAtLabel,
        documents: [document],
      });
  }
  return [...groups.values()];
}
