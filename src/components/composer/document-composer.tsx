"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Bold,
  Italic,
  Underline,
  List,
  ListOrdered,
  Undo2,
  Redo2,
  Table2,
  FileUp,
  ImagePlus,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  Pilcrow,
  FileText,
  Link2,
  Strikethrough,
  ListChecks,
  IndentIncrease,
  IndentDecrease,
  Eraser,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ShellButton } from "@/components/shared/form-shell";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  ComposerEditor,
  EMPTY_DOCUMENT,
  type FormatState,
} from "@/lib/composer/editor";
import { COMPOSER_FONTS, FONT_SIZES_PT } from "@/lib/composer/fonts";
import {
  COMPOSER_IMPORT_ACCEPT,
  importDocumentFile,
} from "@/lib/composer/import";
import { composerLink } from "@/lib/composer/link";
import {
  defaultPageSetup,
  PAGE_SIZES,
  MARGIN_PRESETS,
  matchMarginPreset,
  type PageSizeId,
  type PageOrientation,
  type MarginPreset,
} from "@/lib/composer/page";
import { ensureComposerStyles, renderDocumentPdf } from "@/lib/composer/pdf";

export default function DocumentComposer({
  initialTitle,
  onCancel,
  onPdf,
}: {
  initialTitle: string;
  onCancel: () => void;
  onPdf: (file: File, title: string) => void;
}) {
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const editor = useRef<ComposerEditor | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const busyRef = useRef(false);
  const aliveRef = useRef(false);
  const dirtyRef = useRef(false);
  const [title, setTitle] = useState(initialTitle);
  const [page, setPage] = useState(defaultPageSetup);
  const [format, setFormat] = useState<FormatState | null>(null);
  const [empty, setEmpty] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notes, setNotes] = useState<string[]>([]);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [pendingImport, setPendingImport] = useState<File | null>(null);
  const [linkDraft, setLinkDraft] = useState<string | null>(null);
  const [linkError, setLinkError] = useState("");
  const [pdf, setPdf] = useState<{
    file: File;
    url: string;
    pageCount: number;
    title: string;
  } | null>(null);

  const refresh = () => {
    const current = editor.current;
    if (!current) return;
    setFormat(current.getState());
    setEmpty(current.isEmpty());
  };

  useEffect(() => {
    aliveRef.current = true;
    if (!root) return;
    ensureComposerStyles();
    const instance = new ComposerEditor(root, EMPTY_DOCUMENT, {
      onChange: () => {
        dirtyRef.current = true;
        setPdf(null);
        refresh();
      },
      onSelectionChange: refresh,
      onImageSelect: refresh,
      onLinkShortcut: openLink,
      onFilesDropped: (files) => {
        if (busyRef.current) return;
        if (files.every((file) => /^image\//.test(file.type)))
          void addImages(files);
        else if (files.length === 1 && files[0]) requestImport(files[0]);
        else setError("Importe um documento por vez.");
      },
      onNotice: () =>
        setError(
          "Não foi possível concluir a edição. Verifique o arquivo ou a seleção.",
        ),
    });
    editor.current = instance;
    refresh();
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (dirtyRef.current) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => {
      aliveRef.current = false;
      instance.destroy();
      editor.current = null;
      window.removeEventListener("beforeunload", beforeUnload);
    };
    // The editor owns its DOM and listeners for the lifetime of this dialog.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [root]);

  useEffect(
    () => () => {
      if (pdf) URL.revokeObjectURL(pdf.url);
    },
    [pdf],
  );

  function openLink() {
    if (busyRef.current || !editor.current) return;
    setLinkError("");
    setLinkDraft(editor.current.currentLink()?.getAttribute("href") ?? "");
  }

  function applyLink() {
    if (busyRef.current || linkDraft === null) return;
    const href = composerLink(linkDraft);
    if (!href) {
      setLinkError(
        "Informe um endereço https://, http://, mailto: ou tel: válido.",
      );
      return;
    }
    editor.current?.setLink(href);
    setLinkDraft(null);
    setLinkError("");
  }

  function setWorking(value: boolean) {
    busyRef.current = value;
    setBusy(value);
    if (editor.current)
      editor.current.root.contentEditable = value ? "false" : "true";
  }

  function changePage(next: typeof page) {
    setPage(next);
    dirtyRef.current = true;
    setPdf(null);
  }

  function requestImport(file: File) {
    if (busyRef.current) return;
    if (editor.current && !editor.current.isEmpty()) {
      setPendingImport(file);
      return;
    }
    void importFile(file);
  }

  async function importFile(file: File) {
    if (busyRef.current) return;
    setPendingImport(null);
    setWorking(true);
    setError(null);
    try {
      const imported = await importDocumentFile(file);
      if (!aliveRef.current || !editor.current) return;
      editor.current.setHtml(imported.html);
      if (imported.page) setPage(imported.page);
      if (imported.title) setTitle(imported.title.slice(0, 160));
      setNotes([
        "Confira todo o conteúdo e a formatação. O arquivo original não será alterado. Cabeçalhos, rodapés, notas e outros recursos do Word podem não ser reproduzidos.",
        ...imported.notes,
      ]);
      dirtyRef.current = true;
    } catch {
      if (aliveRef.current)
        setError(
          "Não foi possível importar o documento. Use um arquivo válido de até 20 MB ou exporte-o como PDF.",
        );
    } finally {
      if (aliveRef.current) setWorking(false);
    }
  }

  async function addImages(files: File[]) {
    if (busyRef.current) return;
    setError(null);
    setWorking(true);
    try {
      await editor.current?.insertImageFiles(files);
    } catch {
      if (aliveRef.current) setError("Não foi possível inserir a imagem.");
    } finally {
      if (aliveRef.current) setWorking(false);
    }
  }

  async function generate() {
    if (
      busyRef.current ||
      !editor.current ||
      editor.current.isEmpty() ||
      !title.trim()
    )
      return;
    setWorking(true);
    setError(null);
    setPdf(null);
    try {
      const rendered = await renderDocumentPdf({
        html: editor.current.getHtml(),
        page,
        title: title.trim(),
      });
      if (!aliveRef.current) return;
      const file = new File([rendered.bytes as BlobPart], "documento.pdf", {
        type: "application/pdf",
      });
      setPdf({
        file,
        url: URL.createObjectURL(file),
        pageCount: rendered.pageCount,
        title: title.trim(),
      });
    } catch (failure) {
      if (aliveRef.current)
        setError(
          failure instanceof Error &&
            /^(O documento|O PDF|Margens inválidas|Uma imagem|Documento muito grande|Documento complexo)/.test(
              failure.message,
            )
            ? failure.message
            : "Não foi possível gerar o PDF. Confira a formatação e tente novamente.",
        );
    } finally {
      if (aliveRef.current) setWorking(false);
    }
  }

  function close() {
    if (busyRef.current) return;
    if (dirtyRef.current) setConfirmDiscard(true);
    else onCancel();
  }
  function acceptPdf() {
    if (!pdf || busyRef.current) return;
    dirtyRef.current = false;
    onPdf(pdf.file, pdf.title);
  }

  function tool(
    label: string,
    icon: ReactNode,
    action: () => void,
    active?: boolean,
    disabled = false,
  ) {
    return (
      <Button
        type="button"
        variant="outline"
        size="icon"
        aria-label={label}
        title={label}
        aria-pressed={active}
        disabled={busy || disabled || !format}
        onPointerDown={(event) => event.preventDefault()}
        onClick={action}
        className={active ? "bg-(--accent-soft) text-(--accent-ink)" : ""}
      >
        {icon}
      </Button>
    );
  }
  const { width, height } = PAGE_SIZES[page.size];
  const documentWidth = page.orientation === "landscape" ? height : width;
  const documentHeight = page.orientation === "landscape" ? width : height;

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="flex max-h-[94dvh] w-[calc(100%-1rem)] max-w-[calc(100%-1rem)] flex-col overflow-y-auto p-3 sm:max-w-[1100px] sm:p-6"
        onEscapeKeyDown={(event) => {
          event.preventDefault();
          close();
        }}
        onPointerDownOutside={(event) => event.preventDefault()}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <DialogTitle>Escrever documento</DialogTitle>
            <DialogDescription>
              Edite no navegador e revise o PDF antes de enviar. O texto não é
              salvo neste dispositivo.
            </DialogDescription>
          </div>
          <ShellButton onClick={close} disabled={busy} variant="secondary">
            Fechar editor
          </ShellButton>
        </div>
        {confirmDiscard ? (
          <div
            className="notice notice-warning flex flex-wrap items-center gap-2"
            role="alert"
          >
            <p className="flex-1">Descartar as alterações deste documento?</p>
            <ShellButton
              variant="secondary"
              onClick={() => setConfirmDiscard(false)}
            >
              Continuar editando
            </ShellButton>
            <ShellButton
              onClick={() => {
                dirtyRef.current = false;
                onCancel();
              }}
            >
              Descartar
            </ShellButton>
          </div>
        ) : null}
        {pendingImport ? (
          <div
            className="notice notice-warning flex flex-wrap items-center gap-2"
            role="alert"
          >
            <p className="flex-1">
              Substituir o conteúdo atual pelo arquivo importado?
            </p>
            <ShellButton
              variant="secondary"
              onClick={() => setPendingImport(null)}
            >
              Cancelar
            </ShellButton>
            <ShellButton onClick={() => void importFile(pendingImport)}>
              Importar
            </ShellButton>
          </div>
        ) : null}
        <label className="block text-sm font-medium">
          Título do documento
          <input
            className="field-input mt-1 w-full"
            value={title}
            maxLength={160}
            disabled={busy}
            onChange={(event) => {
              setTitle(event.target.value);
              dirtyRef.current = true;
              setPdf(null);
            }}
          />
        </label>
        <div
          className="flex flex-wrap items-center gap-2"
          role="group"
          aria-label="Ferramentas de edição"
        >
          {tool(
            "Desfazer edição",
            <Undo2 aria-hidden="true" />,
            () => editor.current?.undo(),
            undefined,
            !format?.canUndo,
          )}
          {tool(
            "Refazer edição",
            <Redo2 aria-hidden="true" />,
            () => editor.current?.redo(),
            undefined,
            !format?.canRedo,
          )}
          {tool(
            "Negrito",
            <Bold aria-hidden="true" />,
            () => editor.current?.toggleMark("bold"),
            format?.bold,
          )}
          {tool(
            "Itálico",
            <Italic aria-hidden="true" />,
            () => editor.current?.toggleMark("italic"),
            format?.italic,
          )}
          {tool(
            "Sublinhado",
            <Underline aria-hidden="true" />,
            () => editor.current?.toggleMark("underline"),
            format?.underline,
          )}
          {tool(
            "Tachado",
            <Strikethrough aria-hidden="true" />,
            () => editor.current?.toggleMark("strikeThrough"),
            format?.strike,
          )}
          {tool(
            "Lista com marcadores",
            <List aria-hidden="true" />,
            () => editor.current?.toggleList("ul"),
            format?.list === "ul",
          )}
          {tool(
            "Lista numerada",
            <ListOrdered aria-hidden="true" />,
            () => editor.current?.toggleList("ol"),
            format?.list === "ol",
          )}
          {tool(
            "Lista de verificação",
            <ListChecks aria-hidden="true" />,
            () => editor.current?.toggleList("checklist"),
            format?.list === "checklist",
          )}
          {tool(
            "Alinhar à esquerda",
            <AlignLeft aria-hidden="true" />,
            () => editor.current?.setAlign("left"),
            format?.align === "left",
          )}
          {tool(
            "Centralizar",
            <AlignCenter aria-hidden="true" />,
            () => editor.current?.setAlign("center"),
            format?.align === "center",
          )}
          {tool(
            "Alinhar à direita",
            <AlignRight aria-hidden="true" />,
            () => editor.current?.setAlign("right"),
            format?.align === "right",
          )}
          {tool(
            "Justificar",
            <AlignJustify aria-hidden="true" />,
            () => editor.current?.setAlign("justify"),
            format?.align === "justify",
          )}
          {tool("Aumentar recuo", <IndentIncrease aria-hidden="true" />, () =>
            editor.current?.indent(),
          )}
          {tool("Diminuir recuo", <IndentDecrease aria-hidden="true" />, () =>
            editor.current?.outdent(),
          )}
          {tool("Limpar formatação", <Eraser aria-hidden="true" />, () =>
            editor.current?.clearFormatting(),
          )}
          {tool(
            "Inserir ou editar link",
            <Link2 aria-hidden="true" />,
            openLink,
            Boolean(format?.link),
          )}
          {tool("Inserir tabela", <Table2 aria-hidden="true" />, () =>
            editor.current?.insertTable(2, 2),
          )}
          {tool("Quebra de página", <Pilcrow aria-hidden="true" />, () =>
            editor.current?.insertPageBreak(),
          )}
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() => fileInput.current?.click()}
          >
            <FileUp aria-hidden="true" /> Importar arquivo
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() => imageInput.current?.click()}
          >
            <ImagePlus aria-hidden="true" /> Imagem
          </Button>
          <input
            className="sr-only"
            ref={fileInput}
            aria-label="Importar documento"
            type="file"
            accept={COMPOSER_IMPORT_ACCEPT}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) requestImport(file);
            }}
          />
          <input
            className="sr-only"
            ref={imageInput}
            aria-label="Inserir imagem"
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif,image/bmp"
            onChange={(event) => {
              const files = Array.from(event.target.files ?? []);
              event.target.value = "";
              void addImages(files);
            }}
          />
        </div>
        {linkDraft !== null ? (
          <section
            aria-label="Editar link"
            className="rounded-xl border border-(--border) p-3 space-y-2"
          >
            <label className="block text-sm font-medium">
              Endereço do link
              <input
                autoFocus
                type="text"
                inputMode="url"
                className="field-input mt-1 w-full"
                value={linkDraft}
                disabled={busy}
                onChange={(event) => {
                  setLinkDraft(event.target.value);
                  setLinkError("");
                }}
              />
            </label>
            <p className="text-xs text-(--secondary)">
              Links válidos são incluídos no PDF como áreas clicáveis. Confira o
              endereço e todas as páginas antes de usar o documento.
            </p>
            {linkError ? (
              <p role="alert" className="text-sm text-(--danger)">
                {linkError}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Button type="button" disabled={busy} onClick={applyLink}>
                Aplicar link
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => {
                  editor.current?.removeLink();
                  setLinkDraft(null);
                }}
              >
                Remover link
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setLinkDraft(null);
                  editor.current?.focus();
                }}
              >
                Cancelar
              </Button>
            </div>
          </section>
        ) : null}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          <label className="text-xs font-medium">
            Estilo
            <select
              className="field-input mt-1 w-full"
              disabled={busy || !format}
              value={format?.block ?? "p"}
              onChange={(event) =>
                editor.current?.setBlockType(
                  event.target.value as FormatState["block"],
                )
              }
            >
              {[
                ["p", "Parágrafo"],
                ["title", "Título"],
                ["subtitle", "Subtítulo"],
                ["h1", "Cabeçalho 1"],
                ["h2", "Cabeçalho 2"],
                ["h3", "Cabeçalho 3"],
                ["h4", "Cabeçalho 4"],
                ["h5", "Cabeçalho 5"],
                ["h6", "Cabeçalho 6"],
                ["blockquote", "Citação"],
                ["pre", "Pré-formatado"],
              ].map(([v, label]) => (
                <option key={v} value={v}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-medium">
            Fonte
            <select
              className="field-input mt-1 w-full"
              disabled={busy || !format}
              value={format?.fontFamily ?? "Arial"}
              onChange={(event) =>
                editor.current?.setFontFamily(event.target.value)
              }
            >
              {COMPOSER_FONTS.map((font) => (
                <option key={font.family}>{font.family}</option>
              ))}
            </select>
          </label>
          <label className="text-xs font-medium">
            Tamanho
            <select
              className="field-input mt-1 w-full"
              disabled={busy || !format}
              value={format?.fontSizePt ?? 11}
              onChange={(event) =>
                editor.current?.setFontSize(Number(event.target.value))
              }
            >
              {FONT_SIZES_PT.map((size) => (
                <option key={size} value={size}>
                  {size} pt
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-medium">
            Papel
            <select
              className="field-input mt-1 w-full"
              disabled={busy}
              value={page.size}
              onChange={(event) =>
                changePage({ ...page, size: event.target.value as PageSizeId })
              }
            >
              {Object.entries(PAGE_SIZES).map(([key, value]) => (
                <option key={key} value={key}>
                  {value.label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-medium">
            Orientação
            <select
              className="field-input mt-1 w-full"
              disabled={busy}
              value={page.orientation}
              onChange={(event) =>
                changePage({
                  ...page,
                  orientation: event.target.value as PageOrientation,
                })
              }
            >
              <option value="portrait">Retrato</option>
              <option value="landscape">Paisagem</option>
            </select>
          </label>
          <label className="text-xs font-medium">
            Margens
            <select
              className="field-input mt-1 w-full"
              disabled={busy}
              onChange={(event) => {
                const preset = event.target.value as MarginPreset;
                if (MARGIN_PRESETS[preset])
                  changePage({
                    ...page,
                    margins: { ...MARGIN_PRESETS[preset] },
                  });
              }}
              value={matchMarginPreset(page.margins) ?? "custom"}
            >
              <option value="custom" disabled>
                Personalizadas (importadas)
              </option>
              <option value="narrow">Estreitas</option>
              <option value="normal">Normais</option>
              <option value="wide">Largas</option>
            </select>
          </label>
        </div>
        <details className="rounded-xl border border-(--border) p-3">
          <summary className="cursor-pointer text-sm font-semibold">
            Mais opções de edição
          </summary>
          <div className="mt-3 flex flex-wrap items-end gap-2">
            <label className="text-xs font-medium">
              Entrelinhas
              <select
                className="field-input mt-1 w-full"
                value={format?.lineHeight ?? 1.15}
                disabled={busy || !format}
                onChange={(event) =>
                  editor.current?.setLineHeight(Number(event.target.value))
                }
              >
                {![1, 1.15, 1.5, 2].includes(format?.lineHeight ?? 1.15) ? (
                  <option value={format?.lineHeight}>
                    {format?.lineHeight}
                  </option>
                ) : null}
                {[1, 1.15, 1.5, 2].map((value) => (
                  <option key={value} value={value}>
                    {value.toLocaleString("pt-BR")}
                  </option>
                ))}
              </select>
            </label>
            {(
              [
                ["Inserir data", () => editor.current?.insertDate()],
                [
                  "Linhas para assinatura",
                  () => editor.current?.insertSignatureBlock(),
                ],
                [
                  "Linha horizontal",
                  () => editor.current?.insertHorizontalRule(),
                ],
                [
                  "Sobrescrito",
                  () => editor.current?.toggleMark("superscript"),
                ],
                ["Subscrito", () => editor.current?.toggleMark("subscript")],
              ] as const
            ).map(([label, action]) => (
              <Button
                key={label}
                type="button"
                variant="outline"
                disabled={busy || !format}
                onPointerDown={(event) => event.preventDefault()}
                onClick={action}
              >
                {label}
              </Button>
            ))}
          </div>
          <p className="mt-2 text-xs text-(--secondary)">
            Linhas para assinatura são apenas conteúdo do documento. Os campos
            de assinatura são inseridos na próxima etapa.
          </p>
        </details>
        {format?.inTable ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-(--secondary)">Tabela:</span>
            {(
              [
                ["rowAbove", "Linha acima"],
                ["rowBelow", "Linha abaixo"],
                ["columnLeft", "Coluna à esquerda"],
                ["columnRight", "Coluna à direita"],
                ["toggleHeader", "Alternar cabeçalho"],
                ["toggleBorders", "Alternar bordas"],
                ["deleteRow", "Excluir linha"],
                ["deleteColumn", "Excluir coluna"],
                ["deleteTable", "Excluir tabela"],
              ] as const
            ).map(([action, label]) => (
              <Button
                key={action}
                type="button"
                variant="outline"
                size="sm"
                disabled={busy}
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => editor.current?.tableAction(action)}
              >
                {label}
              </Button>
            ))}
          </div>
        ) : null}
        {error ? (
          <p role="alert" className="notice notice-danger">
            {error}
          </p>
        ) : null}
        {notes.length ? (
          <div className="notice notice-warning text-sm">
            {notes.map((note, i) => (
              <p key={i}>{note}</p>
            ))}
          </div>
        ) : null}
        {!format ? (
          <p role="status" className="text-sm text-(--secondary)">
            Carregando editor…
          </p>
        ) : null}
        <div className="min-h-[280px] flex-1 overflow-auto rounded-xl bg-(--surface) p-3 sm:p-6">
          <div
            className="mx-auto bg-white shadow-sm"
            style={{
              width: `${documentWidth}pt`,
              minHeight: `${documentHeight}pt`,
              padding: `${page.margins.top}pt ${page.margins.right}pt ${page.margins.bottom}pt ${page.margins.left}pt`,
            }}
          >
            <div
              ref={setRoot}
              role="textbox"
              aria-multiline="true"
              aria-busy={!format || busy}
              aria-label="Conteúdo do documento"
              className="composer-doc composer-editing min-h-[320px]"
            />
          </div>
        </div>
        {pdf ? (
          <section className="space-y-2" aria-label="PDF gerado">
            <p role="status" className="font-medium">
              PDF gerado · {pdf.pageCount}{" "}
              {pdf.pageCount === 1 ? "página" : "páginas"}
            </p>
            <p className="text-sm text-(--secondary)">
              Abra e confira todas as páginas antes de usar este documento.
            </p>
            <div className="flex flex-wrap gap-2">
              <a
                className="btn-quiet min-h-11 px-4"
                href={pdf.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                <FileText size={16} aria-hidden="true" /> Conferir PDF
              </a>
              <ShellButton onClick={acceptPdf}>Usar este PDF</ShellButton>
            </div>
          </section>
        ) : (
          <div className="flex justify-end">
            <ShellButton
              disabled={!format || empty || !title.trim()}
              loading={busy}
              onClick={() => void generate()}
            >
              {busy ? "Processando…" : "Gerar PDF para revisão"}
            </ShellButton>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
