import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Button, buttonVariants } from "@/components/ui/button";
export { FieldShell } from "./interactive-field-shell";

type ShellButtonProps = {
  children: ReactNode;
  className?: string;
  disabled?: boolean;
  href?: string;
  /**
   * With `href`: open it in a new tab, as a plain link rather than a page
   * of this app (a file served by an API route, say).
   */
  inNewTab?: boolean;
  loading?: boolean;
  onClick?: () => void;
  type?: "button" | "submit";
  variant?: "danger" | "ghost" | "primary" | "secondary";
};

const variantMap: Record<
  NonNullable<ShellButtonProps["variant"]>,
  NonNullable<React.ComponentProps<typeof Button>["variant"]>
> = {
  danger: "destructive",
  primary: "default",
  secondary: "outline",
  ghost: "ghost",
};

export function ShellButton({
  children,
  className = "",
  disabled = false,
  href,
  inNewTab = false,
  loading = false,
  onClick,
  type = "button",
  variant = "primary",
}: ShellButtonProps) {
  const buttonVariant = variantMap[variant];
  const shellButtonClassName = cn(
    "min-h-12 px-5.5 text-[0.9375rem]",
    className,
  );
  const content = (
    <>
      {loading ? (
        <span
          aria-hidden="true"
          className="mr-2 inline-flex h-4 w-4 motion-safe:animate-spin rounded-full border-2 border-current border-r-transparent"
        />
      ) : null}
      {children}
    </>
  );

  if (href && inNewTab && !disabled && !loading) {
    return (
      <Button asChild className={shellButtonClassName} variant={buttonVariant}>
        <a href={href} rel="noopener noreferrer" target="_blank">
          {children}
        </a>
      </Button>
    );
  }

  if (href && !disabled && !loading) {
    return (
      <Button asChild className={shellButtonClassName} variant={buttonVariant}>
        <Link href={href}>{children}</Link>
      </Button>
    );
  }

  return (
    <Button
      className={shellButtonClassName}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      onClick={onClick}
      type={type}
      variant={buttonVariant}
    >
      {content}
    </Button>
  );
}

type StaticShellButtonProps = {
  children: ReactNode;
  className?: string;
  variant?: NonNullable<ShellButtonProps["variant"]>;
};

export function StaticShellButton({
  children,
  className = "",
  variant = "primary",
}: StaticShellButtonProps) {
  return (
    <span
      className={cn(
        buttonVariants({ variant: variantMap[variant] }),
        "min-h-12 px-5.5 text-[0.9375rem]",
        className,
      )}
    >
      {children}
    </span>
  );
}
