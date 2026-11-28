"use client";

import { FileTextIcon, UploadIcon } from "lucide-react";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type KeyboardEvent,
} from "react";

import { FieldShell, ShellButton } from "@/components/shared/form-shell";
import { PageHeader } from "@/components/shared/page-header";
import { StepIndicator } from "@/components/shared/step-indicator";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { useHydrated } from "@/lib/use-hydrated";
import { BR_ENVELOPE_STEPS } from "@/lib/locale";
import { cacheDraftPdfBlob } from "@/lib/draft-pdf-cache";
import {
  renderPdfThumbnail,
  uploadEnvelopeThumbnail,
} from "@/lib/pdf-thumbnail";
import {
  describePdfPreviewFailure,
  PREVIEW_UNAVAILABLE_MESSAGE,
} from "@/lib/pdf-preview-error";
import { assertPdfPreviewRenderable } from "@/lib/pdfjs-client";
import { templateDraftRoleNamesSchema } from "@/lib/schemas/template";
import { type CreateEnvelopeResponse } from "@/lib/schemas/envelope";
import {
  classifyEnvelopeCreateFailure,
  resolveCreatedDraftPath,
  ENVELOPE_TITLE_LIMIT_REACHED_MESSAGE,
  ENVELOPE_TITLE_MAX_LENGTH,
  getEnvelopeTitleLengthError,
  localizeUploadMessage,
  suggestEnvelopeTitle,
  validateEnvelopeTitle,
} from "@/lib/upload-validation";

const DocumentComposer = dynamic(
  () => import("@/components/composer/document-composer"),
  { ssr: false },
);
const envelopeSteps = BR_ENVELOPE_STEPS;
const MAX_FILE_SIZE_BYTES = 20 * 1024 * 1024;

type UploadErrorCode = "invalid-type" | "preview-unavailable" | "too-large";

type UploadSummary = {
  file: File;
  fileName: string;
  sizeLabel: string;
};

const errorMessageMap: Record<UploadErrorCode, string> = {
  "invalid-type": "Somente arquivos PDF são aceitos. Envie um PDF válido.",
  "preview-unavailable": localizeUploadMessage(PREVIEW_UNAVAILABLE_MESSAGE),
  "too-large": "O arquivo excede o limite de 20 MB.",
};

function formatFileSize(sizeInBytes: number) {
  const sizeInMegabytes = sizeInBytes / (1024 * 1024);

  if (sizeInMegabytes >= 1) {
    return `${sizeInMegabytes.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} MB`;
  }

  return `${Math.max(1, Math.round(sizeInBytes / 1024))} KB`;
}

function isClientVisiblePdf(file: File): boolean {
  const normalizedName = file.name.toLowerCase();

  return (
    normalizedName.endsWith(".pdf") &&
    (file.type.length === 0 || file.type === "application/pdf")
  );
}

function UploadShellLayout({
  canContinue,
  templateMode = false,
  errorMessage,
  isBusy,
  isDragActive,
  isSubmitting = false,
  onDropzoneKeyDown,
  onOpenFilePicker,
  onRemoveFile,
  onTitleChange,
  onContinue,
  previewUrl,
  summary,
  title,
  titleError,
  titleHelper,
}: {
  canContinue: boolean;
  templateMode?: boolean;
  errorMessage: string | null;
  isBusy: boolean;
  isDragActive: boolean;
  isSubmitting?: boolean;
  onContinue?: () => void;
  onDropzoneKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void;
  onOpenFilePicker: () => void;
  onRemoveFile: () => void;
  onTitleChange: (event: ChangeEvent<HTMLInputElement>) => void;
  previewUrl: string | null;
  summary: UploadSummary | null;
  title: string;
  titleError: string | null;
  titleHelper: string | null;
}) {
  const dropzoneClasses = isBusy
    ? "border-(--accent) bg-(--accent-softer)"
    : errorMessage
      ? "border-[rgba(180,35,24,0.4)] bg-(--danger-soft)"
      : isDragActive
        ? "border-(--accent) bg-(--accent-softer)"
        : "border-(--border-strong) bg-(--surface) hover:border-(--accent) hover:bg-(--accent-softer)";

  return (
    <div className="space-y-5">
      <PageHeader
        action={
          <Link className="btn-quiet min-h-11 px-4" href="/templates">
            {templateMode ? "Voltar aos modelos" : "Usar um modelo"}
          </Link>
        }
        description={
          templateMode
            ? "Defina o documento e as funções; nenhum convite será enviado."
            : "Etapa 1 de 4 — Enviar documento"
        }
        title={templateMode ? "Novo modelo" : "Novo envelope"}
      />

      {!templateMode && <StepIndicator current={1} steps={envelopeSteps} />}

      <section
        className="panel p-5 sm:p-8"
        data-animate="enter"
        data-animate-delay="2"
      >
        <div className="space-y-6">
          <FieldShell
            disabled={isBusy}
            error={titleError ?? undefined}
            helper={titleHelper ?? undefined}
            label={templateMode ? "Nome do modelo" : "Título do envelope"}
            maxLength={ENVELOPE_TITLE_MAX_LENGTH}
            name="envelope-title"
            onChange={onTitleChange}
            placeholder="Ex.: Contrato de prestação de serviços"
            readOnly={false}
            value={title}
          />

          <div
            aria-busy={isBusy}
            aria-disabled={isBusy}
            aria-label="Área de envio do documento"
            className={cn(
              "cursor-pointer rounded-[1.25rem] border-2 border-dashed px-6 py-10 text-center transition sm:px-10 sm:py-12",
              dropzoneClasses,
            )}
            onClick={onOpenFilePicker}
            onDragLeave={isBusy ? undefined : () => undefined}
            onDragOver={undefined}
            onDrop={undefined}
            onKeyDown={onDropzoneKeyDown}
            role="button"
            tabIndex={isBusy ? -1 : 0}
          >
            <div className="mx-auto flex max-w-xl flex-col items-center gap-4">
              {isBusy ? (
                <>
                  <div
                    aria-label="Progresso do envio"
                    className="h-2 w-full max-w-sm overflow-hidden rounded-full bg-white"
                    role="progressbar"
                  >
                    <div className="h-full w-2/3 animate-pulse rounded-full bg-(--accent)" />
                  </div>
                  <div className="space-y-1.5">
                    <p className="text-lg font-bold tracking-[-0.02em] text-(--fg)">
                      Enviando...
                    </p>
                    <p className="text-sm leading-6 text-(--secondary)">
                      {templateMode
                        ? "Validando o PDF antes de posicionar os campos do modelo."
                        : "Validando o PDF antes de configurar os signatários."}
                    </p>
                  </div>
                </>
              ) : (
                <>
                  <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-(--accent-soft) text-(--accent)">
                    <UploadIcon
                      aria-hidden="true"
                      className="size-5"
                      strokeWidth={2.2}
                    />
                  </span>
                  <div className="space-y-1.5">
                    <p className="text-lg font-bold tracking-[-0.02em] text-(--fg)">
                      Arraste e solte seu PDF aqui
                    </p>
                    <p className="text-sm text-(--secondary)">
                      ou{" "}
                      <span className="font-bold text-(--accent-ink) underline decoration-[rgb(var(--accent-rgb)/0.35)] underline-offset-4">
                        clique para selecionar
                      </span>
                    </p>
                  </div>
                  <p className="text-[0.8125rem] font-medium text-(--tertiary)">
                    Somente PDF — máximo de 20 MB
                  </p>
                </>
              )}
            </div>
          </div>

          {errorMessage ? (
            <div
              className="rounded-2xl bg-(--danger-soft) px-5 py-4"
              role="alert"
            >
              <p className="text-sm font-semibold text-(--danger)">
                {errorMessage}
              </p>
            </div>
          ) : null}

          {summary ? (
            <section className="well flex items-center gap-4 p-3.5 pr-4">
              <span className="flex h-[4.5rem] w-14 shrink-0 items-center justify-center">
                {previewUrl ? (
                  // A blob: URL drawn in this browser from the chosen file.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    alt=""
                    className="max-h-full max-w-full rounded-[0.375rem] bg-white shadow-[0_1px_2px_rgba(28,29,43,0.08),0_4px_10px_rgba(28,29,43,0.10)] ring-1 ring-[rgba(28,29,43,0.06)]"
                    src={previewUrl}
                  />
                ) : (
                  <span className="inline-flex size-11 items-center justify-center rounded-xl bg-white text-(--accent)">
                    <FileTextIcon aria-hidden="true" className="size-5" />
                  </span>
                )}
              </span>
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="truncate text-sm font-bold text-(--fg)">
                  {summary.fileName}
                </p>
                <p className="text-[0.8125rem] text-(--tertiary)">
                  {summary.sizeLabel}
                </p>
              </div>
              <Button
                disabled={isBusy}
                onClick={onRemoveFile}
                size="sm"
                type="button"
                variant="outline"
              >
                Remover
              </Button>
            </section>
          ) : null}

          <div className="flex justify-end">
            <ShellButton
              disabled={!canContinue}
              loading={isSubmitting}
              onClick={onContinue}
            >
              Avançar →
            </ShellButton>
          </div>
        </div>
      </section>
    </div>
  );
}

// Sends the PDF straight to Vercel Blob with a signed URL from /api/uploads,
// then tells the app where it is. The Blob SDK is loaded only when used.
async function createDraftFromDirectUpload(input: {
  file: File;
  title: string;
  uploadPrefix: string;
  templateRoleNames?: string[];
}) {
  const { uploadPresigned } = await import("@vercel/blob/client");
  const uploadKey = `${input.uploadPrefix}${crypto.randomUUID()}.pdf`;

  await uploadPresigned(uploadKey, input.file, {
    access: "private",
    contentType: "application/pdf",
    handleUploadUrl: "/api/uploads",
  });

  return fetch("/api/envelopes", {
    body: JSON.stringify({
      filename: input.file.name,
      title: input.title,
      uploadKey,
      templateRoleNames: input.templateRoleNames,
    }),
    headers: { "content-type": "application/json" },
    method: "POST",
  });
}

async function createDraftFromForm(input: {
  file: File;
  title: string;
  templateRoleNames?: string[];
}) {
  const formData = new FormData();

  formData.append("file", input.file);
  formData.append("title", input.title);
  for (const name of input.templateRoleNames ?? [])
    formData.append("templateRoleNames", name);

  return fetch("/api/envelopes", {
    body: formData,
    method: "POST",
  });
}

type UploadShellProps = {
  /**
   * Where this user's browser may upload directly, ending in a slash, or
   * null when uploads go through the app.
   */
  directUploadPrefix?: string | null;
  contactRecipientId?: string;
  templateMode?: boolean;
};

export function UploadShell({
  directUploadPrefix = null,
  contactRecipientId,
  templateMode = false,
}: UploadShellProps) {
  const hydrated = useHydrated();
  const creatingRef = useRef(false);
  const [title, setTitle] = useState("");
  const [roles, setRoles] = useState("Cliente\nEmpresa");
  const roleNames = templateDraftRoleNamesSchema.safeParse(
    roles
      .split("\n")
      .map((name) => name.trim())
      .filter(Boolean),
  );
  const [composerOpen, setComposerOpen] = useState(false);
  const [summary, setSummary] = useState<UploadSummary | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [serverTitleError, setServerTitleError] = useState<string | null>(null);
  const [isCreatingDraft, setIsCreatingDraft] = useState(false);
  const [createdPath, setCreatedPath] = useState<string | null>(null);
  const [autoFilledTitle, setAutoFilledTitle] = useState<string | null>(null);
  const [isDragActive, setIsDragActive] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  // The first page of the chosen file as a small picture: shown beside the
  // file name here, then saved as the envelope's dashboard thumbnail.
  const thumbnailRef = useRef<Promise<Blob | null> | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  function startThumbnail(file: File | null) {
    setPreviewUrl(null);

    if (!file) {
      thumbnailRef.current = null;
      return;
    }

    const thumbnail = file
      .arrayBuffer()
      .then((buffer) => renderPdfThumbnail(new Uint8Array(buffer)))
      .catch(() => null);

    thumbnailRef.current = thumbnail;

    void thumbnail.then((blob) => {
      if (blob && thumbnailRef.current === thumbnail) {
        setPreviewUrl(URL.createObjectURL(blob));
      }
    });
  }

  function resetSelection(clearTitle: boolean) {
    startThumbnail(null);
    setSummary(null);
    setErrorMessage(null);
    setIsCreatingDraft(false);

    if (clearTitle) {
      setTitle((currentTitle) =>
        autoFilledTitle && currentTitle === autoFilledTitle ? "" : currentTitle,
      );
    }

    setAutoFilledTitle(null);
  }

  async function parseResponse<T>(
    response: Response,
  ): Promise<{ data: T | null; error: string | null }> {
    const payload = (await response.json().catch(() => null)) as
      { error?: string } | T | null;

    if (!response.ok) {
      return {
        data: null,
        error:
          payload && typeof payload === "object" && "error" in payload
            ? (payload.error ?? "Something went wrong. Please try again.")
            : "Something went wrong. Please try again.",
      };
    }

    return {
      data: payload as T,
      error: null,
    };
  }

  function beginUpload(file: File) {
    if (!isClientVisiblePdf(file)) {
      setErrorMessage(errorMessageMap["invalid-type"]);
      setSummary(null);
      startThumbnail(null);
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      setErrorMessage(errorMessageMap["too-large"]);
      setSummary(null);
      startThumbnail(null);
      return;
    }

    startThumbnail(file);

    const titleSuggestion = suggestEnvelopeTitle(file.name);

    setSummary({
      file,
      fileName: file.name,
      sizeLabel: formatFileSize(file.size),
    });
    setErrorMessage(null);

    if (title.trim().length === 0) {
      setTitle(titleSuggestion);
      setAutoFilledTitle(titleSuggestion);
      setServerTitleError(null);
    }
  }

  function handleFileSelection(file: File | null) {
    setIsDragActive(false);

    if (!hydrated || creatingRef.current || !file) {
      return;
    }

    beginUpload(file);
  }

  function handleInputChange(event: ChangeEvent<HTMLInputElement>) {
    const selectedFile = event.target.files?.[0] ?? null;
    handleFileSelection(selectedFile);
    event.target.value = "";
  }

  function handleRemoveFile() {
    if (creatingRef.current) return;
    resetSelection(true);
  }

  function handleTitleChange(event: ChangeEvent<HTMLInputElement>) {
    const nextTitle = event.target.value;
    setTitle(nextTitle);
    setServerTitleError(null);

    if (autoFilledTitle && nextTitle !== autoFilledTitle) {
      setAutoFilledTitle(null);
    }
  }

  function openFilePicker() {
    if (!hydrated || creatingRef.current) {
      return;
    }

    fileInputRef.current?.click();
  }

  function handleDropzoneKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openFilePicker();
    }
  }

  async function handleContinue() {
    if (
      !hydrated ||
      creatingRef.current ||
      !summary ||
      (templateMode && !roleNames.success)
    ) {
      return;
    }

    const clientTitleError = validateEnvelopeTitle(title);

    if (clientTitleError) {
      setServerTitleError(localizeUploadMessage(clientTitleError));
      return;
    }

    creatingRef.current = true;
    setIsCreatingDraft(true);
    setErrorMessage(null);
    setServerTitleError(null);

    // Capture the selected file and thumbnail together. Controls remain locked
    // until creation succeeds or fails.
    const thumbnailForDraft = thumbnailRef.current;
    let committed = false;
    let requestStarted = false;

    try {
      try {
        // A successful thumbnail already rendered page one of this exact file.
        // Reuse it instead of launching two concurrent PDF.js document tasks.
        if (!(await thumbnailForDraft))
          await assertPdfPreviewRenderable(summary.file);
      } catch (error) {
        setErrorMessage(
          localizeUploadMessage(describePdfPreviewFailure(error)),
        );
        creatingRef.current = false;
        setIsCreatingDraft(false);
        return;
      }

      const draftInput = {
        file: summary.file,
        title: title.trim(),
        templateRoleNames:
          templateMode && roleNames.success ? roleNames.data : undefined,
      };
      requestStarted = true;
      const response = directUploadPrefix
        ? await createDraftFromDirectUpload({
            ...draftInput,
            uploadPrefix: directUploadPrefix,
          })
        : await createDraftFromForm(draftInput);
      committed = response.ok;
      const payload = await parseResponse<CreateEnvelopeResponse>(response);
      if (committed && (!payload.data || payload.error)) {
        setErrorMessage(
          "O rascunho pode ter sido criado. Confira seus documentos antes de tentar novamente.",
        );
        setCreatedPath("/dashboard");
        return;
      }

      if (!payload.data || payload.error) {
        const failure = classifyEnvelopeCreateFailure({
          error: payload.error,
          status: response.status,
        });

        if (failure.target === "title") {
          setServerTitleError(localizeUploadMessage(failure.message));
        } else {
          setErrorMessage(localizeUploadMessage(failure.message));
        }

        if (failure.clearSelectedFile) {
          setSummary(null);
          startThumbnail(null);
        }

        creatingRef.current = false;
        setIsCreatingDraft(false);
        return;
      }

      const redirectPath = resolveCreatedDraftPath(
        payload.data,
        templateMode,
        contactRecipientId,
      );
      if (!redirectPath) {
        // A 2xx response may already have committed a draft. Never blindly
        // submit again when the response cannot be used for navigation.
        setErrorMessage(
          "O rascunho pode ter sido criado. Confira seus documentos antes de tentar novamente.",
        );
        setCreatedPath("/dashboard");
        return;
      }
      // Local caching is an optimization, not a prerequisite for a committed draft.
      void cacheDraftPdfBlob(payload.data.envelopeId, summary.file).catch(
        () => undefined,
      );

      // Not waited for: the dashboard draws one later if this is lost.
      const createdEnvelopeId = payload.data.envelopeId;

      void thumbnailForDraft?.then((thumbnail) =>
        thumbnail
          ? uploadEnvelopeThumbnail(createdEnvelopeId, thumbnail)
          : false,
      );

      setCreatedPath(redirectPath);
      // Cross the app/canvas layout boundary with an actual navigation.
      // The server reads the newly committed draft; no stale router payload.
      window.location.assign(redirectPath);
    } catch {
      if (committed || requestStarted) {
        setErrorMessage(
          "Não foi possível confirmar o envio. Confira seus documentos antes de repetir.",
        );
        setCreatedPath((current) => current ?? "/dashboard");
        return;
      }
      setErrorMessage("Algo deu errado. Tente novamente.");
      creatingRef.current = false;
      setIsCreatingDraft(false);
    }
  }

  const lengthError = getEnvelopeTitleLengthError(title);
  const titleError = lengthError
    ? localizeUploadMessage(lengthError)
    : serverTitleError;
  const titleHelper =
    !titleError && title.length >= ENVELOPE_TITLE_MAX_LENGTH
      ? localizeUploadMessage(ENVELOPE_TITLE_LIMIT_REACHED_MESSAGE)
      : null;
  const canContinue =
    hydrated &&
    !isCreatingDraft &&
    summary != null &&
    validateEnvelopeTitle(title) === null &&
    (!templateMode || roleNames.success);

  return (
    <div
      onDragLeave={() => setIsDragActive(false)}
      onDragOver={(event) => {
        event.preventDefault();
        if (!isCreatingDraft) {
          setIsDragActive(true);
        }
      }}
      onDrop={(event: DragEvent<HTMLDivElement>) => {
        event.preventDefault();

        if (isCreatingDraft) {
          return;
        }

        handleFileSelection(event.dataTransfer.files?.[0] ?? null);
      }}
    >
      <input
        accept=".pdf,application/pdf"
        aria-label="Enviar PDF"
        className="sr-only"
        disabled={!hydrated || isCreatingDraft}
        onChange={handleInputChange}
        ref={fileInputRef}
        type="file"
      />
      <div className="mb-3 flex justify-end">
        <Button
          type="button"
          variant="outline"
          disabled={!hydrated || isCreatingDraft}
          onClick={() => setComposerOpen(true)}
        >
          Escrever ou importar documento
        </Button>
      </div>
      {composerOpen ? (
        <DocumentComposer
          initialTitle={title}
          onCancel={() => setComposerOpen(false)}
          onPdf={(file, documentTitle) => {
            beginUpload(file);
            setTitle(documentTitle);
            setAutoFilledTitle(null);
            setServerTitleError(null);
            setComposerOpen(false);
          }}
        />
      ) : null}
      {templateMode && (
        <section className="panel mb-4 p-5">
          <label
            className="block text-sm font-semibold"
            htmlFor="template-role-names"
          >
            Funções de assinatura (uma por linha)
          </label>
          <textarea
            id="template-role-names"
            rows={3}
            maxLength={6100}
            className="field-input mt-2 w-full"
            value={roles}
            disabled={!hydrated || isCreatingDraft}
            onChange={(event) => setRoles(event.target.value)}
          />
          <p className="mt-2 text-xs text-(--secondary)">
            Ex.: Cliente, Empresa. Os nomes e e-mails reais serão informados
            somente ao usar o modelo.
          </p>
          {!roleNames.success && (
            <p role="alert" className="text-sm text-(--danger)">
              Informe funções válidas e distintas.
            </p>
          )}
        </section>
      )}
      {createdPath ? (
        <div
          className="notice flex flex-wrap items-center justify-between gap-2"
          role="status"
        >
          <span>
            O envio foi processado. Continue para conferir o rascunho.
          </span>
          <a className="btn-quiet" href={createdPath}>
            Abrir rascunho ou documentos →
          </a>
        </div>
      ) : null}
      <UploadShellLayout
        templateMode={templateMode}
        canContinue={canContinue}
        errorMessage={errorMessage}
        isBusy={!hydrated || isCreatingDraft}
        isDragActive={isDragActive}
        isSubmitting={isCreatingDraft}
        onContinue={handleContinue}
        onDropzoneKeyDown={handleDropzoneKeyDown}
        onOpenFilePicker={openFilePicker}
        onRemoveFile={handleRemoveFile}
        onTitleChange={handleTitleChange}
        previewUrl={previewUrl}
        summary={summary}
        title={title}
        titleError={titleError}
        titleHelper={titleHelper}
      />
    </div>
  );
}
