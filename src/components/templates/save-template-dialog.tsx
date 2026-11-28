"use client";

import { useId, useRef, useState, type FormEvent } from "react";

import { bulkMessage } from "@/lib/bulk-send-presentation";
import { ShellButton } from "@/components/shared/form-shell";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { MAX_TEMPLATE_ROLE_NAME_LENGTH } from "@/lib/schemas/template";

type SaveTemplateDialogProps = {
  envelopeId: string;
  /** What the template is called unless the sender changes it. */
  initialName: string;
  onCancel: () => void;
  onSaved: (templateName: string) => void;
  /** In signing order. The names only say whose place is being named. */
  signers: readonly {
    id: string;
    name: string;
    role?: "approver" | "signer";
  }[];
};

const genericError = "Algo deu errado. Tente novamente.";

/**
 * Asks what to call the template and each place in its signing order, then
 * saves the envelope as a template.
 */
export function SaveTemplateDialog({
  envelopeId,
  initialName,
  onCancel,
  onSaved,
  signers,
}: SaveTemplateDialogProps) {
  const formId = useId();
  const [name, setName] = useState(initialName);
  const [roleNames, setRoleNames] = useState(() =>
    signers.map((_, index) => `Signatário ${String(index + 1)}`),
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const saving = useRef(false);
  const [uncertain, setUncertain] = useState(false);

  const trimmedRoleNames = roleNames.map((roleName) => roleName.trim());
  const hasRepeatedRoleName =
    new Set(trimmedRoleNames.map((roleName) => roleName.toLowerCase())).size !==
    trimmedRoleNames.length;
  const canSave =
    name.trim().length > 0 &&
    trimmedRoleNames.every((roleName) => roleName.length > 0) &&
    !hasRepeatedRoleName;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!canSave || isSaving || uncertain || saving.current) {
      return;
    }

    saving.current = true;
    setErrorMessage(null);
    setIsSaving(true);

    try {
      const response = await fetch(`/api/envelopes/${envelopeId}/template`, {
        body: JSON.stringify({ name, roleNames: trimmedRoleNames }),
        headers: { "content-type": "application/json" },
        method: "POST",
      });
      const payload = (await response.json().catch(() => null)) as {
        error?: string;
        name?: string;
        templateId?: string;
      } | null;

      if (
        response.status >= 500 ||
        (response.ok &&
          (typeof payload?.templateId !== "string" ||
            !/^[a-zA-Z0-9_-]+$/.test(payload.templateId) ||
            payload.name !== name.trim()))
      ) {
        setUncertain(true);
        setErrorMessage(
          "Não foi possível confirmar a criação. Confira a lista de modelos antes de tentar novamente.",
        );
        return;
      }
      if (!response.ok) {
        setErrorMessage(
          payload?.error ? bulkMessage(payload.error) : genericError,
        );
        return;
      }

      onSaved(name.trim());
    } catch {
      setUncertain(true);
      setErrorMessage(
        "Não foi possível confirmar a criação. Confira a lista de modelos antes de tentar novamente.",
      );
    } finally {
      saving.current = false;
      setIsSaving(false);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !isSaving && !uncertain) {
          onCancel();
        }
      }}
    >
      <DialogContent className="max-w-lg sm:p-8" showCloseButton={false}>
        <form className="space-y-5" onSubmit={handleSubmit}>
          <DialogHeader className="space-y-3">
            <DialogTitle>Salvar como modelo</DialogTitle>
            <DialogDescription asChild>
              <div className="space-y-2 text-sm leading-6 text-(--secondary)">
                <p>
                  O modelo preserva o documento, a posição dos campos e a ordem
                  de assinatura. Não guarda nomes, e-mails nem respostas
                  preenchidas.
                </p>
              </div>
            </DialogDescription>
          </DialogHeader>

          <label className="grid gap-1.5" htmlFor={`${formId}-name`}>
            <span className="text-[0.8125rem] font-semibold text-(--secondary)">
              Nome do modelo
            </span>
            <input
              autoFocus
              className="field-input"
              disabled={isSaving || uncertain}
              id={`${formId}-name`}
              maxLength={160}
              onChange={(event) => {
                setErrorMessage(null);
                setName(event.target.value);
              }}
              type="text"
              value={name}
            />
          </label>

          <fieldset className="grid gap-3">
            <legend className="text-[0.9375rem] font-extrabold text-(--fg)">
              Quem assina
            </legend>
            <p className="text-[0.8125rem] leading-5 text-(--secondary)">
              Dê um nome a cada função na ordem de assinatura, como Cliente ou
              Locador. Informe quem ocupa cada função ao usar o modelo.
            </p>
            {signers.map((signer, index) => (
              <label
                className="well grid gap-1.5 px-4 py-3"
                htmlFor={`${formId}-role-${String(index)}`}
                key={signer.id}
              >
                <span className="text-[0.8125rem] font-semibold text-(--secondary)">
                  Signatário {index + 1}, neste documento: {signer.name}
                </span>
                <input
                  className="field-input"
                  disabled={isSaving || uncertain}
                  id={`${formId}-role-${String(index)}`}
                  maxLength={MAX_TEMPLATE_ROLE_NAME_LENGTH}
                  onChange={(event) => {
                    setErrorMessage(null);
                    setRoleNames((current) =>
                      current.map((roleName, roleIndex) =>
                        roleIndex === index ? event.target.value : roleName,
                      ),
                    );
                  }}
                  type="text"
                  value={roleNames[index] ?? ""}
                />
                {signer.role === "approver" ? (
                  <span className="text-xs text-(--tertiary)">
                    Aprova ou rejeita, sem campos.
                  </span>
                ) : null}
              </label>
            ))}
            {hasRepeatedRoleName ? (
              <p className="text-xs font-semibold text-(--danger)" role="alert">
                Use um nome de função diferente para cada signatário.
              </p>
            ) : null}
          </fieldset>

          {errorMessage ? (
            <div className="notice notice-danger" role="alert">
              <p>{errorMessage}</p>
            </div>
          ) : null}

          <div className="flex flex-col-reverse gap-3 pt-1 sm:flex-row sm:justify-end">
            <ShellButton
              disabled={isSaving || uncertain}
              onClick={onCancel}
              variant="secondary"
            >
              Cancelar
            </ShellButton>
            {uncertain ? (
              <ShellButton href="/templates" variant="secondary">
                Conferir modelos
              </ShellButton>
            ) : null}
            <ShellButton
              disabled={!canSave || uncertain}
              loading={isSaving}
              type="submit"
            >
              {isSaving ? "Salvando..." : "Salvar modelo"}
            </ShellButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
