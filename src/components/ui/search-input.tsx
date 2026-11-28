"use client";

import { useRef, type ComponentProps } from "react";
import { Search, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { Input } from "./input";

type SearchInputProps = Omit<
  ComponentProps<"input">,
  "type" | "value" | "defaultValue" | "onChange" | "className" | "ref"
> & {
  value: string;
  onValueChange?: (value: string) => void;
  className?: string;
};

/** Controlled search; Enter remains the containing form's submit action. */
export function SearchInput({
  value,
  onValueChange,
  className,
  readOnly,
  disabled,
  onKeyDown,
  ...props
}: SearchInputProps) {
  const input = useRef<HTMLInputElement>(null);
  const editable = !readOnly && !disabled && Boolean(onValueChange);
  function clear() {
    if (!editable) return;
    onValueChange?.("");
    input.current?.focus();
  }
  return (
    <div
      className={cn("relative min-w-0 w-full", className)}
      data-slot="search-input"
    >
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-(--secondary)"
      />
      <Input
        {...props}
        ref={input}
        type="search"
        value={value}
        readOnly={!editable}
        disabled={disabled}
        autoComplete="off"
        enterKeyHint="search"
        className="min-h-11 py-2 pl-9 pr-11 [&::-webkit-search-cancel-button]:appearance-none"
        onChange={(event) => onValueChange?.(event.target.value)}
        onKeyDown={(event) => {
          onKeyDown?.(event);
          if (
            event.key === "Escape" &&
            !event.defaultPrevented &&
            editable &&
            value
          ) {
            event.preventDefault();
            event.stopPropagation();
            clear();
          }
        }}
      />
      {value && editable ? (
        <button
          type="button"
          aria-label="Limpar busca"
          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-xl text-(--secondary) hover:text-(--fg) focus-visible:ring-2 focus-visible:ring-ring"
          onClick={clear}
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      ) : null}
    </div>
  );
}
