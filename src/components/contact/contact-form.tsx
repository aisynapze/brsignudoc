"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";

import { FieldShell, ShellButton } from "@/components/shared/form-shell";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { contactFormSchema } from "@/lib/schemas/contact";

type ContactFormValues = {
  company: string;
  email: string;
  message: string;
  name: string;
};

type ContactFormErrors = Partial<
  Record<Exclude<keyof ContactFormValues, "company">, string>
>;

type ContactApiPayload = {
  error?: string;
  fieldErrors?: Partial<Record<string, string>>;
} | null;

const defaultValues: ContactFormValues = {
  company: "",
  email: "",
  message: "",
  name: "",
};

function localizeContactError(message: string): string {
  switch (message) {
    case "Enter your name":
      return "Informe seu nome";
    case "Enter a valid email address":
      return "Informe um e-mail válido";
    case "Message must be 5000 characters or fewer":
      return "A mensagem deve ter até 5000 caracteres";
    case "Enter a message":
      return "Informe uma mensagem";
    default:
      return "Confira os dados informados.";
  }
}

function readApiErrorMessage(payload: ContactApiPayload): string {
  if (typeof payload?.error === "string" && payload.error.trim()) {
    return payload.error === "Too many requests. Try again shortly."
      ? "Muitas solicitações. Tente novamente em instantes."
      : "Não foi possível enviar a mensagem agora. Tente novamente.";
  }

  return "Algo deu errado. Tente novamente.";
}

export function ContactForm() {
  const [values, setValues] = useState<ContactFormValues>(defaultValues);
  const [errors, setErrors] = useState<ContactFormErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  function handleChange(field: keyof ContactFormValues) {
    return (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      const nextValue = event.target.value;

      setValues((currentValues) => ({
        ...currentValues,
        [field]: nextValue,
      }));

      if (field !== "company") {
        setErrors((currentErrors) => ({
          ...currentErrors,
          [field]: undefined,
        }));
      }

      setSubmitError(null);
      setSuccessMessage(null);
    };
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (isSubmitting) {
      return;
    }

    const formData = new FormData(event.currentTarget);
    const submittedValues = {
      company: String(formData.get("company") ?? values.company),
      email: String(formData.get("contact-email") ?? values.email),
      message: String(formData.get("contact-message") ?? values.message),
      name: String(formData.get("contact-name") ?? values.name),
    };
    const validationResult = contactFormSchema.safeParse(submittedValues);

    if (!validationResult.success) {
      const nextErrors: ContactFormErrors = {};

      for (const issue of validationResult.error.issues) {
        const field = issue.path[0];

        if (field === "name") {
          nextErrors.name = "Informe seu nome";
        }

        if (field === "email") {
          nextErrors.email = "Informe um e-mail válido";
        }

        if (field === "message") {
          nextErrors.message =
            issue.code === "too_big"
              ? "A mensagem deve ter até 5000 caracteres"
              : "Informe uma mensagem";
        }
      }

      setValues(submittedValues);
      setErrors(nextErrors);
      setSubmitError(null);
      setSuccessMessage(null);
      return;
    }

    setValues(validationResult.data);
    setErrors({});
    setSubmitError(null);
    setSuccessMessage(null);
    setIsSubmitting(true);

    try {
      const response = await fetch("/api/contact", {
        body: JSON.stringify(validationResult.data),
        headers: {
          "content-type": "application/json",
        },
        method: "POST",
      });
      const payload = (await response
        .json()
        .catch(() => null)) as ContactApiPayload;

      if (!response.ok) {
        setErrors({
          email:
            typeof payload?.fieldErrors?.email === "string"
              ? localizeContactError(payload.fieldErrors.email)
              : undefined,
          message:
            typeof payload?.fieldErrors?.message === "string"
              ? localizeContactError(payload.fieldErrors.message)
              : undefined,
          name:
            typeof payload?.fieldErrors?.name === "string"
              ? localizeContactError(payload.fieldErrors.name)
              : undefined,
        });
        setSubmitError(readApiErrorMessage(payload));
        return;
      }

      setValues(defaultValues);
      setErrors({});
      setSuccessMessage(
        `Sua mensagem foi enviada. Entraremos em contato por ${validationResult.data.email} se precisarmos de mais detalhes.`,
      );
    } catch {
      setSubmitError("Algo deu errado. Tente novamente.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section className="well p-5 sm:p-7">
      <form className="space-y-5" onSubmit={handleSubmit}>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-[10000px] top-auto h-px w-px overflow-hidden"
        >
          <label htmlFor="company">Empresa</label>
          <input
            autoComplete="off"
            id="company"
            name="company"
            onChange={handleChange("company")}
            tabIndex={-1}
            value={values.company}
          />
        </div>

        {successMessage ? (
          <div className="notice notice-success">{successMessage}</div>
        ) : null}

        {submitError ? (
          <div className="notice notice-danger">{submitError}</div>
        ) : null}

        <div className="grid gap-5 sm:grid-cols-2">
          <FieldShell
            autoComplete="name"
            disabled={isSubmitting}
            error={errors.name}
            label="Nome"
            name="contact-name"
            onChange={handleChange("name")}
            placeholder="Seu nome"
            readOnly={false}
            value={values.name}
          />
          <FieldShell
            autoComplete="email"
            disabled={isSubmitting}
            error={errors.email}
            label="E-mail"
            name="contact-email"
            onChange={handleChange("email")}
            placeholder="voce@exemplo.com"
            readOnly={false}
            type="email"
            value={values.email}
          />
        </div>

        <Field className="gap-2 text-sm">
          <FieldLabel
            className="text-[0.8125rem] font-semibold text-(--secondary)"
            htmlFor="contact-message"
          >
            Mensagem
          </FieldLabel>
          <Textarea
            aria-describedby="contact-message-description"
            aria-invalid={errors.message ? true : undefined}
            className={errors.message ? "border-(--danger)" : ""}
            disabled={isSubmitting}
            id="contact-message"
            name="contact-message"
            onChange={handleChange("message")}
            placeholder="Descreva sua solicitação e informe o e-mail da conta, nome do remetente ou título do documento, se necessário. Não inclua senhas ou links privados de assinatura."
            value={values.message}
          />
          {errors.message ? (
            <FieldError
              className="text-xs font-semibold text-(--danger)"
              id="contact-message-description"
            >
              {errors.message}
            </FieldError>
          ) : null}
        </Field>

        <div className="flex pt-1 sm:justify-end">
          <ShellButton loading={isSubmitting} type="submit">
            {isSubmitting ? "Enviando..." : "Enviar mensagem"}
          </ShellButton>
        </div>
      </form>
    </section>
  );
}
