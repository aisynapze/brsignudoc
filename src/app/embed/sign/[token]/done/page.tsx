import { SigningDoneShell } from "@/components/signing/signing-done-shell";
import { parseEmbedOrigin } from "@/lib/embed-origin";
import { readSigningReceipt } from "@/lib/signing-receipt";

type EmbedSignDonePageProps = {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ origin?: string | string[] }>;
};

export default async function EmbedSignDonePage({
  params,
  searchParams,
}: EmbedSignDonePageProps) {
  const { token } = await params;
  const { origin: rawOrigin } = await searchParams;
  const origin = parseEmbedOrigin(
    typeof rawOrigin === "string" ? rawOrigin : undefined,
  );
  const receipt = origin
    ? await readSigningReceipt(token, { kind: "embedded", origin }).catch(
        () => null,
      )
    : null;
  return <SigningDoneShell embedded receipt={receipt} />;
}
