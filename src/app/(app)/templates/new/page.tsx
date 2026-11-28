import { redirect } from "next/navigation";
import { UploadShell } from "@/components/envelopes/upload-shell";
import { getAuthSession } from "@/lib/auth/server";
import { supportsDirectUploads } from "@/lib/services/storage";
import { buildPendingUploadPrefix } from "@/lib/services/storage-keys";

export default async function NewTemplatePage() {
  const session = await getAuthSession();
  if (!session?.user.emailVerified) redirect("/login");
  return (
    <UploadShell
      templateMode
      directUploadPrefix={
        supportsDirectUploads()
          ? buildPendingUploadPrefix(session.user.id)
          : null
      }
    />
  );
}
