import { SigningDoneShell } from "@/components/signing/signing-done-shell";
import { readSigningReceipt } from "@/lib/signing-receipt";

type SignDonePageProps = { params: Promise<{ token: string }> };

export default async function SignDonePage({ params }: SignDonePageProps) {
  const { token } = await params;
  const receipt = await readSigningReceipt(token, { kind: "email" }).catch(() => null);
  return <SigningDoneShell receipt={receipt} />;
}
