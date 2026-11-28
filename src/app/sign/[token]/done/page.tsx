import { SigningDoneShell } from "@/components/signing/signing-done-shell";
import { readCompletedProviderReceipt,readSigningReceipt } from "@/lib/signing-receipt";

type SignDonePageProps = { params: Promise<{ token: string }>; searchParams?:Promise<{providerReceipt?:string|string[]}> };

export default async function SignDonePage({ params,searchParams }: SignDonePageProps) {
  const { token } = await params;
  const providerReceipt=(await searchParams)?.providerReceipt;
  const receipt = await (token==="completed"&&typeof providerReceipt==="string"?readCompletedProviderReceipt(providerReceipt):readSigningReceipt(token,{kind:"email"})).catch(()=>null);
  return <SigningDoneShell receipt={receipt} />;
}
