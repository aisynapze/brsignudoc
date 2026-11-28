import type { Contact, ContactWithDocuments } from "@/lib/contacts";

export async function searchContacts(
  search: string,
  options: { documents: true; limit: number; signal?: AbortSignal },
): Promise<ContactWithDocuments[]>;
export async function searchContacts(
  search: string,
  options: { documents: false; limit: number; signal?: AbortSignal },
): Promise<Contact[]>;
export async function searchContacts(
  search: string,
  options: { documents: boolean; limit: number; signal?: AbortSignal },
): Promise<Contact[]> {
  const response = await fetch("/api/contacts", {
    method: "POST",
    cache: "no-store",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      search,
      limit: options.limit,
      documents: options.documents,
    }),
    signal: options.signal,
  });
  if (!response.ok) throw new Error("contacts");
  const payload = (await response.json()) as { contacts: Contact[] };
  return payload.contacts;
}
