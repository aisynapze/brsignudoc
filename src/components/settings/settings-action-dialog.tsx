"use client";

import { useRef, useState, type ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

/** Shared accessible confirmation for settings mutations. Callers own
 * the API and authorization. Keep the dialog open on rejection. */
export function SettingsActionDialog({
  title,
  description,
  confirmLabel,
  pendingLabel = "Processando…",
  danger = false,
  onClose,
  onConfirm,
  children,
  disabled = false,
}: {
  title: string;
  description: string;
  confirmLabel: string;
  pendingLabel?: string;
  danger?: boolean;
  onClose: () => void;
  onConfirm: () => Promise<boolean>;
  children?: ReactNode;
  disabled?: boolean;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  const running = useRef(false);
  const cancelRef = useRef<HTMLButtonElement>(null);
  async function confirm() {
    if (running.current || disabled) return;
    running.current = true;
    setPending(true);
    setError(false);
    try {
      if (await onConfirm()) onClose();
      else setError(true);
    } catch {
      setError(true);
    } finally {
      running.current = false;
      setPending(false);
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !running.current) onClose();
      }}
    >
      <DialogContent
        showCloseButton={!pending}
        onOpenAutoFocus={(event) => {
          if (danger) {
            event.preventDefault();
            cancelRef.current?.focus();
          }
        }}
        onEscapeKeyDown={(event) => {
          if (running.current) event.preventDefault();
        }}
        onPointerDownOutside={(event) => {
          if (running.current) event.preventDefault();
        }}
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto motion-reduce:animate-none"
      >
        <DialogHeader>
          {danger ? (
            <span className="mb-1 flex size-11 items-center justify-center rounded-xl bg-(--surface) text-(--danger)">
              <AlertTriangle aria-hidden="true" className="size-5" />
            </span>
          ) : null}
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void confirm();
          }}
        >
          {children ? (
            <fieldset disabled={pending} className="grid min-w-0 gap-2">
              {children}
            </fieldset>
          ) : null}
          {error ? (
            <p className="notice notice-danger" role="alert">
              Não foi possível concluir a alteração. Confira os dados e tente
              novamente.
            </p>
          ) : null}
          <DialogFooter>
            <Button
              ref={cancelRef}
              type="button"
              variant="outline"
              disabled={pending}
              onClick={onClose}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              variant={danger ? "destructive" : "default"}
              disabled={pending || disabled}
            >
              {pending ? pendingLabel : confirmLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
