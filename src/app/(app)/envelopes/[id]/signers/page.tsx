import { notFound, redirect } from "next/navigation";

import { resolveContactSelection } from "@/lib/contacts";
import { SignersShell } from "@/components/envelopes/signers-shell";
import { getAuthSession } from "@/lib/auth/server";
import { getDb } from "@/lib/db/connection";
import { getDraftSignerStepDataForUser } from "@/lib/envelopes";

type SignersPageProps = {
  searchParams: Promise<{ recipient?: string | string[] }>;
  params: Promise<{
    id: string;
  }>;
};

export default async function SignersPage({
  params,
  searchParams,
}: SignersPageProps) {
  const { id } = await params;
  let record: Awaited<ReturnType<typeof getDraftSignerStepDataForUser>> = null;
  let initialState: "error" | undefined;
  let selectedContact: { name: string; email: string } | null = null;

  try {
    const session = await getAuthSession();
    record = session
      ? await getDraftSignerStepDataForUser(session.user.id, id, getDb())
      : null;
    const { recipient } = await searchParams;
    if (
      session?.user.emailVerified &&
      record?.status === "draft" &&
      record.signers.length === 0 &&
      record.copyRecipients.length === 0
    ) {
      selectedContact = await resolveContactSelection(
        session.user.id,
        recipient,
      );
    }
  } catch {
    initialState = "error";
  }

  if (!initialState) {
    if (!record) {
      notFound();
    }

    if (record.isTemplateDraft) redirect(`/envelopes/${id}/prepare`);
    if (record.status !== "draft") {
      redirect(`/envelopes/${id}`);
    }
  }

  return (
    <SignersShell
      envelopeId={id}
      initialState={initialState}
      key={id}
      record={record ?? undefined}
      selectedContact={selectedContact ?? undefined}
    />
  );
}
