"use client";

import { useEffect, useState } from "react";
import { BR_LEGAL_DRAFT_TEXT } from "@/lib/br-legal-draft-text";
import { BR_LEGAL_ACKNOWLEDGMENT, BR_LEGAL_PROFILE_VERSION, type BrLegalProfile, type BrLegalProfileView } from "@/lib/br-legal-profile-contract";

const blank: BrLegalProfile = {
  operatorName: "", controllerName: "", privacyEmail: "", terms: "", privacy: "", permittedUse: "",
};

export function BrLegalPanel() {
  const [profile, setProfile] = useState(blank);
  const [digest, setDigest] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [reviewDigest, setReviewDigest] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [approved, setApproved] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch("/api/admin/br-legal", { signal: controller.signal });
        if (!response.ok) throw new Error();
        const data = await response.json() as BrLegalProfileView;
        setProfile(data.profile ?? blank);
        setDigest(data.digest);
        setReviewDigest(data.reviewDigest);
        setApproved(data.approved);
        setLoaded(true);
      } catch {
        if (!controller.signal.aborted) setMessage("Não foi possível carregar a configuração jurídica.");
      }
    })();
    return () => controller.abort();
  }, []);
  async function save() {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/br-legal", {
        method: "PUT", headers: { "content-type": "application/json" },
        body: JSON.stringify({ profile, expectedDigest: digest, acknowledged: agreed, acknowledgmentVersion: BR_LEGAL_PROFILE_VERSION }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Não foi possível salvar.");
      setProfile(data.profile);
      setDigest(data.digest);
      setReviewDigest(data.reviewDigest);
      setAgreed(false);
      setApproved(data.approved);
      setMessage(data.approved ? "Política aprovada mantida sem alterações." : "Minuta salva para revisão. Nenhuma política foi ativada.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Não foi possível salvar.");
    } finally { setBusy(false); }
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
      <h3 className="text-lg font-extrabold">Configuração jurídica brasileira</h3>
      <p className="text-sm text-(--secondary)">{approved ? "Política vinculada à revisão aprovada. Alterações exigem nova aprovação." : "Minuta em revisão. A publicação e o aceite brasileiro dependem da aprovação D02."}</p>
      {!approved ? (
        <button type="button" className="btn-quiet px-4 py-2" disabled={!loaded || busy || approved}
          onClick={() => {
            // Never overwrite text already authored by the administrator.
            setProfile(current => ({
              ...current,
              terms: current.terms.trim() ? current.terms : BR_LEGAL_DRAFT_TEXT.terms,
              privacy: current.privacy.trim() ? current.privacy : BR_LEGAL_DRAFT_TEXT.privacy,
              permittedUse: current.permittedUse.trim() ? current.permittedUse : BR_LEGAL_DRAFT_TEXT.permittedUse,
            }));
            setAgreed(false);
          }}>
          Preencher campos vazios com minutas de referência
        </button>
      ) : null}
      {fields.map(([key, label]) => (
        <label className="block space-y-2 text-sm" key={key}>
          <span>{label}</span>
          {key === "terms" || key === "privacy" || key === "permittedUse" ? (
            <textarea className="well block w-full p-3" rows={4} maxLength={16000}
              disabled={!loaded || busy || approved} value={profile[key]}
              onChange={e => { setProfile(p => ({ ...p, [key]: e.target.value })); setAgreed(false); }} />
          ) : (
            <input className="well block w-full p-3" type={key === "privacyEmail" ? "email" : "text"}
              disabled={!loaded || busy || approved} value={profile[key]}
              onChange={e => { setProfile(p => ({ ...p, [key]: e.target.value })); setAgreed(false); }} />
          )}
        </label>
      ))}
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" checked={agreed} disabled={!loaded || busy || approved} onChange={e => setAgreed(e.target.checked)} />
        {BR_LEGAL_ACKNOWLEDGMENT}
      </label>
      <button className="btn-quiet px-4 py-2" type="button" disabled={!loaded || busy || approved || !agreed} onClick={() => void save()}>
        Salvar minuta jurídica
      </button>
      {reviewDigest ? <p className="break-all text-xs text-(--secondary)">Impressão digital da última minuta salva para revisão: {reviewDigest}</p> : null}
      {message ? <p role="status">{message}</p> : null}
    </section>
  );
}
