"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  useEffect,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";
import {
  Activity,
  FileStack,
  LayoutTemplate,
  MoreHorizontal,
  Plus,
  Search,
  Users,
  Settings,
} from "lucide-react";
import { CommandMenu } from "@/components/command/command-menu";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { Button } from "@/components/ui/button";

import { Brand } from "@/components/layout/brand";
import {
  primaryNavItems,
  type ShellNavItem,
} from "@/components/layout/nav-items";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { authClient } from "@/lib/auth/client";
import { cn } from "@/lib/cn";
import { getInitials } from "@/lib/initials";

type AppShellProps = {
  children: ReactNode;
  /** Shown to the administrator until email can reach signers. */
  showEmailSetupNotice?: boolean;
  user: {
    email: string;
    name: string;
  };
};

type ShellSection =
  | "documents"
  | "new-envelope"
  | "settings"
  | "templates"
  | "activity"
  | "contacts"
  | "workspace";

export function AppShell({
  children,
  showEmailSetupNotice = false,
  user,
}: AppShellProps) {
  const pathname = usePathname() ?? "/dashboard";
  const router = useRouter();
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const currentSection = resolveSection(pathname);
  const initials = getInitials(user.name, { max: 2 }) || "SU";

  async function handleSignOut() {
    if (isSigningOut) {
      return;
    }

    setIsSigningOut(true);

    setSignOutError(false);
    try {
      const result = await authClient.signOut();
      if (result.error) {
        setSignOutError(true);
        return;
      }
      router.replace("/login");
      router.refresh();
    } catch {
      setSignOutError(true);
    } finally {
      setIsSigningOut(false);
    }
  }

  return (
    <div className="workspace-shell flex min-h-screen flex-col">
      <CommandMenu
        key={pathname}
        open={commandOpen}
        onOpenChange={setCommandOpen}
      />
      <a
        href="#workspace-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-xl focus:bg-(--paper) focus:p-3 focus:text-(--fg)"
      >
        Pular para o conteúdo
      </a>
      <header className="sticky top-0 z-30 bg-[rgb(var(--page-rgb)/0.88)] backdrop-blur-md">
        <div className="page-width flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3 sm:py-4">
          <div className="flex min-w-0 items-center gap-4 xl:gap-7">
            <Brand
              href="/dashboard"
              labelClassName="max-w-[34vw] xl:max-w-44"
            />
            <nav
              aria-label="Área de trabalho"
              className="hidden items-center gap-1 xl:flex"
            >
              {primaryNavItems
                .filter(
                  (item) =>
                    item.href !== "/envelopes/new" && item.href !== "/settings",
                )
                .map((item) => (
                  <AppNavLink
                    currentSection={currentSection}
                    item={item}
                    key={item.href}
                  />
                ))}
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              className="hidden rounded-full xl:inline-flex"
              onClick={() => setCommandOpen(true)}
              aria-keyshortcuts="Control+K Meta+K"
            >
              <Search aria-hidden="true" /> Pesquisar{" "}
              <kbd className="ml-1 text-xs text-(--secondary)">Ctrl K</kbd>
            </Button>
            <div className="hidden xl:block">
              <NewMenu />
            </div>
            <ThemeToggle />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  aria-label={`Menu da conta de ${user.name}`}
                  className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-(--accent-soft) text-[0.8125rem] font-bold text-(--accent-ink) transition hover:ring-4 hover:ring-ring/20 focus-visible:ring-2 focus-visible:ring-ring"
                  type="button"
                >
                  {initials}
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-64">
                <DropdownMenuLabel className="px-3 py-2">
                  <p className="truncate text-sm font-bold text-(--fg)">
                    {user.name}
                  </p>
                  <p className="mt-0.5 truncate text-xs font-normal text-(--tertiary)">
                    {user.email}
                  </p>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link href="/settings">Configurações</Link>
                </DropdownMenuItem>
                <DropdownMenuItem
                  disabled={isSigningOut}
                  onSelect={(
                    event: ComponentProps<
                      typeof DropdownMenuItem
                    >["onSelect"] extends ((event: infer T) => void) | undefined
                      ? T
                      : never,
                  ) => {
                    event.preventDefault();
                    void handleSignOut();
                  }}
                  variant="destructive"
                >
                  {isSigningOut ? "Saindo..." : "Sair"}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>

      <main
        id="workspace-main"
        tabIndex={-1}
        className="flex-1 pb-[calc(6rem+env(safe-area-inset-bottom))] pt-2 sm:pt-4 xl:pb-14"
      >
        <div className="page-width">
          {signOutError ? (
            <p className="notice notice-danger mb-4" role="alert">
              Não foi possível sair da conta. Tente novamente.
            </p>
          ) : null}
          {showEmailSetupNotice && currentSection !== "settings" ? (
            <div
              className="mb-5 flex flex-col gap-3 rounded-2xl bg-(--warning-soft) px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
              role="status"
            >
              <p className="text-sm leading-6 text-(--fg)">
                <span className="font-bold">
                  O e-mail ainda não foi configurado.
                </span>{" "}
                Até a configuração ser concluída, os signatários e novos
                usuários não receberão mensagens deste site.
              </p>
              <Link
                className="shrink-0 text-sm font-bold text-(--warning) underline underline-offset-4"
                href="/settings#organization"
              >
                Concluir configuração de e-mail
              </Link>
            </div>
          ) : null}
          {children}
        </div>
      </main>
      <nav
        aria-label="Área de trabalho"
        className="fixed inset-x-3 bottom-[calc(0.5rem+env(safe-area-inset-bottom))] z-30 mx-auto grid max-w-lg grid-cols-5 items-center gap-1 rounded-full bg-(--paper) p-2 shadow-(--shadow-pop) xl:hidden"
      >
        <PhoneLink
          href="/dashboard"
          label="Documentos"
          icon={FileStack}
          active={currentSection === "documents"}
        />
        <PhoneLink
          href="/templates"
          label="Modelos"
          icon={LayoutTemplate}
          active={currentSection === "templates"}
        />
        <NewMenu phone />
        <button
          type="button"
          onClick={() => setCommandOpen(true)}
          className="flex min-h-11 flex-col items-center justify-center gap-1 rounded-full text-[0.6875rem] text-(--secondary)"
        >
          <Search size={20} aria-hidden="true" />
          Pesquisar
        </button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="flex min-h-11 flex-col items-center justify-center gap-1 rounded-full text-[0.6875rem] text-(--secondary)"
              aria-label="Mais seções"
            >
              <MoreHorizontal size={20} aria-hidden="true" />
              Mais
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" side="top" className="min-w-52">
            <DropdownMenuItem asChild>
              <Link href="/activity">
                <Activity aria-hidden="true" />
                Atividade
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/contacts">
                <Users aria-hidden="true" />
                Contatos
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/settings">
                <Settings aria-hidden="true" />
                Configurações
              </Link>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </nav>
    </div>
  );
}

function AppNavLink({
  currentSection,
  item,
}: {
  currentSection: ShellSection;
  item: ShellNavItem;
}) {
  const isActive = currentSection === resolveSection(item.href);

  return (
    <Link
      aria-current={isActive ? "page" : undefined}
      className={cn(
        "inline-flex min-h-10 shrink-0 items-center rounded-full px-3 text-sm transition",
        isActive
          ? "bg-(--paper) font-semibold text-(--fg) shadow-(--shadow-thumb)"
          : "font-semibold text-(--secondary) hover:bg-(--hover) hover:text-(--fg)",
      )}
      href={item.href}
    >
      {item.label}
    </Link>
  );
}

function resolveSection(pathname: string): ShellSection {
  if (pathname === "/activity") return "activity";
  if (pathname === "/contacts") return "contacts";
  if (pathname === "/settings" || pathname.startsWith("/settings/")) {
    return "settings";
  }

  if (
    pathname === "/envelopes/new" ||
    pathname.startsWith("/envelopes/new/") ||
    /^\/envelopes\/[^/]+\/(review|signers)$/.test(pathname)
  ) {
    return "new-envelope";
  }

  if (pathname === "/dashboard" || /^\/envelopes\/[^/]+$/.test(pathname)) {
    return "documents";
  }

  if (pathname === "/templates" || pathname.startsWith("/templates/")) {
    return "templates";
  }

  return "workspace";
}

function NewMenu({ phone = false }: { phone?: boolean }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          className="mx-auto rounded-full"
          size={phone ? "icon" : "default"}
          aria-label="Novo envelope"
        >
          <Plus aria-hidden="true" />
          {phone ? null : "Novo"}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        side={phone ? "top" : "bottom"}
        className="min-w-52"
      >
        <DropdownMenuItem asChild>
          <Link href="/envelopes/new">Novo envelope</Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/templates">Usar um modelo</Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function PhoneLink({
  href,
  label,
  icon: Icon,
  active,
}: {
  href: string;
  label: string;
  icon: typeof FileStack;
  active: boolean;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex min-h-11 flex-col items-center justify-center gap-1 rounded-full text-[0.6875rem]",
        active ? "bg-(--surface) font-bold text-(--fg)" : "text-(--secondary)",
      )}
    >
      <Icon aria-hidden="true" size={20} />
      {label}
    </Link>
  );
}
