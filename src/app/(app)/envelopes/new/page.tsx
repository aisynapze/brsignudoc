import { UploadShell } from "@/components/envelopes/upload-shell";
import { resolveContactSelection } from "@/lib/contacts";
import { getAuthSession } from "@/lib/auth/server";
import { supportsDirectUploads } from "@/lib/services/storage";
import { buildPendingUploadPrefix } from "@/lib/services/storage-keys";

export default async function NewEnvelopePage({
  searchParams,
}: {
  searchParams: Promise<{ recipient?: string | string[] }>;
}) {
  // On Vercel Blob the browser sends the PDF straight to storage, into this
  // user's pending folder. With local storage it goes through the app.
  const session = await getAuthSession();
  const { recipient } = await searchParams;
  const selected =
    session?.user.emailVerified && typeof recipient === "string"
      ? await resolveContactSelection(session.user.id, recipient)
      : null;

  return (
    <UploadShell
      directUploadPrefix={
        session && supportsDirectUploads()
          ? buildPendingUploadPrefix(session.user.id)
          : null
      }
      contactRecipientId={
        selected && typeof recipient === "string" ? recipient : undefined
      }
    />
  );
}
