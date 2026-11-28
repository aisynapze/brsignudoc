"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ChevronRight, Search, Users } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { LocalTime } from "@/components/shared/local-time";
import { Button } from "@/components/ui/button";
import { SearchInput } from "@/components/ui/search-input";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type {
  ContactDocumentStatus,
  ContactWithDocuments,
} from "@/lib/contacts";
import { describeStatusMix } from "@/lib/contact-words";
import { searchContacts } from "./contact-search";

const statuses: Record<ContactDocumentStatus, string> = {
  draft: "Rascunho",
  sent: "Em andamento",
  completed: "Concluído",
  declined: "Recusado",
  expired: "Expirado",
  voided: "Cancelado",
};
const roles = { signer: "Signatário", approver: "Aprovador", cc: "Cópia" };

function ContactDetails({ contact }: { contact: ContactWithDocuments }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button
          type="button"
          className="well flex w-full items-center gap-4 p-4 text-left hover:ring-1 hover:ring-(--border)"
        >
          <span className="shrink-0 rounded-xl bg-(--surface-strong) p-3">
            <Users size={20} aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1 break-words">
            <span className="block font-bold">{contact.name}</span>
            <span className="block text-sm text-(--secondary)">
              {contact.email}
            </span>
            <span className="mt-1 block text-xs text-(--secondary)">
              {contact.documentCount}{" "}
              {contact.documentCount === 1 ? "documento" : "documentos"} ·{" "}
              {contact.waitingOnContact} aguardando este contato
            </span>
          </span>
          <ChevronRight className="shrink-0" size={18} aria-hidden="true" />
        </button>
      </DialogTrigger>
      <DialogContent
        showCloseButton={false}
        className="max-h-[85dvh] overflow-y-auto sm:max-w-xl"
      >
        <DialogTitle>{contact.name}</DialogTitle>
        <DialogDescription>
          {contact.email} · {describeStatusMix(contact.statusMix)}
        </DialogDescription>
        <p className="text-sm text-(--secondary)">
          Último envio:{" "}
          {contact.lastSentAt === null ? (
            "ainda não enviado"
          ) : (
            <LocalTime timestamp={contact.lastSentAt} />
          )}
        </p>
        <h3 className="font-bold">Documentos recentes</h3>
        <div className="space-y-2">
          {contact.documents.map((document) => (
            <Link
              key={document.id}
              href={`/envelopes/${encodeURIComponent(document.id)}`}
              className="well block p-3 hover:ring-1 hover:ring-(--border)"
            >
              <p className="break-words font-semibold">{document.title}</p>
              <p className="text-sm text-(--secondary)">
                {roles[document.role]} · {statuses[document.status]}
                {document.waitingOnContact ? " · Aguardando este contato" : ""}
              </p>
              <p className="text-xs text-(--secondary)">
                <LocalTime
                  timestamp={document.sentAt ?? document.createdAt}
                  format="shortDateTime"
                />
              </p>
            </Link>
          ))}
        </div>
        {contact.documentCount > contact.documents.length ? (
          <p className="text-xs text-(--secondary)">
            Exibindo até 8 documentos recentes. Consulte Documentos para ver o
            restante.
          </p>
        ) : null}
        <Button asChild>
          <Link
            href={`/envelopes/new?recipient=${encodeURIComponent(contact.recipientId)}`}
          >
            Enviar um documento
          </Link>
        </Button>
        <DialogClose asChild>
          <Button variant="outline">Fechar</Button>
        </DialogClose>
      </DialogContent>
    </Dialog>
  );
}

export function ContactsShell({
  initialContacts,
  initialError,
}: {
  initialContacts: ContactWithDocuments[];
  initialError: boolean;
}) {
  const [contacts, setContacts] = useState(initialContacts);
  const [search, setSearch] = useState("");
  const [error, setError] = useState(initialError);
  const [busy, setBusy] = useState(false);
  const active = useRef<AbortController | null>(null);

  async function load() {
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setError(false);
    try {
      const next = await searchContacts(search, {
        documents: true,
        limit: 500,
        signal: controller.signal,
      });
      if (!controller.signal.aborted) setContacts(next);
    } catch {
      if (!controller.signal.aborted) {
        setContacts([]);
        setError(true);
      }
    } finally {
      if (active.current === controller) {
        active.current = null;
        setBusy(false);
      }
    }
  }
  useEffect(() => () => active.current?.abort(), []);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Contatos"
        description="Pessoas dos seus próprios envelopes. Os contatos são derivados dos destinatários atuais, sem uma agenda separada."
      />
      <section className="panel space-y-4 p-4 sm:p-6">
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            void load();
          }}
        >
          <div className="min-w-0 flex-1 space-y-1 text-sm font-semibold">
            <label htmlFor="contacts-search">Pesquisar contatos</label>
            <SearchInput
              id="contacts-search"
              value={search}
              maxLength={100}
              onValueChange={setSearch}
              placeholder="Nome ou e-mail"
            />
          </div>
          <Button type="submit" disabled={busy}>
            <Search aria-hidden="true" /> {busy ? "Pesquisando…" : "Pesquisar"}
          </Button>
        </form>
        {error ? (
          <p className="notice notice-danger" role="alert">
            Não foi possível carregar os contatos. Pesquise novamente.
          </p>
        ) : null}
        <div aria-busy={busy} className="space-y-2">
          <p role="status" className="text-sm text-(--secondary)">
            {contacts.length === 500
              ? "Até 500 resultados recentes; pesquise para encontrar outros contatos."
              : `${contacts.length} ${contacts.length === 1 ? "contato" : "contatos"}`}
          </p>
          {contacts.map((contact) => (
            <ContactDetails
              key={contact.email.toLowerCase()}
              contact={contact}
            />
          ))}
          {!contacts.length && !error && !busy ? (
            <p className="py-8 text-center text-(--secondary)">
              Nenhum contato encontrado.
            </p>
          ) : null}
        </div>
      </section>
    </div>
  );
}
