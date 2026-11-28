"use client";

import {
  useId,
  useState,
  type ChangeEventHandler,
  type HTMLAttributes,
} from "react";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/cn";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";

type FieldShellProps = {
  autoComplete?: string;
  disabled?: boolean;
  error?: string;
  helper?: string;
  label: string;
  name?: string;
  onChange?: ChangeEventHandler<HTMLInputElement>;
  placeholder?: string;
  readOnly?: boolean;
  type?: "text" | "email" | "password";
  value?: string;
  /**
   * Keeps password managers from treating this field as part of a login,
   * for email fields that are not the account's own (a support address).
   */
  ignorePasswordManagers?: boolean;
  /** Length limits, which password managers read when they make a password. */
  maxLength?: number;
  minLength?: number;
  /**
   * The rules a generated password must follow, in the format password
   * managers (Safari, 1Password) read from the passwordrules attribute.
   * https://developer.apple.com/password-rules/
   */
  passwordRules?: string;
  revealPassword?: boolean;
  inputMode?: HTMLAttributes<HTMLInputElement>["inputMode"];
};

export function FieldShell({
  autoComplete,
  disabled = false,
  error,
  helper,
  ignorePasswordManagers = false,
  label,
  maxLength,
  minLength,
  name,
  passwordRules,
  revealPassword = false,
  inputMode,
  onChange,
  placeholder,
  readOnly = true,
  type = "text",
  value,
}: FieldShellProps) {
  const generatedId = useId();
  const inputId = name ?? generatedId;
  const [revealed, setRevealed] = useState(false);
  const canReveal =
    type === "password" && revealPassword && !readOnly && !disabled;

  return (
    <Field className="gap-2 text-sm">
      <FieldLabel
        className="text-[0.8125rem] font-semibold text-(--secondary)"
        htmlFor={inputId}
      >
        {label}
      </FieldLabel>
      <div className="relative">
        <Input
          aria-describedby={
            error || helper ? `${inputId}-description` : undefined
          }
          aria-invalid={error ? true : undefined}
          autoComplete={autoComplete}
          className={cn(
            "read-only:text-muted-foreground",
            error ? "border-(--danger)" : "",
            canReveal ? "pr-12" : "",
          )}
          disabled={disabled}
          id={inputId}
          inputMode={inputMode}
          maxLength={maxLength}
          minLength={minLength}
          name={name}
          onChange={onChange}
          placeholder={placeholder}
          readOnly={readOnly}
          type={canReveal && revealed ? "text" : type}
          value={value ?? ""}
          {...(ignorePasswordManagers
            ? { "data-1p-ignore": "true", "data-lpignore": "true" }
            : {})}
          {...(passwordRules ? { passwordrules: passwordRules } : {})}
        />
        {canReveal ? (
          <button
            type="button"
            aria-label={revealed ? "Ocultar senha" : "Mostrar senha"}
            aria-pressed={revealed}
            className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-xl text-(--secondary) focus-visible:ring-2 focus-visible:ring-ring"
            onClick={() => setRevealed((current) => !current)}
          >
            {revealed ? (
              <EyeOff aria-hidden="true" className="size-4" />
            ) : (
              <Eye aria-hidden="true" className="size-4" />
            )}
          </button>
        ) : null}
      </div>
      {error ? (
        <FieldError
          className="text-xs font-semibold text-(--danger)"
          id={`${inputId}-description`}
        >
          {error}
        </FieldError>
      ) : helper ? (
        <FieldDescription
          className="text-xs leading-5 text-(--tertiary)"
          id={`${inputId}-description`}
        >
          {helper}
        </FieldDescription>
      ) : null}
    </Field>
  );
}
