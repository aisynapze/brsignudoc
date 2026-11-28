type Item = { id: string; label: string };
type Group = { label: string; items: Item[] };
export function SettingsNavigation({
  admin,
  hosted,
}: {
  admin: boolean;
  hosted: boolean;
}) {
  const groups: Group[] = [
    {
      label: "Conta",
      items: [
        { id: "profile", label: "Perfil" },
        { id: "password", label: "Senha" },
        { id: "two-step", label: "Verificação em duas etapas" },
        { id: "sessions", label: "Sessões" },
        { id: "account-closure", label: "Encerramento da conta" },
      ],
    },
    ...(admin
      ? [
          {
            label: "Organização",
            items: [
              { id: "organization", label: "Dados e aparência" },
              { id: "email-setup", label: "E-mail" },
            ],
          },
          ...(!hosted
            ? [
                {
                  label: "Pessoas e acesso",
                  items: [
                    { id: "settings-people", label: "Pessoas" },
                    { id: "settings-teams", label: "Equipes" },
                    { id: "settings-security", label: "Segurança" },
                    { id: "settings-api-keys", label: "Chaves de API" },
                    { id: "settings-webhooks", label: "Webhooks" },
                    { id: "settings-embedding", label: "Incorporação" },
                  ],
                },
              ]
            : []),
          {
            label: "Conformidade",
            items: [
              ...(!hosted ? [{ id: "settings-part11", label: "Part 11" }] : []),
              { id: "br-legal", label: "Política legal brasileira" },
              { id: "signer-data", label: "Privacidade e dados" },
            ],
          },
          {
            label: "Sistema",
            items: [
              {
                id: "installation-readiness",
                label: "Prontidão da instalação",
              },
              { id: "signudoc", label: "Atualizações" },
            ],
          },
        ]
      : []),
  ];
  return (
    <nav
      aria-label="Seções de configurações"
      className="min-w-0 w-full lg:sticky lg:top-24 lg:max-h-[calc(100dvh-7rem)] lg:overflow-auto lg:self-start"
    >
      <div className="flex min-w-0 max-w-full gap-3 overflow-x-auto overscroll-x-contain pb-2 lg:block lg:space-y-5">
        {groups.map((group) => (
          <div key={group.label} className="shrink-0">
            <h2 className="mb-1 px-2 text-xs font-semibold text-(--secondary)">
              {group.label}
            </h2>
            <ul className="flex gap-1 lg:block lg:space-y-1">
              {group.items.map((item) => (
                <li key={item.id}>
                  <a
                    className="flex min-h-11 items-center rounded-lg px-3 text-sm text-(--fg) hover:bg-(--surface-strong) focus-visible:outline-2 focus-visible:outline-(--accent)"
                    href={`#${item.id}`}
                  >
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </nav>
  );
}
