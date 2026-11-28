// What documents this software may be used for, shown on every install at
// /electronic-signatures and confirmed by the sender before each send. The
// version is stored with each send, so the record shows which list the
// sender confirmed.

export const PERMITTED_USE_VERSION = "2026-11-14";
export const PERMITTED_USE_PATH = "/electronic-signatures";

export type UseSection = { heading: string; items: string[] };

/** Documents the US laws exclude from electronic signature (ESIGN 103, UETA 3). */
export const US_EXCLUDED_DOCUMENTS: string[] = [
  "Wills, codicils and testamentary trusts.",
  "Adoption, divorce and other family-law matters.",
  "Court orders, notices and official court documents such as briefs and pleadings.",
  "Notices of default, foreclosure, eviction or repossession under a credit agreement or lease of a primary residence.",
  "Notices that utility services (water, heat, power) will be cancelled or terminated.",
  "Notices that health or life insurance benefits will be cancelled or terminated (not including annuities).",
  "Product recall notices and notices of material failure that risk health or safety.",
  "Documents required to accompany the transport or handling of hazardous materials, pesticides or other toxic or dangerous materials.",
  "Most of the Uniform Commercial Code other than sales and leases (for example negotiable instruments such as promissory notes meant to be transferred).",
  "Anything else your state or country requires on paper, notarized or witnessed in person, such as many real property deeds.",
];

/** Documents that the EU and member states commonly keep out of simple e-signatures. */
export const EU_LIMITS: string[] = [
  "Contracts creating or transferring rights in real estate (other than rental), which most member states require in notarial form.",
  "Contracts that by law need a court, public authority or notary.",
  "Suretyship and guarantee contracts given by consumers, and family or succession law matters, in many member states.",
  "Anything your law requires to carry a qualified electronic signature (QES), unless this install has a signing provider and the envelope is sent with qualified signatures, each signer holding a qualified certificate.",
];

export const WHAT_IT_IS: UseSection = {
  heading: "What Signudoc is",
  items: [
    "A tool for ordinary business agreements: sales and service contracts, NDAs, offer letters, purchase orders, consent and approval forms, and similar documents.",
    "In the US, signatures made here are electronic signatures under ESIGN and UETA (and New York's ESRA).",
    "In the EU and UK, they are simple electronic signatures (SES) under eIDAS. A court cannot refuse them only because they are electronic, but you may need to show who signed. The audit certificate, the sealed PDF and the optional access code or email code help with that.",
  ],
};

export const WHAT_IT_IS_NOT: UseSection = {
  heading: "What Signudoc is not",
  items: [
    "Not an advanced (AdES) or qualified (QES) electronic signature under eIDAS as it comes. An install can add a signing provider, and then a sender can ask each signer to sign with an advanced or qualified signature in their own name through it; without one, the seal on finished PDFs is the install's own or, with a seal certificate the organization buys, an advanced electronic seal for the organization, not for the signers.",
    "Not a validated FDA 21 CFR Part 11 system as it comes. An administrator can turn on Part 11 mode (signers sign with their own confirmed accounts and password, and each signature shows its meaning), but your organization still has to validate the install, write and follow its own procedures, and certify its electronic signatures to the FDA.",
    "Not a HIPAA-covered service. Do not send protected health information unless your organization has its own agreements and controls for every service the install uses.",
    "Not a consumer-disclosure system beyond the electronic-records agreement each signer gives. If a law requires you to deliver specific consumer notices electronically, check that its own rules are met.",
    "Not legal advice. Whoever runs this install decides which documents it may be used for.",
  ],
};

/** Brazilian proposal, not the currently accepted legacy policy. */
export const BR_DRAFT_PERMITTED_USE_VERSION = "br-use-review-v1";
export const BR_DRAFT_PERMITTED_USE = {
  heading: "Usos e limites — proposta brasileira em revisão",
  items: [
    "Documentos comerciais e outros atos somente quando a modalidade disponível atender aos requisitos aplicáveis e as partes puderem utilizá-la.",
    "Não utilizar quando houver exigência de instrumento público, testemunhas, reconhecimento, assinatura qualificada ou procedimento indisponível nesta instalação.",
    "O selo da plataforma, o código por e-mail e a permissão de WhatsApp não constituem assinatura qualificada ICP-Brasil.",
    "A adequação do documento deve ser avaliada pela organização responsável; não há aprovação jurídica geral.",
  ],
} satisfies UseSection;

// Portuguese rendering of the legacy limits. Original source constants and
// version remain available for legacy clients and audit interpretation.
// This is not D02 approval or a claim of Brazilian legal suitability.
export const PT_BR_PERMITTED_USE_VERSION = "2026-11-28-pt-BR";
export const PT_BR_US_EXCLUDED_DOCUMENTS: string[] = [
  "Testamentos, codicilos e fideicomissos testamentários.",
  "Adoção, divórcio e outras questões de direito de família.",
  "Ordens, notificações e documentos judiciais oficiais, como petições e memoriais.",
  "Notificações de inadimplência, execução, despejo ou retomada de bens relativas a crédito ou locação da residência principal.",
  "Avisos de cancelamento ou interrupção de serviços essenciais, como água, aquecimento e energia.",
  "Avisos de cancelamento ou encerramento de benefícios de seguro de saúde ou de vida (exceto anuidades).",
  "Avisos de recolhimento de produtos e de falhas relevantes que representem risco à saúde ou à segurança.",
  "Documentos exigidos para acompanhar o transporte ou manuseio de materiais perigosos, pesticidas ou outras substâncias tóxicas ou perigosas.",
  "A maior parte do Código Comercial Uniforme dos EUA, exceto vendas e locações (por exemplo, títulos negociáveis destinados à transferência).",
  "Outros atos que a legislação aplicável exija em papel, com reconhecimento notarial ou testemunhas presenciais, como diversas escrituras imobiliárias.",
];
export const PT_BR_EU_LIMITS: string[] = [
  "Contratos que constituam ou transfiram direitos sobre imóveis (exceto locação), para os quais muitos Estados-membros exigem forma notarial.",
  "Contratos que, por lei, exijam a participação de tribunal, autoridade pública ou notário.",
  "Contratos de fiança e garantias prestadas por consumidores, bem como questões familiares e sucessórias, em muitos Estados-membros.",
  "Atos que exijam assinatura eletrônica qualificada (QES), salvo quando a instalação tiver provedor de assinatura e o envelope for enviado nessa modalidade, com certificado qualificado de cada signatário.",
];
export const PT_BR_WHAT_IT_IS: UseSection = {
  heading: "O que é a plataforma",
  items: [
    "Ferramenta para acordos comerciais usuais: contratos de venda e prestação de serviços, acordos de confidencialidade, cartas de oferta, pedidos de compra, formulários de consentimento e aprovação e documentos semelhantes.",
    "Nos Estados Unidos, as assinaturas realizadas aqui se enquadram na descrição legada de assinaturas eletrônicas da ESIGN, UETA e ESRA de Nova York.",
    "A política legada descreve as assinaturas simples (SES) no contexto europeu e britânico. Pode ser necessário demonstrar quem assinou; o certificado de auditoria, o PDF selado e os códigos opcionais ajudam a documentar o processo.",
  ],
};
export const PT_BR_WHAT_IT_IS_NOT: UseSection = {
  heading: "O que a plataforma não é",
  items: [
    "A instalação padrão não fornece assinatura eletrônica avançada (AdES) ou qualificada (QES) nos termos da política legada eIDAS. Uma integração de provedor pode permitir assinatura em nome de cada signatário. Sem ela, o selo dos PDFs concluídos pertence à instalação ou à organização, não aos signatários.",
    "Não é um sistema validado segundo FDA 21 CFR Part 11 por padrão. A organização precisa validar a instalação, estabelecer e seguir seus procedimentos e certificar suas assinaturas perante a FDA, mesmo quando o modo Part 11 está ativo.",
    "Não é um serviço coberto pela HIPAA. Não envie informações de saúde protegidas sem os acordos e controles necessários para todos os serviços utilizados.",
    "Não é um sistema de notificações legais a consumidores além do aceite de documentos eletrônicos de cada signatário. Verifique os requisitos específicos quando a lei exigir a entrega eletrônica de notificações.",
    "Não oferece aconselhamento jurídico. O responsável pela instalação determina os documentos adequados ao seu uso.",
  ],
};
