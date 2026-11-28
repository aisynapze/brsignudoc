"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useHydrated } from "@/lib/use-hydrated";
import { SearchInput } from "@/components/ui/search-input";
import { SettingsActionDialog } from "./settings-action-dialog";
import { Button } from "@/components/ui/button";

import { ShellButton } from "@/components/shared/form-shell";
import type { Team } from "@/lib/teams";

// Teams, in Settings. Administrators only. People on a team see the
// envelopes their teammates send, and can download them once finished;
// only the sender changes an envelope. See src/lib/envelope-access.ts.

import { settingsErrorMessage } from "@/lib/settings-error-message";

type TeamsResponse = { error?: string; teams?: Team[] } | null;

export function TeamsPanel() {
  const hydrated = useHydrated();
  const [teams, setTeams] = useState<Team[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [revision, setRevision] = useState(0);
  const [listError, setListError] = useState(false);
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState("");
  const [action, setAction] = useState<
    | { kind: "rename"; team: Team }
    | { kind: "delete"; team: Team }
    | { kind: "remove"; team: Team; member: Team["members"][number] }
    | null
  >(null);
  const [rename, setRename] = useState("");
  const busy = useRef(false);
  const [newName, setNewName] = useState("");
  const [memberEmails, setMemberEmails] = useState<Record<string, string>>({});
  const [memberErrors, setMemberErrors] = useState<Record<string, string>>({});
  // Until the first list arrives, no change is sent: its answer could land
  // before the list and then be overwritten by it, hiding the change.
  const loading = teams === null && !listError;
  const filtered = (teams ?? []).filter((team) =>
    [
      team.name,
      ...team.members.flatMap((member) => [member.name, member.email]),
    ].some((value) =>
      value
        .toLocaleLowerCase("pt-BR")
        .includes(search.trim().toLocaleLowerCase("pt-BR")),
    ),
  );

  useEffect(() => {
    const controller = new AbortController();

    fetch("/api/admin/teams", { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        const payload = (await response
          .json()
          .catch(() => null)) as TeamsResponse;

        if (controller.signal.aborted) return;
        if (!response.ok || !Array.isArray(payload?.teams)) {
          setListError(true);
          return;
        }

        setTeams(payload.teams);
        setListError(false);
      })
      .catch((loadError: unknown) => {
        if (
          !controller.signal.aborted &&
          !(
            loadError instanceof DOMException && loadError.name === "AbortError"
          )
        ) {
          setListError(true);
        }
      });

    return () => controller.abort();
  }, [revision]);

  /** Sends one change, and shows the list as it stands after it. */
  async function change(
    path: string,
    method: "DELETE" | "PATCH" | "POST",
    body?: unknown,
    onFailure?: (message: string) => void,
  ): Promise<boolean> {
    if (!hydrated || busy.current || loading || listError || teams === null) {
      return false;
    }

    busy.current = true;
    setPending(true);
    setError(null);
    setNotice("");

    try {
      const response = await fetch(path, {
        ...(body === undefined
          ? {}
          : {
              body: JSON.stringify(body),
              headers: { "content-type": "application/json" },
            }),
        method,
      });
      const payload = (await response
        .json()
        .catch(() => null)) as TeamsResponse;

      if (
        response.status >= 500 ||
        (response.ok && !Array.isArray(payload?.teams))
      ) {
        setListError(true);
        const message =
          "Alteração sem confirmação. Atualize a lista antes de tentar novamente.";
        if (onFailure) onFailure(message);
        else setError(message);
        return false;
      }
      if (!response.ok || !Array.isArray(payload?.teams)) {
        const message = settingsErrorMessage(payload?.error);
        if (onFailure) onFailure(message);
        else setError(message);
        return false;
      }

      setTeams(payload.teams);
      setNotice("Alteração salva.");
      return true;
    } catch {
      setListError(true);
      const message =
        "Alteração sem confirmação. Atualize a lista antes de tentar novamente.";
      if (onFailure) onFailure(message);
      else setError(message);
      return false;
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (
      await change("/api/admin/teams", "POST", {
        name: newName,
      })
    ) {
      setNewName("");
    }
  }

  async function handleAddMember(
    event: FormEvent<HTMLFormElement>,
    team: Team,
  ) {
    event.preventDefault();

    const email = (memberEmails[team.id] ?? "").trim();
    setMemberErrors((current) => ({ ...current, [team.id]: "" }));
    if (
      await change(
        `/api/admin/teams/${encodeURIComponent(team.id)}/members`,
        "POST",
        { email },
        (message) =>
          setMemberErrors((current) => ({ ...current, [team.id]: message })),
      )
    ) {
      setMemberEmails((current) => ({ ...current, [team.id]: "" }));
    }
  }

  function closeAction() {
    setAction(null);
    setRename("");
  }
  async function confirmAction() {
    if (!action) return false;
    const path = "/api/admin/teams/" + encodeURIComponent(action.team.id);
    if (action.kind === "rename")
      return change(path, "PATCH", { name: rename.trim() });
    if (action.kind === "delete") return change(path, "DELETE");
    return change(
      path + "/members/" + encodeURIComponent(action.member.id),
      "DELETE",
    );
  }

  return (
    <div className="space-y-5 border-t border-(--border) pt-8">
      <div className="space-y-2">
        <h3 className="text-lg font-extrabold tracking-[-0.02em] text-(--fg)">
          Equipes
        </h3>
        <p className="max-w-2xl text-sm leading-6 text-(--secondary)">
          Membros de uma equipe veem os envelopes enviados por colegas: quem
          assinou, a trilha de auditoria e o PDF assinado e certificado após a
          conclusão. Apenas o remetente pode alterar, lembrar ou cancelar um
          envelope. Rascunhos permanecem privados. Administradores veem todos os
          enviados.
        </p>
      </div>

      {notice ? (
        <p role="status" className="text-sm text-(--secondary)">
          {notice}
        </p>
      ) : null}
      {listError ? (
        <div
          className="notice notice-danger flex flex-wrap items-center justify-between gap-2"
          role="alert"
        >
          <span>Não foi possível carregar as equipes.</span>
          <Button
            variant="outline"
            type="button"
            onClick={() => {
              setTeams(null);
              setListError(false);
              setRevision((value) => value + 1);
            }}
          >
            Tentar novamente
          </Button>
        </div>
      ) : null}
      {error ? (
        <div className="notice notice-danger" role="alert">
          {error}
        </div>
      ) : null}

      <form
        className="well grid gap-3 p-4 sm:grid-cols-[1fr_auto] sm:items-end"
        onSubmit={handleCreate}
      >
        <label className="grid gap-1.5">
          <span className="text-[0.8125rem] font-semibold text-(--secondary)">
            Nome da equipe
          </span>
          <input
            className="field-input"
            disabled={!hydrated || pending || loading || listError}
            maxLength={80}
            onChange={(event) => setNewName(event.target.value)}
            placeholder="Comercial"
            type="text"
            value={newName}
          />
        </label>
        <ShellButton
          disabled={
            !hydrated ||
            pending ||
            loading ||
            listError ||
            newName.trim().length === 0
          }
          type="submit"
        >
          Adicionar equipe
        </ShellButton>
      </form>

      {loading ? (
        <p role="status" className="text-sm text-(--secondary)">
          Carregando equipes...
        </p>
      ) : null}

      {teams && teams.length === 0 ? (
        <p className="text-sm text-(--secondary)">
          Nenhuma equipe ainda. Sem equipe, cada pessoa vê apenas seus próprios
          envelopes.
        </p>
      ) : null}

      {teams && teams.length > 0 ? (
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1">
            <SearchInput
              id="teams-search"
              value={search}
              onValueChange={setSearch}
              aria-label="Buscar equipe ou membro"
              placeholder="Buscar equipe ou membro"
            />
          </div>
          <span role="status" className="text-xs text-(--secondary)">
            {filtered.length} de {teams.length} equipes
          </span>
        </div>
      ) : null}
      {teams && teams.length > 0 && filtered.length === 0 ? (
        <p className="text-sm text-(--secondary)">Nenhuma equipe encontrada.</p>
      ) : null}
      {filtered.length > 0 ? (
        <ul aria-label="Equipes" className="space-y-3">
          {filtered.map((team) => (
            <li className="well space-y-3 p-4" key={team.id}>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 space-y-1">
                  <p className="truncate text-[0.9375rem] font-bold text-(--fg)">
                    {team.name}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    className="btn-quiet"
                    disabled={!hydrated || pending || listError}
                    aria-label={`Renomear equipe ${team.name}`}
                    onClick={() => {
                      setRename(team.name);
                      setAction({ kind: "rename", team });
                    }}
                    type="button"
                  >
                    Renomear
                  </button>
                  <button
                    className="btn-quiet btn-quiet-danger"
                    disabled={!hydrated || pending || listError}
                    aria-label={`Excluir equipe ${team.name}`}
                    onClick={() => setAction({ kind: "delete", team })}
                    type="button"
                  >
                    Excluir
                  </button>
                </div>
              </div>

              {team.members.length > 0 ? (
                <ul
                  aria-label={`Membros de ${team.name}`}
                  className="space-y-2"
                >
                  {team.members.map((member) => (
                    <li
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-(--paper) px-3 py-2"
                      key={member.id}
                    >
                      <span className="min-w-0 truncate text-sm text-(--fg)">
                        {member.name}{" "}
                        <span className="text-(--secondary)">
                          {member.email}
                        </span>
                      </span>
                      <button
                        aria-label={`Remover ${member.email} de ${team.name}`}
                        className="btn-quiet btn-quiet-danger shrink-0"
                        disabled={!hydrated || pending || listError}
                        onClick={() =>
                          setAction({ kind: "remove", team, member })
                        }
                        type="button"
                      >
                        Remover
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-(--secondary)">
                  Nenhum membro ainda.
                </p>
              )}

              <form
                className="flex flex-col gap-2 sm:flex-row sm:flex-wrap"
                onSubmit={(event) => void handleAddMember(event, team)}
              >
                <input
                  aria-label={`E-mail da pessoa a adicionar a ${team.name}`}
                  aria-invalid={Boolean(memberErrors[team.id])}
                  aria-describedby={
                    memberErrors[team.id]
                      ? `team-member-error-${team.id}`
                      : undefined
                  }
                  required
                  className="field-input sm:max-w-xs"
                  disabled={!hydrated || pending || listError}
                  onChange={(event) => {
                    setMemberEmails((current) => ({
                      ...current,
                      [team.id]: event.target.value,
                    }));
                    setMemberErrors((current) => ({
                      ...current,
                      [team.id]: "",
                    }));
                  }}
                  placeholder="nome@exemplo.com"
                  type="email"
                  value={memberEmails[team.id] ?? ""}
                />
                <button
                  className="btn-quiet"
                  disabled={
                    !hydrated ||
                    pending ||
                    listError ||
                    (memberEmails[team.id] ?? "").trim() === ""
                  }
                  type="submit"
                >
                  Adicionar membro
                </button>
                {memberErrors[team.id] ? (
                  <p
                    id={`team-member-error-${team.id}`}
                    role="alert"
                    className="w-full text-sm text-(--danger)"
                  >
                    {memberErrors[team.id]}
                  </p>
                ) : null}
              </form>
            </li>
          ))}
        </ul>
      ) : null}
      {action ? (
        <SettingsActionDialog
          title={
            action.kind === "rename"
              ? "Renomear equipe"
              : action.kind === "delete"
                ? "Excluir equipe"
                : "Remover membro"
          }
          description={
            action.kind === "rename"
              ? `Altere o nome de ${action.team.name}. Os membros e as permissões serão mantidos.`
              : action.kind === "delete"
                ? `Excluir ${action.team.name}? Os membros mantêm seus envelopes, mas deixam de ver os envelopes uns dos outros por meio desta equipe.`
                : `Remover ${action.member.email} de ${action.team.name}? O acesso concedido por esta equipe será removido.`
          }
          danger={action.kind !== "rename"}
          confirmLabel={
            action.kind === "rename"
              ? "Salvar nome"
              : action.kind === "delete"
                ? "Excluir equipe"
                : "Remover membro"
          }
          disabled={
            listError ||
            (action.kind === "rename" &&
              (!rename.trim() || rename.trim() === action.team.name))
          }
          onClose={closeAction}
          onConfirm={confirmAction}
        >
          {action.kind === "rename" ? (
            <label className="grid gap-1.5 text-sm font-medium">
              Novo nome da equipe
              <input
                className="field-input"
                autoComplete="off"
                maxLength={80}
                value={rename}
                onChange={(event) => setRename(event.target.value)}
              />
            </label>
          ) : null}
        </SettingsActionDialog>
      ) : null}
    </div>
  );
}
