import { notFound, redirect } from "next/navigation";
import { getAuthSession } from "@/lib/auth/server";
import { getTemplateDetailForUser } from "@/lib/templates";
import { TemplateDetail } from "@/components/templates/template-detail";

export default async function TemplatePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getAuthSession();
  if (!session) redirect("/login");
  if (!session.user.emailVerified) notFound();
  const template = await getTemplateDetailForUser(
    session.user.id,
    (await params).id,
  );
  if (!template) notFound();
  return <TemplateDetail template={template} />;
}
