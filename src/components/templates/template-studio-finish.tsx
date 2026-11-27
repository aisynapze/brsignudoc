"use client";
import { useState } from "react";
import { ShellButton } from "@/components/shared/form-shell";
import { PageHeader } from "@/components/shared/page-header";
import type { ReviewEnvelopeData } from "@/lib/envelopes";

export function TemplateStudioFinish({record}: {record: ReviewEnvelopeData}) {
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [saved,setSaved]=useState<string | null>(null);
  async function save() {
    if (busy || saved) return;
    setBusy(true); setError("");
    try {
      const response=await fetch(`/api/envelopes/${record.envelopeId}/template`, {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:record.title,roleNames:record.signers.map(role=>role.name)})});
      const result=await response.json();
      if (!response.ok || typeof result.templateId!=="string") throw new Error(result.error ?? "Não foi possível salvar o modelo.");
      setSaved(result.templateId);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Não foi possível salvar o modelo.");
    } finally {setBusy(false);}
  }
  return <div className="space-y-5">
    <PageHeader title="Revisar modelo" description="Confira as funções e os campos. Nenhum documento será enviado."/>
    <section className="panel space-y-5 p-6">
      <h2 className="text-xl font-semibold break-words">{record.title}</h2>
      <p className="text-sm text-(--secondary)">{record.filename} · {record.pageCount} página(s)</p>
      <ul className="space-y-3">{record.signers.map(role=><li key={role.id} className="well p-4"><p className="font-semibold">{role.order}. {role.name}</p><p className="text-sm text-(--secondary)">{role.fieldSummaries.length} campo(s)</p></li>)}</ul>
      {error && <p role="alert" className="notice notice-danger">{error}</p>}
      {saved ? <div className="space-y-4"><p role="status" className="notice notice-success">Modelo salvo. O rascunho de origem foi preservado; você pode excluí-lo em Documentos.</p><ShellButton href={`/templates/${saved}`}>Abrir modelo</ShellButton></div> : <div className="flex flex-wrap gap-3"><ShellButton href={`/envelopes/${record.envelopeId}/prepare`} variant="secondary">Voltar aos campos</ShellButton><ShellButton onClick={()=>void save()} disabled={busy || record.isEmpty}>{busy?"Salvando...":"Salvar modelo"}</ShellButton></div>}
    </section>
  </div>;
}
