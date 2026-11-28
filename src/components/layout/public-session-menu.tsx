"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { CircleUserRound, LayoutDashboard, LogOut } from "lucide-react";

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

type PublicSessionMenuProps = {
  align?: "center" | "end" | "start";
  buttonClassName?: string;
  children?: ReactNode;
  contentClassName?: string;
};

export function PublicSessionMenu({
  align = "end",
  buttonClassName,
  children = null,
  contentClassName,
}: PublicSessionMenuProps) {
  const { data: session } = authClient.useSession();
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState(false);

  if (!session) {
    return <>{children}</>;
  }

  const initials = getInitials(session.user.name, {
    max: 2,
    singleWordLength: 2,
  });

  async function handleSignOut() {
    if (isSigningOut) {
      return;
    }

    setIsSigningOut(true);

    setSignOutError(false);
    try {
      const result = await authClient.signOut();
      if (result.error) setSignOutError(true);
    } catch {
      setSignOutError(true);
    } finally {
      setIsSigningOut(false);
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          aria-label="Abrir menu da conta"
          className={cn(
            "inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-(--accent-soft) text-[0.8125rem] font-bold text-(--accent-ink) transition hover:ring-4 hover:ring-ring/20 focus-visible:ring-2 focus-visible:ring-ring",
            buttonClassName,
          )}
          type="button"
        >
          {initials ? initials : <CircleUserRound className="size-4" />}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align={align}
        className={cn("w-60", contentClassName)}
      >
        <DropdownMenuLabel className="px-3 py-2">
          <p className="truncate text-sm font-bold text-(--fg)">
            {session.user.name}
          </p>
          <p className="mt-0.5 truncate text-xs font-normal text-(--tertiary)">
            {session.user.email}
          </p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {signOutError ? (
          <p className="px-3 py-2 text-xs text-(--danger)" role="alert">
            Não foi possível sair da conta. Tente novamente.
          </p>
        ) : null}
        <DropdownMenuItem asChild>
          <Link href="/dashboard" prefetch>
            <LayoutDashboard className="size-4" />
            Documentos
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem
          disabled={isSigningOut}
          onSelect={(event) => {
            event.preventDefault();
            void handleSignOut();
          }}
          variant="destructive"
        >
          <LogOut className="size-4" />
          {isSigningOut ? "Saindo..." : "Sair"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
