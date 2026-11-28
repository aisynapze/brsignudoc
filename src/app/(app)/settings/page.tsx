import { OrganizationSettings } from "@/components/settings/organization-settings";
import { SettingsNavigation } from "@/components/settings/settings-navigation";
import { SettingsShell } from "@/components/settings/settings-shell";
import { UpdatesPanel } from "@/components/settings/updates-panel";
import { InstallationReadinessPanel } from "@/components/settings/installation-readiness-panel";
import { readInstallationReadiness } from "@/lib/installation-readiness-server";
import { isAdminUser } from "@/lib/auth/admin";
import { accountClosureBlock } from "@/lib/account";
import { getAuthSession } from "@/lib/auth/server";
import { readSsoConfig } from "@/lib/auth/sso";
import { toOrganizationSettingsView } from "@/lib/organization-settings";
import {
  getSettings,
  readStoredSettings,
  resolveSettings,
} from "@/lib/settings";
import { userHasPassword, usesTwoFactor } from "@/lib/sign-in-security";
import { getUpdateStatus } from "@/lib/software-update";

export default async function SettingsPage() {
  const session = await getAuthSession();
  const [isAdmin, settings, closureBlockedReason, hasPassword] =
    await Promise.all([
      session ? isAdminUser(session.user.id) : false,
      getSettings(),
      session ? accountClosureBlock(session.user).catch(() => null) : null,
      session ? userHasPassword(session.user.id) : false,
    ]);
  const sso = readSsoConfig();
  const readiness = isAdmin ? await readInstallationReadiness() : null;
  const organization = isAdmin
    ? toOrganizationSettingsView(resolveSettings(await readStoredSettings()))
    : null;

  return (
    <div className="grid min-w-0 grid-cols-1 gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
      <SettingsNavigation
        admin={isAdmin}
        hosted={organization?.hosted ?? false}
      />
      <div className="min-w-0 space-y-8 [&_[id]]:scroll-mt-28 [&_button]:max-w-full [&_button]:min-w-0 [&_button]:whitespace-normal [&_button]:break-words [&_button]:text-center [&_fieldset]:min-w-0 [&_select]:min-w-0 [&_select]:max-w-full">
        <SettingsShell
          closureBlockedReason={closureBlockedReason}
          initialProfile={{
            email: session?.user.email ?? "",
            fullName: session?.user.name ?? "",
          }}
          twoFactor={{
            enabled: session ? usesTwoFactor(session.user) : false,
            hasPassword,
            required: settings.requireTwoFactor,
            ssoProviderName: sso?.name ?? null,
          }}
        />
        {organization ? (
          <OrganizationSettings
            // Read fresh, not from the short-lived cache, so the form never
            // shows a value that was just replaced.
            initialSettings={organization}
          />
        ) : null}
        {readiness ? <InstallationReadinessPanel report={readiness} /> : null}
        {isAdmin ? (
          <UpdatesPanel initialStatus={getUpdateStatus(null)} />
        ) : null}
      </div>
    </div>
  );
}
