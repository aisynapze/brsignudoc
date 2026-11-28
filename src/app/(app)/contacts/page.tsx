import { ContactsShell } from "@/components/contacts/contacts-shell";
import { getAuthSession } from "@/lib/auth/server";
import {
  listContactBookForUser,
  type ContactWithDocuments,
} from "@/lib/contacts";
import { needsTwoFactorSetup } from "@/lib/sign-in-security";
import { getSettings } from "@/lib/settings";
import { redirect } from "next/navigation";

export default async function ContactsRoute() {
  const session = await getAuthSession();
  if (!session) redirect("/login");
  if (await needsTwoFactorSetup(await getSettings(), session.user))
    redirect("/two-step-setup");
  let contacts: ContactWithDocuments[] = [];
  let error = false;
  if (session.user.emailVerified) {
    try {
      contacts = await listContactBookForUser(session.user.id);
    } catch {
      error = true;
    }
  } else {
    error = true;
  }
  return <ContactsShell initialContacts={contacts} initialError={error} />;
}
