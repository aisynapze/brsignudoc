import { ActivityShell } from "@/components/activity/activity-shell";
import { getAuthSession } from "@/lib/auth/server";
import { listActivityForUser, type ActivityPage } from "@/lib/activity";
import { needsTwoFactorSetup } from "@/lib/sign-in-security";
import { getSettings } from "@/lib/settings";
import { redirect } from "next/navigation";

export default async function ActivityRoute() {
  const session = await getAuthSession();
  if (!session) redirect("/login");
  if (await needsTwoFactorSetup(await getSettings(), session.user))
    redirect("/two-step-setup");
  let page: ActivityPage = { items: [], nextCursor: null };
  let error = false;
  if (session.user.emailVerified) {
    try {
      page = await listActivityForUser(session.user.id);
    } catch {
      error = true;
    }
  } else {
    error = true;
  }
  return <ActivityShell initialPage={page} initialError={error} />;
}
