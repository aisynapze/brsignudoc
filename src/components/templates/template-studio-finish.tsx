"use client";

import { useRef, useState } from "react";
import { useHydrated } from "@/lib/use-hydrated";
import { ShellButton } from "@/components/shared/form-shell";
import { PageHeader } from "@/components/shared/page-header";
import { formatBrCount } from "@/lib/locale";
import { MAX_TEMPLATE_ROLE_NAME_LENGTH } from "@/lib/schemas/template";
import type { ReviewEnvelopeData } from "@/lib/envelopes";

export function TemplateStudioFinish({
  record,
}: {
  record: ReviewEnvelopeData;
}) {
  const hydrated = useHydrated();
  const [name, setName] = useState(record.title);
  const [roleNames, setRoleNames] = useState(() =>
    record.signers.map((role) => role.name),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [uncertain, setUncertain] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const sending = useRef(false);
  const trimmed = roleNames.map((value) => value.trim());
  const duplicates =
    new Set(trimmed.map((value) => value.toLocaleLowerCase("pt-BR"))).size !==
    trimmed.length;
  const valid =
    name.trim().length > 0 &&
    trimmed.every(Boolean) &&
    !duplicates &&
    !record.isEmpty &&
    trimmed.length > 0;
  const locked = !hydrated || busy || uncertain || Boolean(saved);
  async function save() {
    if (!valid || locked || sending.current) return;
    sending.current = true;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(
        "/api/envelopes/" + encodeURIComponent(record.envelopeId) + "/template",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ name: name.trim(), roleNames: trimmed }),
        },
      );
      const result = await response.json().catch(() => null);
      if (!response.ok) {
        if (response.status >= 500) {
          setUncertain(true);
          setError(
            "Não foi possível confirmar o salvamento. Confira seus modelos antes de repetir.",
          );
        } else setError(result?.error ?? "Não foi possível salvar o modelo.");
        return;
      }
      if (
        typeof result?.templateId !== "string" ||
        !/^[-A-Za-z0-9_]+$/.test(result.templateId)
      ) {
        setUncertain(true);
        setError("Salvamento não confirmado. Confira seus modelos.");
        return;
      }
      setSaved(result.templateId);
    } catch {
      setUncertain(true);
      setError(
        "A conexão foi interrompida. Confira seus modelos antes de repetir.",
      );
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }
  return (
    <div className="space-y-5">
      <PageHeader
        title="Revisar modelo"
        description="Confira as funções e os campos. Nenhum documento será enviado."
      />
      <form
        className="panel space-y-5 p-5 sm:p-7"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <label className="grid gap-1.5 text-sm font-medium">
          Nome do modelo
          <input
            className="field-input"
            required
            maxLength={160}
            value={name}
            disabled={locked}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <p className="text-sm text-(--secondary)">
          {record.filename} ·{" "}
          {formatBrCount(record.pageCount, "página", "páginas")}
        </p>
        <fieldset disabled={locked} className="grid gap-3 min-w-0">
          <legend className="mb-2 font-semibold">Funções do modelo</legend>
          {record.signers.map((role, index) => (
            <label className="well grid gap-2 p-4" key={role.id}>
              <span className="text-sm font-medium">Função {role.order}</span>
              <input
                aria-label={"Nome da função " + role.order}
                className="field-input"
                maxLength={MAX_TEMPLATE_ROLE_NAME_LENGTH}
                value={roleNames[index]}
                required
                onChange={(event) =>
                  setRoleNames((current) =>
                    current.map((value, i) =>
                      i === index ? event.target.value : value,
                    ),
                  )
                }
              />
              <span className="text-sm text-(--secondary)">
                {formatBrCount(role.fieldSummaries.length, "campo", "campos")}
              </span>
            </label>
          ))}
        </fieldset>
        {duplicates ? (
          <p role="alert" className="notice notice-danger">
            Use nomes distintos para cada função.
          </p>
        ) : null}
        {record.isEmpty ? (
          <p className="notice notice-warning">
            Insira os campos do documento antes de salvar o modelo.
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="notice notice-danger">
            {error}
          </p>
        ) : null}
        {saved ? (
          <div className="space-y-3">
            <p role="status" className="notice notice-success">
              Modelo salvo. O rascunho de origem foi preservado.
            </p>
            <ShellButton href={"/templates/" + saved}>Abrir modelo</ShellButton>
            <ShellButton href="/templates" variant="secondary">
              Todos os modelos
            </ShellButton>
          </div>
        ) : (
          <div className="flex flex-wrap gap-3">
            <ShellButton
              disabled={busy}
              href={"/envelopes/" + record.envelopeId + "/prepare"}
              variant="secondary"
            >
              Voltar aos campos
            </ShellButton>
            {uncertain ? (
              <ShellButton href="/templates">Conferir meus modelos</ShellButton>
            ) : (
              <ShellButton
                type="submit"
                loading={busy}
                disabled={!valid || locked}
              >
                Salvar modelo
              </ShellButton>
            )}
          </div>
        )}
      </form>
    </div>
  );
}
