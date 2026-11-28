"use client";

import { useEffect, useRef, useState } from "react";
import { SettingsActionDialog } from "./settings-action-dialog";
import { useHydrated } from "@/lib/use-hydrated";

// The sites allowed to show SignuDoc's signing page inside their own pages
// (embedded signing, through the API). Administrators only.

import { settingsErrorMessage } from "@/lib/settings-error-message";

const GENERIC_ERROR_MESSAGE = "Algo deu errado. Tente novamente.";
const EMBED_DOCS_URL =
  "https://github.com/NYLLON-SOFTWARE/SignuDoc/blob/main/docs/api.md#embedded-signing";

type Payload = {
  error?: string;
  origin?: string;
  origins?: Array<{ createdAt: number; origin: string }>;
} | null;

type Change = { method: "DELETE" | "POST"; origin: string };

export function EmbeddingPanel() {
  const hydrated = useHydrated();
  const [refreshing, setRefreshing] = useState(true);
  const [origins, setOrigins] = useState<string[] | null>(null);
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  // Why the list did not load, kept apart from the errors of a change so
  // that adding or removing a site does not hide it, with a way to retry.
  const [listError, setListError] = useState<string | null>(null);
  // What is being changed, so each button names only its own change.
  const [pending, setPending] = useState<Change | null>(null);
  const [revision, setRevision] = useState(0);
  const [removing, setRemoving] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const busy = useRef(false);

  useEffect(() => {
    const controller = new AbortController();

    void (async () => {
      try {
        const response = await fetch("/api/admin/embed-origins", {
          cache: "no-store",
          signal: controller.signal,
        });
        const payload = (await response.json().catch(() => null)) as Payload;

        if (!controller.signal.aborted) {
          if (response.ok && Array.isArray(payload?.origins)) {
            setOrigins(payload.origins.map((entry) => entry.origin));
            setListError(null);
          } else {
            setListError(settingsErrorMessage(payload?.error));
          }
        }
      } catch {
        if (!controller.signal.aborted) {
          setListError(GENERIC_ERROR_MESSAGE);
        }
      } finally {
        if (!controller.signal.aborted) setRefreshing(false);
      }
    })();

    return () => {
      controller.abort();
    };
  }, [revision]);

  async function change(method: Change["method"], origin: string) {
    if (
      !hydrated ||
      refreshing ||
      busy.current ||
      origins === null ||
      listError
    )
      return false;
    busy.current = true;
    setPending({ method, origin });
    setError(null);
    setNotice("");

    try {
      const response = await fetch(
        method === "DELETE"
          ? `/api/admin/embed-origins?${new URLSearchParams({ origin }).toString()}`
          : "/api/admin/embed-origins",
        method === "DELETE"
          ? { method }
          : {
              body: JSON.stringify({ origin }),
              headers: { "content-type": "application/json" },
              method,
            },
      );
      const payload = (await response.json().catch(() => null)) as Payload;

      if (response.status >= 500) {
        setListError(
          "Alteração sem confirmação. Atualize a lista antes de tentar novamente.",
        );
        return false;
      }
      if (!response.ok) {
        setError(settingsErrorMessage(payload?.error));
        return false;
      }

      // The list changes at once, in case reading it again fails.
      if (method === "POST") {
        const added = payload?.origin ?? origin;

        setValue("");
        setOrigins((current) =>
          current && !current.includes(added) ? [...current, added] : current,
        );
      } else {
        setOrigins((current) =>
          current ? current.filter((listed) => listed !== origin) : current,
        );
      }

      setRefreshing(true);
      setRevision((current) => current + 1);
      setNotice(
        method === "POST" ? "Site autorizado." : "Autorização removida.",
      );
      return true;
    } catch {
      setListError(
        "Alteração sem confirmação. Atualize a lista antes de tentar novamente.",
      );
      return false;
    } finally {
      busy.current = false;
      setPending(null);
    }
  }

  return (
    <div className="space-y-5 border-t border-(--border) pt-8">
      <div className="space-y-2">
        <h3 className="text-lg font-extrabold tracking-[-0.02em] text-(--fg)">
          Assinatura incorporada
        </h3>
        <p className="max-w-2xl text-sm leading-6 text-(--secondary)">
          Permita que um aplicativo exiba a página de assinatura no próprio
          site, para envelopes enviados pela API com{" "}
          <a
            className="font-semibold text-(--accent) underline-offset-4 hover:underline"
            href={EMBED_DOCS_URL}
            rel="noreferrer"
            target="_blank"
          >
            entrega incorporada
          </a>
          . Esses envelopes não geram convites por e-mail: o aplicativo
          autentica e identifica a pessoa. Autorize apenas sites confiáveis. As
          demais páginas da plataforma continuam protegidas contra incorporação.
        </p>
      </div>

      <form
        className="flex max-w-xl flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          void change("POST", value.trim());
        }}
      >
        <label className="grid min-w-0 flex-1 gap-1.5">
          <span className="text-[0.8125rem] font-semibold text-(--secondary)">
            Site
          </span>
          <input
            autoComplete="off"
            className="field-input"
            disabled={
              !hydrated || refreshing || pending !== null || Boolean(listError)
            }
            inputMode="url"
            name="embed-origin"
            onChange={(event) => setValue(event.target.value)}
            placeholder="https://app.example.com"
            value={value}
          />
        </label>
        <button
          className="btn-quiet min-h-12 px-5 text-sm"
          disabled={
            !hydrated ||
            refreshing ||
            pending !== null ||
            origins === null ||
            Boolean(listError) ||
            value.trim().length === 0
          }
          type="submit"
        >
          {pending?.method === "POST" ? "Adicionando..." : "Autorizar site"}
        </button>
      </form>
      {notice ? (
        <p role="status" className="text-sm text-(--secondary)">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p className="notice notice-danger max-w-2xl" role="alert">
          {error}
        </p>
      ) : null}

      {listError ? (
        <div
          className="notice notice-danger flex max-w-2xl flex-wrap items-center justify-between gap-2"
          role="alert"
        >
          <span>
            {origins === null
              ? `Não foi possível carregar os sites autorizados. ${listError}`
              : `A lista pode estar desatualizada. ${listError}`}
          </span>
          <button
            className="btn-quiet"
            disabled={refreshing}
            onClick={() => {
              setListError(null);
              setRefreshing(true);
              setRevision((current) => current + 1);
            }}
            type="button"
          >
            Tentar novamente
          </button>
        </div>
      ) : null}

      {refreshing ? (
        <p role="status" className="text-sm text-(--secondary)">
          Atualizando sites autorizados…
        </p>
      ) : null}
      {origins === null ? null : origins.length === 0 ? (
        <p className="text-sm text-(--secondary)">
          Nenhum site autorizado. A assinatura incorporada está desativada.
        </p>
      ) : (
        <ul
          aria-label="Sites autorizados para assinatura incorporada"
          className="grid max-w-2xl gap-2"
        >
          {origins.map((origin) => (
            <li
              className="well flex flex-wrap items-center justify-between gap-2 px-4 py-3"
              key={origin}
            >
              <span className="font-mono text-sm break-all text-(--fg)">
                {origin}
              </span>
              <button
                aria-label={`Remover ${origin}`}
                className="btn-quiet btn-quiet-danger"
                disabled={
                  !hydrated ||
                  refreshing ||
                  pending !== null ||
                  Boolean(listError)
                }
                onClick={() => setRemoving(origin)}
                type="button"
              >
                {pending?.method === "DELETE" && pending.origin === origin
                  ? "Removendo..."
                  : "Remover"}
              </button>
            </li>
          ))}
        </ul>
      )}
      {removing ? (
        <SettingsActionDialog
          title="Revogar autorização do site"
          description={`O site ${removing} deixará de ser autorizado a incorporar a página de assinatura.`}
          danger
          disabled={Boolean(listError) || refreshing}
          confirmLabel="Revogar autorização"
          onClose={() => setRemoving(null)}
          onConfirm={() => change("DELETE", removing)}
        />
      ) : null}
    </div>
  );
}
