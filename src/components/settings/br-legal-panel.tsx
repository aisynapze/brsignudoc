"use client";

import { useEffect, useRef, useState } from "react";
import { BR_LEGAL_DRAFT_TEXT } from "@/lib/br-legal-draft-text";
import {
  BR_LEGAL_ACKNOWLEDGMENT,
  BR_LEGAL_PROFILE_VERSION,
  type BrLegalProfile,
  type BrLegalProfileView,
  providerCategories,
  providerCategoryLabels,
  type ProviderDisclosure,
} from "@/lib/br-legal-profile-contract";

const blank: BrLegalProfile = {
  operatorName: "",
  controllerName: "",
  privacyEmail: "",
  terms: "",
  privacy: "",
  permittedUse: "",
};

export function BrLegalPanel() {
  const [profile, setProfile] = useState(blank);
  const [digest, setDigest] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [reviewDigest, setReviewDigest] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [approved, setApproved] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch("/api/admin/br-legal", {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error();
        const data = (await response.json()) as BrLegalProfileView;
        setProfile(data.profile ?? blank);
        setDigest(data.digest);
        setReviewDigest(data.reviewDigest);
        setApproved(data.approved);
        setLoaded(true);
      } catch {
        if (!controller.signal.aborted)
          setMessage("Não foi possível carregar a configuração jurídica.");
      }
    })();
    return () => controller.abort();
  }, []);
  async function save() {
    if (!loaded || approved || !agreed || needsRefresh || saving.current)
      return;
    saving.current = true;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/br-legal", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          profile,
          expectedDigest: digest,
          acknowledged: agreed,
          acknowledgmentVersion: BR_LEGAL_PROFILE_VERSION,
        }),
      });
      const data = await response.json();
      if (response.status === 409 || response.status >= 500) {
        setNeedsRefresh(true);
        setMessage(
          "Não foi possível confirmar a revisão atual. Atualize a página antes de tentar novamente.",
        );
        return;
      }
      if (!response.ok) {
        setMessage("Confira os dados e confirme a versão atual do aviso.");
        return;
      }
      if (
        !data?.profile ||
        typeof data.digest !== "string" ||
        !/^[a-f0-9]{64}$/.test(data.digest) ||
        typeof data.approved !== "boolean"
      )
        throw new Error("receipt");
      setProfile(data.profile);
      setDigest(data.digest);
      setReviewDigest(data.reviewDigest);
      setAgreed(false);
      setApproved(data.approved);
      setMessage(
        data.approved
          ? "Política aprovada mantida sem alterações."
          : "Minuta salva para revisão. Nenhuma política foi ativada.",
      );
    } catch {
      setNeedsRefresh(true);
      setMessage(
        "Não foi possível confirmar a revisão atual. Atualize a página antes de tentar novamente.",
      );
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }
  function editProvider(index: number, patch: Partial<ProviderDisclosure>) {
    setProfile((current) => ({
      ...current,
      providers: (current.providers ?? []).map((row, i) =>
        i === index ? { ...row, ...patch } : row,
      ),
    }));
    setAgreed(false);
  }
  const fields = [
    ["operatorName", "Operador da instalação"],
    ["controllerName", "Controlador informado para revisão"],
    ["privacyEmail", "E-mail para solicitações de privacidade"],
    ["terms", "Minuta de termos de uso"],
    ["privacy", "Minuta de política de privacidade"],
    ["permittedUse", "Minuta de usos permitidos"],
  ] as const;
  return (
    <section className="space-y-4 border-t border-(--border) pt-8">
      <h3 className="text-lg font-extrabold">
        Configuração jurídica brasileira
      </h3>
      <p className="text-sm text-(--secondary)">
        {approved
          ? "Política vinculada à revisão aprovada. Alterações exigem nova aprovação."
          : "Minuta em revisão. A publicação e o aceite brasileiro dependem da aprovação D02."}
      </p>
      {!approved ? (
        <button
          type="button"
          className="btn-quiet px-4 py-2"
          disabled={!loaded || busy || approved || needsRefresh}
          onClick={() => {
            // Never overwrite text already authored by the administrator.
            setProfile((current) => ({
              ...current,
              terms: current.terms.trim()
                ? current.terms
                : BR_LEGAL_DRAFT_TEXT.terms,
              privacy: current.privacy.trim()
                ? current.privacy
                : BR_LEGAL_DRAFT_TEXT.privacy,
              permittedUse: current.permittedUse.trim()
                ? current.permittedUse
                : BR_LEGAL_DRAFT_TEXT.permittedUse,
            }));
            setAgreed(false);
          }}
        >
          Preencher campos vazios com minutas de referência
        </button>
      ) : null}
      {fields.map(([key, label]) => (
        <label className="block space-y-2 text-sm" key={key}>
          <span>{label}</span>
          {key === "terms" || key === "privacy" || key === "permittedUse" ? (
            <textarea
              className="well block w-full p-3"
              rows={4}
              maxLength={16000}
              disabled={!loaded || busy || approved || needsRefresh}
              value={profile[key]}
              onChange={(e) => {
                setProfile((p) => ({ ...p, [key]: e.target.value }));
                setAgreed(false);
              }}
            />
          ) : (
            <input
              className="well block w-full p-3"
              type={key === "privacyEmail" ? "email" : "text"}
              disabled={!loaded || busy || approved || needsRefresh}
              value={profile[key]}
              onChange={(e) => {
                setProfile((p) => ({ ...p, [key]: e.target.value }));
                setAgreed(false);
              }}
            />
          )}
        </label>
      ))}
      <div className="space-y-3">
        <h4 className="font-semibold">
          Fornecedores e transferências internacionais
        </h4>
        <p className="text-sm text-(--secondary)">
          Cadastre os serviços efetivamente utilizados, inclusive backups,
          integrações, WhatsApp e PSC quando aplicáveis. Não inclua credenciais,
          URLs privadas ou dados de titulares. A publicação depende de revisão
          D02.
        </p>
        {(profile.providers ?? []).map((row, index) => (
          <fieldset
            className="well space-y-2 p-3"
            key={index}
            disabled={!loaded || busy || approved || needsRefresh}
          >
            <legend>Fornecedor {index + 1}</legend>
            <label className="block">
              Categoria
              <select
                className="well block w-full p-2"
                value={row.category}
                onChange={(e) =>
                  editProvider(index, {
                    category: e.target.value as ProviderDisclosure["category"],
                  })
                }
              >
                {providerCategories.map((category) => (
                  <option key={category} value={category}>
                    {providerCategoryLabels[category]}
                  </option>
                ))}
              </select>
            </label>
            {(
              [
                ["provider", "Nome do fornecedor"],
                ["purpose", "Finalidade"],
                ["dataCategories", "Categorias de dados"],
                ["location", "Países ou regiões de tratamento"],
                ["mechanism", "Mecanismo de transferência (quando aplicável)"],
              ] as const
            ).map(([key, label]) => (
              <label className="block" key={key}>
                {label}
                <input
                  className="well block w-full p-2"
                  value={row[key]}
                  maxLength={key === "provider" ? 200 : 1000}
                  onChange={(e) =>
                    editProvider(index, { [key]: e.target.value })
                  }
                />
              </label>
            ))}
            <label className="block">
              Transferência
              <select
                className="well block w-full p-2"
                value={row.transfer}
                onChange={(e) =>
                  editProvider(index, {
                    transfer: e.target.value as ProviderDisclosure["transfer"],
                  })
                }
              >
                <option value="under_review">Em revisão</option>
                <option value="domestic">
                  Sem transferência internacional identificada
                </option>
                <option value="international">
                  Transferência internacional
                </option>
              </select>
            </label>
            <button
              type="button"
              onClick={() => {
                setProfile((p) => ({
                  ...p,
                  providers: (p.providers ?? []).filter((_, i) => i !== index),
                }));
                setAgreed(false);
              }}
            >
              Remover fornecedor
            </button>
          </fieldset>
        ))}
        <button
          className="btn-quiet px-4 py-2"
          type="button"
          disabled={
            !loaded ||
            busy ||
            approved ||
            needsRefresh ||
            (profile.providers?.length ?? 0) >= 30
          }
          onClick={() => {
            setProfile((p) => ({
              ...p,
              providers: [
                ...(p.providers ?? []),
                {
                  category: "hosting",
                  provider: "",
                  purpose: "",
                  dataCategories: "",
                  location: "",
                  transfer: "under_review",
                  mechanism: "",
                },
              ],
            }));
            setAgreed(false);
          }}
        >
          Adicionar fornecedor
        </button>
        <label className="block">
          Canal de comunicação de incidentes
          <input
            type="email"
            className="well block w-full p-2"
            value={profile.incidentContact ?? ""}
            disabled={!loaded || busy || approved || needsRefresh}
            onChange={(e) => {
              setProfile((p) => ({
                ...p,
                incidentContact: e.target.value || undefined,
              }));
              setAgreed(false);
            }}
          />
        </label>
      </div>
      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          checked={agreed}
          disabled={!loaded || busy || approved || needsRefresh}
          onChange={(e) => setAgreed(e.target.checked)}
        />
        {BR_LEGAL_ACKNOWLEDGMENT}
      </label>
      <button
        className="btn-quiet px-4 py-2"
        type="button"
        disabled={!loaded || busy || approved || needsRefresh || !agreed}
        onClick={() => void save()}
      >
        Salvar minuta jurídica
      </button>
      {reviewDigest ? (
        <p className="break-all text-xs text-(--secondary)">
          Impressão digital da última minuta salva para revisão: {reviewDigest}
        </p>
      ) : null}
      {message ? <p role="status">{message}</p> : null}
      {needsRefresh ? (
        <button
          className="btn-quiet"
          type="button"
          onClick={() => window.location.reload()}
        >
          Atualizar página
        </button>
      ) : null}
    </section>
  );
}
