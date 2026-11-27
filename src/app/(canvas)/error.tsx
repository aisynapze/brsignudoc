"use client";

import { StatusPanel } from "@/components/shared/status-panel";

export default function CanvasError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <StatusPanel
        description="Ocorreu um erro ao abrir o documento. Tente novamente."
        footer={
          <button
            className="btn-quiet min-h-11 px-5"
            onClick={reset}
            type="button"
          >
            Recarregar editor
          </button>
        }
        title="Não foi possível abrir o documento."
        tone="error"
      />
    </div>
  );
}
