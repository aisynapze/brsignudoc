"use client";

import Link from "next/link";

import { useBranding } from "@/components/layout/branding-provider";
import { SIGNUDOC_NAME, SIGNUDOC_URL } from "@/lib/branding";
import { PUBLIC_COPYRIGHT_YEAR, publicFooterLinks } from "@/lib/legal";
import { cn } from "@/lib/cn";
import { PERMITTED_USE_PATH } from "@/lib/permitted-uses";

type PublicLegalFooterProps = {
  className?: string;
  contentClassName?: string;
  labelVariant?: "long" | "short";
  linkClassName?: string;
};

const hostedLabels = {
  "/terms": { long: "Termos de serviço", short: "Termos" },
  "/privacy": { long: "Política de privacidade", short: "Privacidade" },
  "/accessibility": {
    long: "Declaração de acessibilidade",
    short: "Acessibilidade",
  },
  "/contact": { long: "Contato", short: "Contato" },
} satisfies Record<
  (typeof publicFooterLinks)[number]["href"],
  { long: string; short: string }
>;

type FooterLink = {
  external: boolean;
  href: string;
  label: string;
};

export function PublicLegalFooter({
  className = "",
  contentClassName = "",
  labelVariant = "short",
  linkClassName,
}: PublicLegalFooterProps) {
  const branding = useBranding();
  const resolvedLinkClassName =
    linkClassName ??
    "text-[0.8125rem] font-medium text-(--tertiary) transition-colors hover:text-(--accent-ink)";
  // The hosted service links to its own pages. Any other install links to
  // whatever terms and privacy policy its organization has published.
  const links: FooterLink[] = branding.hosted
    ? publicFooterLinks.map((link) => ({
        external: false,
        href: link.href,
        label: hostedLabels[link.href][labelVariant],
      }))
    : [
        ...(branding.termsUrl
          ? [
              {
                external: !branding.termsUrl.startsWith("/"),
                href: branding.termsUrl,
                label: labelVariant === "long" ? "Termos de serviço" : "Termos",
              },
            ]
          : [
              {
                external: false,
                href: "/terms",
                label:
                  labelVariant === "long" ? "Informações de uso" : "Termos",
              },
            ]),
        // Without the organization's own policy, signers still get a
        // notice, built from the install's settings.
        branding.privacyUrl
          ? {
              external: !branding.privacyUrl.startsWith("/"),
              href: branding.privacyUrl,
              label:
                labelVariant === "long"
                  ? "Política de privacidade"
                  : "Privacidade",
            }
          : {
              external: false,
              href: "/signer-privacy",
              label:
                labelVariant === "long"
                  ? "Aviso de privacidade"
                  : "Privacidade",
            },
        {
          external: false,
          href: "/accessibility",
          label:
            labelVariant === "long"
              ? "Acessibilidade e assistência"
              : "Acessibilidade",
        },
        { external: false, href: "/contact", label: "Contato" },
      ];

  // Which documents may be signed here: on every install.
  links.push({
    external: false,
    href: PERMITTED_USE_PATH,
    label:
      labelVariant === "long"
        ? "Finalidade das assinaturas"
        : "Assinaturas eletrônicas",
  });

  return (
    <footer className={cn("relative z-10", className)}>
      <div className={cn("page-width py-7", contentClassName)}>
        <div className="flex flex-col items-center justify-between gap-4 sm:flex-row">
          <p className="text-[0.8125rem] text-(--tertiary)">
            © {PUBLIC_COPYRIGHT_YEAR} {branding.productName}
          </p>

          {links.length > 0 ? (
            <nav
              aria-label="Rodapé"
              className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2"
            >
              {links.map((link) =>
                link.external ? (
                  <a
                    className={resolvedLinkClassName}
                    href={link.href}
                    key={link.href}
                    rel="noreferrer"
                    target="_blank"
                  >
                    {link.label}
                  </a>
                ) : (
                  <Link
                    className={resolvedLinkClassName}
                    href={link.href}
                    key={link.href}
                  >
                    {link.label}
                  </Link>
                ),
              )}
            </nav>
          ) : null}

          {branding.hosted ? null : (
            <a
              className={resolvedLinkClassName}
              href={SIGNUDOC_URL}
              rel="noreferrer"
              target="_blank"
            >
              Com tecnologia {SIGNUDOC_NAME}
            </a>
          )}
        </div>
      </div>
    </footer>
  );
}
