import { StatusPanel } from "@/components/shared/status-panel";
export default function Loading() {
  return (
    <StatusPanel
      title="Carregando contatos"
      description="Consultando seus envelopes."
      eyebrow="Carregando"
      tone="loading"
    />
  );
}
