"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type { Contact } from "@/lib/contacts";
import { searchContacts } from "./contact-search";

/** Explicit selection; never persists a contact or copies channel permissions. */
export function ContactInput({
  disabled,
  label,
  onSelect,
}: {
  disabled?: boolean;
  label: string;
  onSelect: (contact: Pick<Contact, "name" | "email">) => void;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setBusy(true);
      setError(false);
      void searchContacts(search, {
        documents: false,
        limit: 8,
        signal: controller.signal,
      })
        .then((result) => {
          if (!controller.signal.aborted) setContacts(result);
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setContacts([]);
            setError(true);
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) setBusy(false);
        });
    }, 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, search]);

  function changeOpen(next: boolean) {
    setOpen(next);
    setSearch("");
    setContacts([]);
    setError(false);
    setBusy(next);
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled}
          aria-label={label}
        >
          Buscar contato
        </Button>
      </DialogTrigger>
      <DialogContent
        showCloseButton={false}
        className="max-h-[85dvh] overflow-y-auto sm:max-w-lg"
      >
        <DialogTitle>Escolher contato</DialogTitle>
        <DialogDescription>
          Use apenas o nome e e-mail de um destinatário existente. Confirme as
          permissões de envio separadamente.
        </DialogDescription>
        <label className="block text-sm font-semibold">
          Pesquisar por nome ou e-mail
          <input
            className="field-input mt-1 w-full"
            type="search"
            maxLength={100}
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setContacts([]);
              setBusy(true);
              setError(false);
            }}
          />
        </label>
        {error ? (
          <p role="alert">
            Não foi possível buscar contatos. Altere a pesquisa ou feche e tente
            novamente.
          </p>
        ) : null}
        <div className="space-y-2" aria-busy={busy}>
          {!contacts.length && !busy && !error ? (
            <p className="text-sm text-(--secondary)">
              Nenhum contato encontrado.
            </p>
          ) : null}
          {contacts.map((contact) => (
            <button
              type="button"
              className="well block w-full break-words p-3 text-left hover:ring-1 hover:ring-(--border)"
              key={contact.email.toLowerCase()}
              onClick={() => {
                onSelect({ name: contact.name, email: contact.email });
                changeOpen(false);
              }}
            >
              <span className="block font-semibold">{contact.name}</span>
              <span className="text-sm text-(--secondary)">
                {contact.email}
              </span>
            </button>
          ))}
        </div>
        <DialogClose asChild>
          <Button variant="outline">Cancelar</Button>
        </DialogClose>
      </DialogContent>
    </Dialog>
  );
}
