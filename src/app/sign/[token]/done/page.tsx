import { SigningDoneShell } from "@/components/signing/signing-done-shell";
import {
  readCompletedProviderReceipt,
  readSigningReceipt,
} from "@/lib/signing-receipt";

type SignDonePageProps = { params: Promise<{ token: string }> };

export default async function SignDonePage({ params }: SignDonePageProps) {
  const { token } = await params;
  const receipt = await (
    /^[A-Za-z0-9_-]{32}$/.test(token)
      ? readCompletedProviderReceipt(token)
      : readSigningReceipt(token, { kind: "email" })
  ).catch(() => null);
  return <SigningDoneShell receipt={receipt} />;
}
