"use client";

import {
  Undo2,
  Redo2,
  Copy,
  X,
  CalendarIcon,
  CaseSensitiveIcon,
  CircleDotIcon,
  HashIcon,
  SignatureIcon,
  SquareCheckIcon,
  SquareChevronDownIcon,
  TypeIcon,
  UserRoundIcon,
  type LucideIcon,
} from "lucide-react";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type Dispatch,
  type DragEvent as ReactDragEvent,
  type PointerEvent as ReactPointerEvent,
  type MutableRefObject,
  type RefObject,
  type MouseEvent,
  type SetStateAction,
} from "react";

import {
  startHistory,
  editHistory,
  undoHistory,
  redoHistory,
} from "@/lib/builder-history";
import {
  buildFieldRequest,
  serializeFieldRequest,
  readFieldSaveReceipt,
  builderSaveError,
} from "@/lib/builder-persistence";
import { useHydrated } from "@/lib/use-hydrated";
import {
  arrangeFields,
  snapField,
  type LayoutAction,
} from "@/lib/builder-layout";
import {
  copySelectionToPage,
  duplicatePageFields,
  movePageSelection,
} from "@/lib/builder-precision";
import { FieldPrecisionEditor } from "./field-precision-editor";
import { type PrepareEnvelopeData } from "@/lib/envelopes";
import {
  describeBrChoiceFieldProblem,
  findChoiceFieldProblem,
  labelTextToShow,
  MAX_FIELD_OPTIONS,
  MAX_FIELD_OPTION_LENGTH,
  MAX_RADIO_GROUP_BUTTONS,
  optionsTextToShow,
  parseOptionLines,
} from "@/lib/field-choices";
import { getInitials } from "@/lib/initials";
import {
  releaseStaleFocusForCanvas,
  shouldDeleteSelectedFieldOnKeydown,
} from "@/lib/prepare-shortcuts";
import { toWellFormedText } from "@/lib/whole-characters";
import { type FieldPlacement } from "@/lib/schemas/field";
import { CanvasShell } from "@/components/layout/canvas-shell";
import { Button } from "@/components/ui/button";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
} from "@/components/layout/nav-items";
import {
  beginDocumentPanGesture,
  clampDocumentZoomLevel,
  DEFAULT_DOCUMENT_ZOOM_LEVEL,
  DocumentZoomControls,
  endDocumentPanGesture,
  moveDocumentPanGesture,
  type DocumentPanGesture,
  DOCUMENT_ZOOM_STEP,
} from "@/components/shared/document-viewport";
import { getCachedDraftPdfBlob } from "@/lib/draft-pdf-cache";
import {
  moveFieldRect,
  placeFieldAtViewportPoint,
  resizeFieldRectFromHandle,
  type FieldResizeHandle,
} from "@/lib/utils/pdf-coords";
import { InteractivePlacedField } from "./interactive-placed-field";
import { PdfPageCanvas } from "./pdf-page-canvas";
import { PdfPageNavigator } from "./pdf-page-navigator";
import { getSignerPalette } from "./signer-palette";

type PrepareFieldType = FieldPlacement["type"];

type PrepareLiveShellProps = {
  envelopeId: string;
  initialState?: "error";
  record?: PrepareEnvelopeData;
};

type PrepareField = FieldPlacement & {
  id: string;
};

type LiveFieldSource = Array<{
  groupId?: string;
  height: number;
  id: string;
  label?: string;
  options?: string[];
  page: number;
  required: boolean;
  signerId: string;
  type: PrepareFieldType;
  width: number;
  x: number;
  y: number;
}>;

type PrepareShellSigner = {
  color: string;
  email: string;
  id: string;
  name: string;
  order: number;
  tint: string;
};

type FieldTool = {
  defaultHeight: number;
  defaultWidth: number;
  label: string;
  minHeight: number;
  minWidth: number;
  placeholderLabel: string;
  type: PrepareFieldType;
};

type SignerCardProps = {
  fieldCount: number;
  hasSignatureField: boolean;
  isActive: boolean;
  onSelect: () => void;
  signer: PrepareShellSigner;
};

type FieldToolButtonProps = {
  isActive: boolean;
  onSelect: () => void;
  tool: FieldTool;
};

type FieldEditorProps = {
  field: PrepareField;
  /** How many radio buttons share this field's group, itself included. */
  groupSize: number;
  page: { widthPt: number; heightPt: number };
  disabled: boolean;
  onGeometry: (
    rect: Pick<PrepareField, "x" | "y" | "width" | "height">,
  ) => void;
  onAddRadioButton: () => void;
  onDelete: () => void;
  onSetLabel: (label: string | undefined) => void;
  onSetOptions: (options: string[]) => void;
  onSetRequired: (required: boolean) => void;
  onSignerChange: (signerId: string) => void;
  signers: readonly PrepareShellSigner[];
};

type SaveState = "error" | "saved" | "saving";
type PersistFieldsResult = {
  ok: boolean;
  redirectPath: string | null;
};
const fieldTools: readonly FieldTool[] = [
  {
    defaultHeight: 0.07,
    defaultWidth: 0.24,
    label: "Assinatura",
    minHeight: 0.0045,
    minWidth: 0.006,
    placeholderLabel: "Assinar",
    type: "signature",
  },
  {
    defaultHeight: 0.055,
    defaultWidth: 0.14,
    label: "Rubrica",
    minHeight: 0.0045,
    minWidth: 0.006,
    placeholderLabel: "Rubrica",
    type: "initials",
  },
  {
    defaultHeight: 0.045,
    defaultWidth: 0.12,
    label: "Data",
    minHeight: 0.0045,
    minWidth: 0.006,
    placeholderLabel: "Data",
    type: "date",
  },
  {
    defaultHeight: 0.045,
    defaultWidth: 0.2,
    label: "Nome",
    minHeight: 0.0045,
    minWidth: 0.006,
    placeholderLabel: "Nome",
    type: "name",
  },
  {
    defaultHeight: 0.055,
    defaultWidth: 0.18,
    label: "Texto",
    minHeight: 0.0045,
    minWidth: 0.006,
    placeholderLabel: "Texto",
    type: "text",
  },
  {
    defaultHeight: 0.023,
    defaultWidth: 0.03,
    label: "Caixa de seleção",
    minHeight: 0.0045,
    minWidth: 0.006,
    placeholderLabel: "Caixa de seleção",
    type: "checkbox",
  },
  {
    defaultHeight: 0.045,
    defaultWidth: 0.16,
    label: "Número",
    minHeight: 0.0045,
    minWidth: 0.006,
    placeholderLabel: "Número",
    type: "number",
  },
  {
    defaultHeight: 0.045,
    defaultWidth: 0.22,
    label: "Lista suspensa",
    minHeight: 0.0045,
    minWidth: 0.006,
    placeholderLabel: "Lista suspensa",
    type: "dropdown",
  },
  {
    defaultHeight: 0.023,
    defaultWidth: 0.03,
    label: "Botão de opção",
    minHeight: 0.0045,
    minWidth: 0.006,
    placeholderLabel: "Botão de opção",
    type: "radio",
  },
] as const;

// Fields the sender may leave optional. A signature, initials, the date and
// the name are always needed.
function canBeOptional(type: PrepareFieldType) {
  return (
    type === "text" ||
    type === "checkbox" ||
    type === "number" ||
    type === "dropdown" ||
    type === "radio"
  );
}

/** The fields that change together with this one: its radio group, or itself. */
function isSameChoice(field: PrepareField, other: PrepareField) {
  return (
    field.id === other.id ||
    (field.type === "radio" &&
      other.type === "radio" &&
      field.groupId !== undefined &&
      field.groupId === other.groupId)
  );
}

/** An id for a radio group, or for a button added to one. */
function newLocalId() {
  return typeof window !== "undefined" &&
    "crypto" in window &&
    typeof window.crypto.randomUUID === "function"
    ? window.crypto.randomUUID()
    : `local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

const autosaveDelayMs = 450;

function buildLiveSigners(
  signers: PrepareEnvelopeData["signers"],
): PrepareShellSigner[] {
  return (
    signers
      // Approvers approve or reject the document and have no fields.
      .filter((signer) => signer.role !== "approver")
      .sort((left, right) => left.order - right.order)
      .map((signer, index) => ({
        ...getSignerPalette(index),
        email: signer.email,
        id: signer.id,
        name: signer.name,
        order: signer.order,
      }))
  );
}

function buildLiveFields(
  fields: LiveFieldSource | PrepareEnvelopeData["fields"],
) {
  return fields.map((field, index) => ({
    groupId: field.groupId,
    height: field.height,
    id: field.id ?? `field-${index + 1}`,
    label: field.label,
    options: field.options ? [...field.options] : undefined,
    page: field.page,
    required: field.required,
    signerId: field.signerId,
    type: field.type,
    width: field.width,
    x: field.x,
    y: field.y,
  }));
}

function getFieldTool(type: PrepareFieldType) {
  return fieldTools.find((tool) => tool.type === type) ?? fieldTools[0];
}

function clearSelectedFieldFromViewportClick(
  event: ReactPointerEvent<HTMLElement>,
  armedTool: PrepareFieldType | null,
  setSelectedFieldId: Dispatch<SetStateAction<string | null>>,
) {
  if (armedTool) {
    return;
  }

  const target = event.target;

  if (
    target instanceof HTMLElement &&
    target.closest("[data-placed-field='true']")
  ) {
    return;
  }

  setSelectedFieldId(null);
}

export function PrepareLiveShell({
  envelopeId,
  initialState,
  record,
}: PrepareLiveShellProps) {
  if (initialState === "error" || !record) {
    return <PrepareLiveShellError envelopeId={envelopeId} />;
  }

  if (buildLiveSigners(record.signers).length === 0) {
    return <PrepareLiveShellNoSigners envelopeId={envelopeId} />;
  }

  return <PrepareLiveShellContent envelopeId={envelopeId} record={record} />;
}

// Every recipient is an approver, who has no fields: there is nobody to
// prepare the document for until a signer is added.
function PrepareLiveShellNoSigners({ envelopeId }: { envelopeId: string }) {
  return (
    <CanvasShell
      backHref={`/envelopes/${envelopeId}/signers`}
      backLabel="Voltar"
      nextDisabled
      nextLabel="Avançar →"
      stepLabel="Etapa 3 de 4"
      title='"Documento"'
    >
      <div className="flex min-h-[calc(100vh-73px)] items-center justify-center p-4 sm:p-6 lg:p-8">
        <section className="panel w-full max-w-[520px] p-8 text-center sm:p-10">
          <h1 className="text-2xl font-extrabold tracking-[-0.03em] text-(--fg)">
            Adicione um signatário primeiro
          </h1>
          <p className="mt-2 text-sm leading-6 text-(--secondary)">
            Este documento contém apenas aprovadores, que não precisam de
            campos.
          </p>
          <a
            className="mt-7 inline-block text-sm font-semibold text-(--accent)"
            href={`/envelopes/${envelopeId}/signers`}
          >
            Voltar aos destinatários
          </a>
        </section>
      </div>
    </CanvasShell>
  );
}

function PrepareLiveShellError({ envelopeId }: { envelopeId: string }) {
  return (
    <CanvasShell
      backHref={`/envelopes/${envelopeId}/signers`}
      backLabel="Voltar"
      nextDisabled
      nextLabel="Avançar →"
      stepLabel="Etapa 3 de 4"
      title='"Documento"'
    >
      <div className="flex min-h-[calc(100vh-73px)] items-center justify-center p-4 sm:p-6 lg:p-8">
        <section className="panel w-full max-w-[520px] p-8 text-center sm:p-10">
          <div className="mx-auto inline-flex size-14 items-center justify-center rounded-2xl bg-(--danger-soft) text-lg font-extrabold text-(--danger)">
            !
          </div>
          <h1 className="mt-5 text-2xl font-extrabold tracking-[-0.03em] text-(--fg)">
            Não foi possível carregar o documento
          </h1>
          <p className="mt-2 text-sm leading-6 text-(--secondary)">
            Algo deu errado. Tente novamente.
          </p>
          <Button
            className="mt-7"
            onClick={() => window.location.reload()}
            type="button"
          >
            Tentar novamente
          </Button>
        </section>
      </div>
    </CanvasShell>
  );
}

function PrepareLiveShellContent({
  envelopeId,
  record,
}: {
  envelopeId: string;
  record: PrepareEnvelopeData;
}) {
  const signers = buildLiveSigners(record.signers);
  const initialFields = buildLiveFields(record.fields);
  const [activePage, setActivePage] = useState(1);
  const [selectedSignerId, setSelectedSignerId] = useState(
    signers[0]?.id ?? "",
  );
  const [selectedFieldId, setSelectedFieldId] = useState<string | null>(null);
  const [armedTool, setArmedTool] = useState<PrepareFieldType | null>(null);
  const toolDragRef = useRef<{
    tool: PrepareFieldType;
    signerId: string;
    page: number;
  } | null>(null);
  const [draggedTool, setDraggedTool] = useState<PrepareFieldType | null>(null);
  const [history, setHistory] = useState(() =>
    startHistory<PrepareField[]>(initialFields),
  );
  const fields = history.present;
  const historyRef = useRef(history);
  const gestureStartRef = useRef<PrepareField[] | null>(null);
  const rawDragRef = useRef<{ id: string; x: number; y: number } | null>(null);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [layoutMessage, setLayoutMessage] = useState("");
  const [copyPage, setCopyPage] = useState("");
  const [snapGuides, setSnapGuides] = useState<
    Partial<Record<"x" | "y", number>>
  >({});
  const [layoutSelection, setLayoutSelection] = useState<{
    page: number;
    ids: string[];
  }>({ page: 1, ids: [] });
  const pendingSavesRef = useRef(0);
  const navigationRef = useRef(false);
  const discardRef = useRef(false);
  const conflictRef = useRef(false);
  const [hasConflict, setHasConflict] = useState(false);
  const hydrated = useHydrated();
  const [isMobileToolsOpen, setIsMobileToolsOpen] = useState(false);
  const openMobileToolsRef = useRef<HTMLButtonElement>(null);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isContinuing, setIsContinuing] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);
  const [isFieldInteracting, setIsFieldInteracting] = useState(false);
  const [isDocumentPanning, setIsDocumentPanning] = useState(false);
  const [zoomLevel, setZoomLevel] = useState(DEFAULT_DOCUMENT_ZOOM_LEVEL);
  const [preferredDocumentUrl, setPreferredDocumentUrl] = useState<
    string | null
  >(null);
  const autosaveTimeoutRef = useRef<number | null>(null);
  // The saves already asked for; the next one waits for them.
  const saveChainRef = useRef<Promise<void>>(Promise.resolve());
  const paperGridRef = useRef<HTMLDivElement | null>(null);
  const documentPanGestureRef = useRef<DocumentPanGesture | null>(null);
  const currentFieldsRef = useRef(fields);
  const lastSavedSignatureRef = useRef(serializeFieldRequest(initialFields));
  // The field list's revision this editor last saw. Each save sends it, so
  // the server refuses a save made against an older list instead of
  // letting it overwrite a newer one (a save still on its way from a page
  // the sender left, landing after one made when they came back).
  const fieldsRevisionRef = useRef(record.fieldsRevision);
  const fieldCounterRef = useRef(initialFields.length);
  const persistFieldsRef = useRef<
    (nextFields: readonly PrepareField[]) => Promise<PersistFieldsResult>
  >(async () => ({
    ok: false,
    redirectPath: null,
  }));

  const equalFields = (a: PrepareField[], b: PrepareField[]) =>
    serializeFieldRequest(a) === serializeFieldRequest(b);

  function publishHistory(next: typeof history) {
    historyRef.current = next;
    currentFieldsRef.current = next.present;
    setHistory(next);
  }

  const setFields: Dispatch<SetStateAction<PrepareField[]>> = (update) => {
    if (navigationRef.current || conflictRef.current) return;
    const current = historyRef.current;
    const next =
      typeof update === "function" ? update(current.present) : update;
    if (equalFields(current.present, next)) return;
    publishHistory(
      gestureStartRef.current
        ? { ...current, present: next }
        : editHistory(current, next, equalFields),
    );
  };

  function handleFieldInteraction(active: boolean) {
    rawDragRef.current = null;
    setSnapGuides({});
    if (active) {
      gestureStartRef.current = historyRef.current.present;
    } else {
      const start = gestureStartRef.current;
      gestureStartRef.current = null;
      if (start) {
        const current = historyRef.current;
        publishHistory(
          editHistory(
            { ...current, present: start },
            current.present,
            equalFields,
          ),
        );
      }
    }
    setIsFieldInteracting(active);
  }

  function travelHistory(direction: "undo" | "redo") {
    if (
      gestureStartRef.current ||
      navigationRef.current ||
      conflictRef.current ||
      isMobileToolsOpen
    )
      return;
    const current = historyRef.current;
    const next =
      direction === "undo" ? undoHistory(current) : redoHistory(current);
    if (next === current) return;
    publishHistory(next);
    setSelectedFieldId(null);
    setLayoutSelection({ page: activePage, ids: [] });
    setLayoutMessage("");
    setArmedTool(null);
  }

  const backHref = record.isTemplateDraft
    ? `/envelopes/${envelopeId}`
    : `/envelopes/${envelopeId}/signers`;

  const pageCount = record.pages.length;
  const pageFields = fields.filter((field) => field.page === activePage);
  const layoutIds =
    layoutSelection.page === activePage
      ? layoutSelection.ids.filter((id) =>
          pageFields.some((field) => field.id === id),
        )
      : [];
  const layoutDisabled =
    !hydrated || isFieldInteracting || isContinuing || isLeaving || hasConflict;

  function endToolDrag() {
    toolDragRef.current = null;
    setDraggedTool(null);
  }

  function startToolDrag(
    event: ReactDragEvent<HTMLButtonElement>,
    tool: PrepareFieldType,
  ) {
    if (layoutDisabled || !selectedSignerId) {
      event.preventDefault();
      return;
    }
    toolDragRef.current = {
      tool,
      signerId: selectedSignerId,
      page: activePage,
    };
    event.dataTransfer.effectAllowed = "copy";
    event.dataTransfer.setData("application/x-signudoc-field", tool);
    setArmedTool(null);
    setDraggedTool(tool);
  }

  function dropTool(event: ReactDragEvent<HTMLDivElement>) {
    event.preventDefault();
    const source = toolDragRef.current;
    endToolDrag();
    if (
      !source ||
      layoutDisabled ||
      source.page !== activePage ||
      event.dataTransfer.getData("application/x-signudoc-field") !==
        source.tool ||
      !signers.some((signer) => signer.id === source.signerId)
    )
      return;
    placeField(
      event.currentTarget.getBoundingClientRect(),
      event.clientX,
      event.clientY,
      activePage,
      source.tool,
      fieldCounterRef,
      source.signerId,
      setArmedTool,
      setFields,
      setSelectedFieldId,
    );
    setSelectedSignerId(source.signerId);
    setLayoutSelection({ page: activePage, ids: [] });
  }

  function toggleLayoutField(id: string) {
    if (layoutDisabled) return;
    setLayoutMessage("");
    setLayoutSelection({
      page: activePage,
      ids: layoutIds.includes(id)
        ? layoutIds.filter((value) => value !== id)
        : [...layoutIds, id],
    });
  }

  function applyLayout(action: LayoutAction) {
    if (layoutDisabled) return;
    const current = historyRef.current.present;
    const next = arrangeFields(current, layoutIds, activePage, action);
    if (equalFields(current, next)) {
      setLayoutMessage(
        action.startsWith("distribute")
          ? "Não há espaço suficiente ou os campos já estão distribuídos."
          : "Os campos já estão alinhados.",
      );
      return;
    }
    setFields(next);
    setLayoutMessage("Posição dos campos atualizada.");
  }

  function moveWithSnap(id: string, deltaX: number, deltaY: number) {
    if (!snapEnabled) {
      moveField(id, deltaX, deltaY, setFields);
      return;
    }
    const current = historyRef.current.present;
    const field = current.find((item) => item.id === id);
    if (!field) return;
    const viewport = paperGridRef.current
      ?.querySelector("[data-field-viewport]")
      ?.getBoundingClientRect();
    if (!viewport) {
      moveField(id, deltaX, deltaY, setFields);
      return;
    }
    const previous = rawDragRef.current?.id === id ? rawDragRef.current : field;
    const raw = {
      ...field,
      ...moveFieldRect({
        rect: { ...field, x: previous.x, y: previous.y },
        deltaX,
        deltaY,
      }),
    };
    rawDragRef.current = { id, x: raw.x, y: raw.y };
    const result = snapField(raw, field, current, viewport);
    setSnapGuides(result.guides);
    setFields((items) =>
      items.map((item) =>
        item.id === id ? { ...item, ...result.rect } : item,
      ),
    );
  }
  const activePageRecord =
    record.pages.find((page) => page.pageNumber === activePage) ??
    record.pages[0];
  const selectedField =
    fields.find(
      (field) => field.id === selectedFieldId && field.page === activePage,
    ) ?? null;
  const selectedSigner =
    signers.find((signer) => signer.id === selectedSignerId) ?? signers[0];
  const missingSignatureSigner = signers.find(
    (signer) =>
      !fields.some(
        (field) => field.signerId === signer.id && field.type === "signature",
      ),
  );
  // A dropdown without choices, or a radio button on its own, can be saved
  // in a draft but not sent.
  const choiceProblem = findChoiceFieldProblem(fields);
  const choiceProblemMessage = choiceProblem
    ? describeBrChoiceFieldProblem(
        choiceProblem,
        signers.find((signer) => signer.id === choiceProblem.signerId)?.name ??
          "um signatário",
      )
    : null;
  const canContinue = missingSignatureSigner == null && choiceProblem == null;
  const duplicateIds = layoutIds.length
    ? layoutIds
    : selectedField
      ? [selectedField.id]
      : [];
  function duplicateSelection() {
    if (layoutDisabled || !duplicateIds.length) return;
    const current = historyRef.current.present;
    const copies = duplicatePageFields(
      current,
      duplicateIds,
      activePage,
      activePageRecord,
      newLocalId,
    );
    if (!copies) {
      setLayoutMessage(
        "Selecione o grupo de opções inteiro nesta página e confira se há espaço para duplicar.",
      );
      return;
    }
    setFields([...current, ...copies]);
    setSelectedFieldId(copies.at(-1)!.id);
    setLayoutSelection({
      page: activePage,
      ids: copies.length > 1 ? copies.map((field) => field.id) : [],
    });
    setLayoutMessage(`${copies.length} campo(s) duplicado(s).`);
  }
  function copyToPage() {
    const target = Number(copyPage);
    if (
      layoutDisabled ||
      !record.pages.some((page) => page.pageNumber === target)
    )
      return;
    const current = historyRef.current.present;
    const copies = copySelectionToPage(
      current,
      duplicateIds,
      activePage,
      target,
      newLocalId,
    );
    if (!copies) {
      setLayoutMessage(
        "Selecione todos os campos do grupo de opções antes de copiar.",
      );
      return;
    }
    setFields([...current, ...copies]);
    setActivePage(target);
    setSelectedFieldId(copies.at(-1)!.id);
    setArmedTool(null);
    setLayoutSelection({
      page: target,
      ids: copies.length > 1 ? copies.map((field) => field.id) : [],
    });
    setCopyPage("");
    setLayoutMessage(
      `${copies.length} campo(s) copiado(s) para a página ${target}.`,
    );
  }
  function nudgeSelection(dx: number, dy: number, ids = duplicateIds) {
    if (layoutDisabled || !ids.length) return;
    const moved = movePageSelection(
      historyRef.current.present,
      ids,
      activePage,
      activePageRecord,
      dx,
      dy,
    );
    if (moved) setFields(moved);
  }
  const selectedGroupSize = selectedField
    ? fields.filter((field) => isSameChoice(selectedField, field)).length
    : 0;
  const fieldEditorActions = selectedField
    ? {
        onGeometry: (
          rect: Pick<PrepareField, "x" | "y" | "width" | "height">,
        ) => {
          if (!layoutDisabled) updateField(selectedField.id, rect, setFields);
        },
        onAddRadioButton: () =>
          addRadioButton(selectedField.id, setFields, setSelectedFieldId),
        onDelete: () =>
          deleteField(selectedField.id, setFields, setSelectedFieldId),
        onSetLabel: (label: string | undefined) =>
          updateField(selectedField.id, { label }, setFields),
        onSetOptions: (options: string[]) =>
          updateField(selectedField.id, { options }, setFields),
        onSetRequired: (required: boolean) =>
          setFieldRequired(selectedField.id, required, setFields),
        onSignerChange: (signerId: string) => {
          setSelectedSignerId(signerId);
          reassignField(selectedField.id, signerId, setFields);
        },
      }
    : null;

  useEffect(() => {
    let isActive = true;
    let localDocumentUrl: string | null = null;

    setPreferredDocumentUrl(null);

    async function resolvePreferredDocumentUrl() {
      try {
        const cachedPdfBlob = await getCachedDraftPdfBlob(envelopeId);

        if (!isActive) {
          return;
        }

        if (cachedPdfBlob) {
          localDocumentUrl = URL.createObjectURL(cachedPdfBlob);
          setPreferredDocumentUrl(localDocumentUrl);
          return;
        }
      } catch (error) {
        console.error("Failed to restore the cached draft PDF preview.", error);
      }

      if (isActive) {
        setPreferredDocumentUrl(record.pdfUrl);
      }
    }

    void resolvePreferredDocumentUrl();

    return () => {
      isActive = false;

      if (localDocumentUrl) {
        URL.revokeObjectURL(localDocumentUrl);
      }
    };
  }, [envelopeId, record.pdfUrl]);

  useEffect(() => {
    function onPageShow(event: PageTransitionEvent) {
      if (event.persisted) {
        discardRef.current = false;
        navigationRef.current = false;
        setIsContinuing(false);
        setIsLeaving(false);
      }
    }
    function warnUnsaved(event: BeforeUnloadEvent) {
      if (discardRef.current || navigationRef.current) return;
      if (
        pendingSavesRef.current > 0 ||
        serializeFieldRequest(currentFieldsRef.current) !==
          lastSavedSignatureRef.current
      ) {
        event.preventDefault();
        event.returnValue = "";
      }
    }
    window.addEventListener("beforeunload", warnUnsaved);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      window.removeEventListener("pageshow", onPageShow);
      window.removeEventListener("beforeunload", warnUnsaved);
    };
  }, []);

  useEffect(() => {
    // Leaving the page before the autosave ran would drop the last change.
    // Send it on the way out; keepalive lets the request finish after the
    // page has gone.
    function flushUnsavedFields() {
      if (autosaveTimeoutRef.current) {
        window.clearTimeout(autosaveTimeoutRef.current);
        autosaveTimeoutRef.current = null;
      }

      if (navigationRef.current || conflictRef.current) return;
      const unsaved = currentFieldsRef.current;

      if (
        pendingSavesRef.current === 0 &&
        serializeFieldRequest(unsaved) === lastSavedSignatureRef.current
      ) {
        return;
      }

      // After any save still on its way, so this one lands last, and in the
      // chain itself: a page the browser keeps and later shows again (Back
      // after leaving) picks up the revision this save made before it
      // saves again, instead of having its next save refused.
      saveChainRef.current = saveChainRef.current.then(async () => {
        if (conflictRef.current || navigationRef.current) return;
        const snapshot = currentFieldsRef.current;
        const signature = serializeFieldRequest(snapshot);
        if (signature === lastSavedSignatureRef.current) return;
        const revision = fieldsRevisionRef.current;
        try {
          const response = await fetch(`/api/envelopes/${envelopeId}/fields`, {
            body: JSON.stringify({
              ...buildFieldRequest(snapshot),
              expectedRevision: revision,
            }),
            headers: { "content-type": "application/json" },
            keepalive: true,
            method: "PUT",
          });

          const payload: unknown = await response.json().catch(() => null);
          if (!response.ok) {
            if (response.status === 409) {
              conflictRef.current = true;
              setHasConflict(true);
              setSaveError(builderSaveError(response.status, payload));
              setSaveState("error");
            }
            return;
          }
          const saved = readFieldSaveReceipt(
            payload,
            envelopeId,
            revision,
            snapshot,
          );
          if (!saved) return;
          fieldsRevisionRef.current = saved.fieldsRevision;
          lastSavedSignatureRef.current = serializeFieldRequest(saved.fields);

          // A page shown again from the browser's cache may have been
          // changed while this save was on its way, even back to the list
          // saved before it, which autosave would have skipped. Save what
          // is on screen so the server does not keep this older list.
          if (
            serializeFieldRequest(currentFieldsRef.current) !==
            lastSavedSignatureRef.current
          ) {
            void persistFieldsRef.current(currentFieldsRef.current);
          }
        } catch {
          // The page has gone, or the save did not arrive: nothing to do.
        }
      });
    }

    // A full page exit (closing the tab, reloading, typing an address)
    // never unmounts the editor, so it is caught here.
    window.addEventListener("pagehide", flushUnsavedFields);

    return () => {
      window.removeEventListener("pagehide", flushUnsavedFields);
      // A link inside the app (the header, say) unmounts it instead.
      flushUnsavedFields();
    };
  }, [envelopeId]);

  // Undo/redo buttons also expose native shortcuts, but never take over a
  // text input, modal, or other keyboard-driven control.
  useEffect(() => {
    function handleHistoryKey(event: KeyboardEvent) {
      if (
        !(event.ctrlKey || event.metaKey) ||
        event.altKey ||
        event.defaultPrevented ||
        event.isComposing ||
        isMobileToolsOpen ||
        isContinuing ||
        isLeaving ||
        isFieldInteracting
      )
        return;
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        target.closest(
          "input,textarea,select,[contenteditable=true],[role=dialog]",
        )
      )
        return;
      const key = event.key.toLowerCase();
      if (key !== "z" && key !== "y") return;
      event.preventDefault();
      travelHistory(key === "y" || event.shiftKey ? "redo" : "undo");
    }
    window.addEventListener("keydown", handleHistoryKey);
    return () => window.removeEventListener("keydown", handleHistoryKey);
  });

  useEffect(() => {
    if (!selectedFieldId) {
      return;
    }

    const fieldId = selectedFieldId;

    function handleDeleteFieldKeydown(event: KeyboardEvent) {
      if (navigationRef.current || conflictRef.current) return;
      if (
        !shouldDeleteSelectedFieldOnKeydown({
          activeElement: document.activeElement,
          altKey: event.altKey,
          ctrlKey: event.ctrlKey,
          defaultPrevented: event.defaultPrevented,
          isComposing: event.isComposing,
          isDialogOpen: isMobileToolsOpen,
          isFieldInteracting,
          key: event.key,
          metaKey: event.metaKey,
          target: event.target,
        })
      ) {
        return;
      }

      event.preventDefault();
      deleteField(fieldId, setFields, setSelectedFieldId);
    }

    window.addEventListener("keydown", handleDeleteFieldKeydown);

    return () => {
      window.removeEventListener("keydown", handleDeleteFieldKeydown);
    };
  }, [
    isFieldInteracting,
    isMobileToolsOpen,
    selectedFieldId,
    isContinuing,
    isLeaving,
  ]);

  useEffect(() => {
    if (zoomLevel > DEFAULT_DOCUMENT_ZOOM_LEVEL) {
      return;
    }

    setIsDocumentPanning(false);
    documentPanGestureRef.current = null;
  }, [zoomLevel]);

  // Each save replaces the whole list, so saves go one at a time, in the
  // order they were asked for. Otherwise an older autosave still on its
  // way could land after a newer save (Back, Next) and undo it.
  function persistFields(
    _nextFields: readonly PrepareField[],
  ): Promise<PersistFieldsResult> {
    pendingSavesRef.current += 1;
    // Read the latest visible snapshot only after previous writes settle.
    // An autosave queued before Undo must never restore that older snapshot.
    const run = saveChainRef.current
      .then(() => sendFields(currentFieldsRef.current))
      .finally(() => {
        pendingSavesRef.current -= 1;
      });

    saveChainRef.current = run.then(
      () => undefined,
      () => undefined,
    );

    return run;
  }

  async function sendFields(
    nextFields: readonly PrepareField[],
  ): Promise<PersistFieldsResult> {
    const requestedSignature = serializeFieldRequest(nextFields);
    if (conflictRef.current) return { ok: false, redirectPath: null };
    if (requestedSignature === lastSavedSignatureRef.current) {
      setSaveError(null);
      setSaveState("saved");
      return { ok: true, redirectPath: `/envelopes/${envelopeId}/review` };
    }
    const revision = fieldsRevisionRef.current;
    setSaveError(null);
    setSaveState("saving");

    let response: Response;
    try {
      response = await fetch(`/api/envelopes/${envelopeId}/fields`, {
        body: JSON.stringify({
          ...buildFieldRequest(nextFields),
          expectedRevision: revision,
        }),
        headers: {
          "content-type": "application/json",
        },
        method: "PUT",
      });
    } catch {
      setSaveError("Não foi possível salvar as alterações. Tente novamente.");
      setSaveState("error");
      return { ok: false, redirectPath: null };
    }
    const payload: unknown = await response.json().catch(() => null);
    const receipt = response.ok
      ? readFieldSaveReceipt(payload, envelopeId, revision, nextFields)
      : null;
    if (!receipt) {
      if (response.status === 409 || response.ok) {
        conflictRef.current = true;
        setHasConflict(true);
      }
      setSaveError(
        response.ok
          ? "O servidor respondeu, mas não confirmou os campos salvos. Recarregue antes de continuar."
          : builderSaveError(response.status, payload),
      );
      setSaveState("error");
      return { ok: false, redirectPath: null };
    }
    fieldsRevisionRef.current = receipt.fieldsRevision;
    const savedFields = buildLiveFields(receipt.fields);
    lastSavedSignatureRef.current = serializeFieldRequest(savedFields);
    if (
      serializeFieldRequest(currentFieldsRef.current) !== requestedSignature
    ) {
      // The server has saved an older edit. Keep the newest local version
      // and let the queued/debounced save persist it against the new revision.
      setSaveState("saving");
      if (!gestureStartRef.current && pendingSavesRef.current === 1) {
        void persistFieldsRef.current(currentFieldsRef.current);
      }
      return { ok: false, redirectPath: null };
    }

    // Canonical server responses are not user edits.
    publishHistory({ ...historyRef.current, present: savedFields });
    setSaveState("saved");

    return {
      ok: true,
      redirectPath: receipt.redirectPath,
    };
  }

  persistFieldsRef.current = persistFields;

  useEffect(() => {
    if (navigationRef.current || conflictRef.current) return;
    const nextSignature = serializeFieldRequest(fields);

    if (nextSignature === lastSavedSignatureRef.current) {
      if (pendingSavesRef.current === 0) {
        setSaveState("saved");
        setSaveError(null);
      }
      return;
    }

    if (isFieldInteracting) {
      return;
    }

    if (autosaveTimeoutRef.current) {
      window.clearTimeout(autosaveTimeoutRef.current);
    }

    autosaveTimeoutRef.current = window.setTimeout(() => {
      void persistFieldsRef.current(currentFieldsRef.current);
      autosaveTimeoutRef.current = null;
    }, autosaveDelayMs);

    setSaveState("saving");

    return () => {
      if (autosaveTimeoutRef.current) {
        window.clearTimeout(autosaveTimeoutRef.current);
        autosaveTimeoutRef.current = null;
      }
    };
  }, [fields, isFieldInteracting]);

  async function handleContinue() {
    if (
      !hydrated ||
      !canContinue ||
      navigationRef.current ||
      conflictRef.current ||
      isFieldInteracting
    ) {
      return;
    }

    navigationRef.current = true;
    setIsContinuing(true);
    let navigating = false;

    try {
      if (autosaveTimeoutRef.current) {
        window.clearTimeout(autosaveTimeoutRef.current);
        autosaveTimeoutRef.current = null;
      }
      const currentSignature = serializeFieldRequest(currentFieldsRef.current);
      let redirectPath = `/envelopes/${envelopeId}/review`;

      if (
        pendingSavesRef.current > 0 ||
        currentSignature !== lastSavedSignatureRef.current
      ) {
        const saveResult = await persistFields(currentFieldsRef.current);

        if (!saveResult.ok) {
          return;
        }

        redirectPath = saveResult.redirectPath ?? redirectPath;
      }

      if (
        serializeFieldRequest(currentFieldsRef.current) ===
        lastSavedSignatureRef.current
      ) {
        window.location.assign(redirectPath);
        navigating = true;
      } else {
        setSaveError("Há alterações não salvas. Tente novamente.");
        setSaveState("error");
      }
    } finally {
      if (!navigating) {
        navigationRef.current = false;
        setIsContinuing(false);
      }
    }
  }

  // Back saves a change the autosave has not sent yet, then goes. If the
  // save fails, the sender stays here with the error, so nothing they can
  // see on the page is lost.
  async function handleBack(event: MouseEvent<HTMLAnchorElement>) {
    // A click that opens Back in a new tab or window leaves this page open,
    // and its autosave still runs, so the browser handles it as usual.
    if (
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }

    if (navigationRef.current) {
      event.preventDefault();
      return;
    }
    if (
      pendingSavesRef.current === 0 &&
      serializeFieldRequest(currentFieldsRef.current) ===
        lastSavedSignatureRef.current
    ) {
      return;
    }

    event.preventDefault();

    if (navigationRef.current || conflictRef.current || isFieldInteracting) {
      return;
    }

    navigationRef.current = true;
    setIsLeaving(true);
    let navigating = false;

    if (autosaveTimeoutRef.current) {
      window.clearTimeout(autosaveTimeoutRef.current);
      autosaveTimeoutRef.current = null;
    }

    try {
      const saveResult = await persistFields(currentFieldsRef.current);

      if (
        saveResult.ok &&
        serializeFieldRequest(currentFieldsRef.current) ===
          lastSavedSignatureRef.current
      ) {
        window.location.assign(backHref);
        navigating = true;
      }
    } catch {
      setSaveError("Não foi possível salvar as alterações. Tente novamente.");
      setSaveState("error");
    } finally {
      if (!navigating) {
        navigationRef.current = false;
        setIsLeaving(false);
      }
    }
  }

  function beginDocumentPan(event: ReactPointerEvent<HTMLDivElement>) {
    documentPanGestureRef.current = beginDocumentPanGesture({
      canStart: !armedTool,
      event,
      scrollContainer: paperGridRef.current,
      shouldIgnoreTarget: (target) =>
        Boolean(target.closest("[data-placed-field='true']")),
      zoomLevel,
    });
  }

  function handleDocumentPanMove(event: ReactPointerEvent<HTMLDivElement>) {
    moveDocumentPanGesture({
      event,
      gesture: documentPanGestureRef.current,
      onPanStart: () => setIsDocumentPanning(true),
      scrollContainer: paperGridRef.current,
    });
  }

  function endDocumentPan(event: ReactPointerEvent<HTMLDivElement>) {
    if (
      endDocumentPanGesture({
        event,
        gesture: documentPanGestureRef.current,
        onPanEnd: () => setIsDocumentPanning(false),
        scrollContainer: paperGridRef.current,
      })
    ) {
      documentPanGestureRef.current = null;
    }
  }

  return (
    <CanvasShell
      backHref={backHref}
      backLabel="Voltar"
      nextDisabled={
        !hydrated ||
        !canContinue ||
        isLeaving ||
        isFieldInteracting ||
        hasConflict
      }
      nextLabel={record.isTemplateDraft ? "Revisar modelo →" : "Avançar →"}
      nextLoading={isContinuing}
      onBack={(event) => void handleBack(event)}
      onNext={handleContinue}
      stepLabel="Etapa 3 de 4"
      title={`"${record.title}"`}
    >
      <div className="grid min-h-[calc(100vh-73px)] lg:grid-cols-[272px_minmax(0,1fr)_304px]">
        <aside className="hidden lg:block">
          <div className="sticky top-[4.5rem] flex max-h-[calc(100vh-4.5rem)] flex-col gap-4 overflow-y-auto py-5 pl-5">
            <section className="panel space-y-3 rounded-[1.25rem] p-4">
              <div className="flex items-center justify-between px-1">
                <p className="section-eyebrow">Signatários</p>
                <span className="text-xs font-medium text-(--tertiary)">
                  {fields.length === 1
                    ? "1 campo inserido"
                    : `${String(fields.length)} campos inseridos`}
                </span>
              </div>
              <div className="space-y-2">
                {signers.map((signer) => {
                  const signerFields = fields.filter(
                    (field) => field.signerId === signer.id,
                  );

                  return (
                    <SignerCard
                      fieldCount={signerFields.length}
                      hasSignatureField={signerFields.some(
                        (field) => field.type === "signature",
                      )}
                      isActive={selectedSignerId === signer.id}
                      key={signer.id}
                      onSelect={() => setSelectedSignerId(signer.id)}
                      signer={signer}
                    />
                  );
                })}
              </div>
            </section>
          </div>
        </aside>

        <section className="flex min-w-0 flex-col gap-4 p-4 sm:p-5">
          <div className="panel sticky top-[4.5rem] z-20 rounded-[1.25rem] px-4 py-3">
            <div className="flex flex-col gap-3 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:items-center">
              <div className="flex justify-center lg:justify-start">
                <DocumentZoomControls
                  onDecrease={() =>
                    setZoomLevel((currentZoom) =>
                      clampDocumentZoomLevel(currentZoom - DOCUMENT_ZOOM_STEP),
                    )
                  }
                  onIncrease={() =>
                    setZoomLevel((currentZoom) =>
                      clampDocumentZoomLevel(currentZoom + DOCUMENT_ZOOM_STEP),
                    )
                  }
                  onReset={() => setZoomLevel(DEFAULT_DOCUMENT_ZOOM_LEVEL)}
                  zoomLevel={zoomLevel}
                />
              </div>

              <div className="flex items-center justify-center gap-3">
                <button
                  aria-label="Página anterior"
                  className="btn-quiet size-10 px-0"
                  disabled={
                    activePage === 1 ||
                    isFieldInteracting ||
                    isContinuing ||
                    isLeaving
                  }
                  onClick={() =>
                    changePage(
                      activePage - 1,
                      pageCount,
                      setActivePage,
                      setSelectedFieldId,
                      setArmedTool,
                    )
                  }
                  type="button"
                >
                  <ChevronLeftIcon className="size-4" />
                </button>
                <div className="min-w-[7.5rem] text-center">
                  <p className="sr-only">Página do documento</p>
                  <p className="text-sm font-bold text-(--fg)">
                    {`Página ${activePage} de ${pageCount}`}
                  </p>
                </div>
                <button
                  aria-label="Próxima página"
                  className="btn-quiet size-10 px-0"
                  disabled={
                    activePage === pageCount ||
                    isFieldInteracting ||
                    isContinuing ||
                    isLeaving
                  }
                  onClick={() =>
                    changePage(
                      activePage + 1,
                      pageCount,
                      setActivePage,
                      setSelectedFieldId,
                      setArmedTool,
                    )
                  }
                  type="button"
                >
                  <ChevronRightIcon className="size-4" />
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2 lg:justify-end">
                <Button
                  aria-label="Desfazer"
                  title="Desfazer"
                  type="button"
                  variant="outline"
                  size="icon"
                  disabled={
                    !history.past.length ||
                    isFieldInteracting ||
                    isContinuing ||
                    isLeaving
                  }
                  onClick={() => travelHistory("undo")}
                >
                  <Undo2 aria-hidden="true" />
                </Button>
                <Button
                  aria-label="Refazer"
                  title="Refazer"
                  type="button"
                  variant="outline"
                  size="icon"
                  disabled={
                    !history.future.length ||
                    isFieldInteracting ||
                    isContinuing ||
                    isLeaving
                  }
                  onClick={() => travelHistory("redo")}
                >
                  <Redo2 aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={
                    !hydrated ||
                    isContinuing ||
                    isLeaving ||
                    isFieldInteracting ||
                    hasConflict ||
                    saveState === "saving" ||
                    saveState === "saved"
                  }
                  onClick={() => void persistFields(currentFieldsRef.current)}
                >
                  Salvar campos
                </Button>
                <SaveStatusIndicator
                  onRetrySave={() => {
                    if (conflictRef.current) {
                      if (
                        window.confirm(
                          "Recarregar os campos salvos? As alterações locais não salvas serão descartadas.",
                        )
                      ) {
                        discardRef.current = true;
                        window.location.reload();
                      }
                    } else if (!navigationRef.current)
                      void persistFields(currentFieldsRef.current);
                  }}
                  hasConflict={hasConflict}
                  saveError={saveError}
                  saveState={saveState}
                />
              </div>
            </div>
            <div
              className="mt-3 hidden flex-wrap items-center justify-center gap-1 border-t border-(--border) pt-2 lg:flex"
              role="group"
              aria-label="Ferramentas de campos"
            >
              {fieldTools.map((tool) => {
                const Icon = fieldToolIcons[tool.type];
                return (
                  <Button
                    key={tool.type}
                    type="button"
                    variant={armedTool === tool.type ? "default" : "ghost"}
                    size="icon"
                    aria-label={tool.label}
                    aria-pressed={armedTool === tool.type}
                    title={tool.label}
                    disabled={layoutDisabled}
                    draggable={!layoutDisabled}
                    onDragStart={(event) => startToolDrag(event, tool.type)}
                    onDragEnd={endToolDrag}
                    onClick={() => {
                      setLayoutSelection({ page: activePage, ids: [] });
                      handleToolSelect(
                        tool.type,
                        setArmedTool,
                        setSelectedFieldId,
                        setIsMobileToolsOpen,
                      );
                    }}
                  >
                    <Icon aria-hidden="true" />
                  </Button>
                );
              })}
              <span className="basis-full text-center text-xs text-(--secondary)">
                Clique ou arraste um campo para o PDF.
              </span>
            </div>
            {duplicateIds.length ? (
              <div
                role="group"
                aria-label="Ações dos campos"
                className="mt-3 flex flex-wrap items-center gap-2 border-t border-(--border) pt-3"
              >
                <span className="mr-auto text-xs font-semibold text-(--secondary)">
                  {duplicateIds.length} campo(s) selecionado(s)
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={layoutDisabled}
                  onClick={duplicateSelection}
                >
                  <Copy aria-hidden="true" /> Duplicar
                </Button>
                {pageCount > 1 ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="text-xs font-medium">
                      Copiar para página
                      <select
                        className="field-input ml-2"
                        value={copyPage}
                        disabled={layoutDisabled}
                        onChange={(event) => setCopyPage(event.target.value)}
                      >
                        <option value="">Selecionar</option>
                        {record.pages
                          .filter((page) => page.pageNumber !== activePage)
                          .map((page) => (
                            <option
                              key={page.pageNumber}
                              value={page.pageNumber}
                            >
                              {page.pageNumber}
                            </option>
                          ))}
                      </select>
                    </label>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={
                        layoutDisabled ||
                        !copyPage ||
                        Number(copyPage) === activePage
                      }
                      onClick={copyToPage}
                    >
                      Copiar campos
                    </Button>
                  </div>
                ) : null}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Desmarcar campos"
                  disabled={layoutDisabled}
                  onClick={() => {
                    setSelectedFieldId(null);
                    setLayoutSelection({ page: activePage, ids: [] });
                    setLayoutMessage("");
                  }}
                >
                  <X aria-hidden="true" />
                </Button>
              </div>
            ) : null}
            {layoutMessage ? (
              <p role="status" className="mt-2 text-xs text-(--secondary)">
                {layoutMessage}
              </p>
            ) : null}
          </div>

          <div className="panel rounded-[1.25rem] p-4 lg:hidden">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <label className="grid flex-1 gap-1.5">
                <span className="text-[0.8125rem] font-semibold text-(--secondary)">
                  Signatário selecionado
                </span>
                <select
                  aria-label="Signatário selecionado"
                  className="field-input"
                  onChange={(event) => setSelectedSignerId(event.target.value)}
                  value={selectedSignerId}
                >
                  {signers.map((signer) => (
                    <option key={signer.id} value={signer.id}>
                      {signer.name}
                    </option>
                  ))}
                </select>
              </label>
              <Button
                className="min-h-12"
                onClick={() => setIsMobileToolsOpen(true)}
                ref={openMobileToolsRef}
                type="button"
                variant="secondary"
              >
                Abrir ferramentas de campos
              </Button>
            </div>
          </div>

          <details className="panel rounded-[1.25rem] p-3">
            <summary className="cursor-pointer px-2 py-2 text-sm font-semibold text-(--fg)">
              Alinhamento e distribuição
            </summary>
            <div className="space-y-3 px-2 pb-2 pt-3">
              <label className="flex min-h-11 items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={snapEnabled}
                  disabled={layoutDisabled}
                  onChange={(event) => setSnapEnabled(event.target.checked)}
                />
                Ajustar automaticamente ao arrastar
              </label>
              <p className="text-xs text-(--secondary)">
                Selecione campos desta página. O alinhamento mantém o tamanho; a
                distribuição exige espaço entre três ou mais campos.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  type="button"
                  disabled={layoutDisabled || !pageFields.length}
                  onClick={() =>
                    setLayoutSelection({
                      page: activePage,
                      ids: pageFields.map((field) => field.id),
                    })
                  }
                >
                  Selecionar todos
                </Button>
                <Button
                  variant="ghost"
                  type="button"
                  disabled={layoutDisabled || !layoutIds.length}
                  onClick={() =>
                    setLayoutSelection({ page: activePage, ids: [] })
                  }
                >
                  Limpar seleção
                </Button>
              </div>
              <div className="max-h-40 overflow-y-auto">
                {pageFields.map((field, index) => (
                  <label
                    className="flex min-h-11 items-center gap-2 border-b border-(--border) text-sm"
                    key={field.id}
                  >
                    <input
                      type="checkbox"
                      checked={layoutIds.includes(field.id)}
                      disabled={layoutDisabled}
                      onChange={() => toggleLayoutField(field.id)}
                    />
                    <span>
                      {index + 1}. {getFieldTool(field.type).label} ·{" "}
                      {
                        signers.find((signer) => signer.id === field.signerId)
                          ?.name
                      }
                    </span>
                  </label>
                ))}
              </div>
              <div
                role="group"
                aria-label="Mover campos selecionados"
                className="flex flex-wrap items-center gap-2"
              >
                <span className="text-xs text-(--secondary)">Mover 1 pt:</span>
                {(
                  [
                    ["←", "Mover à esquerda", -1, 0],
                    ["→", "Mover à direita", 1, 0],
                    ["↑", "Mover acima", 0, -1],
                    ["↓", "Mover abaixo", 0, 1],
                  ] as const
                ).map(([symbol, label, dx, dy]) => (
                  <Button
                    key={label}
                    type="button"
                    size="sm"
                    variant="outline"
                    aria-label={label}
                    disabled={layoutDisabled || !duplicateIds.length}
                    onClick={() => nudgeSelection(dx, dy)}
                  >
                    {symbol}
                  </Button>
                ))}
              </div>
              <div
                role="group"
                aria-label="Posicionar campos selecionados"
                className="flex flex-wrap gap-2"
              >
                {(
                  [
                    ["left", "Esquerda"],
                    ["center", "Centro horizontal"],
                    ["right", "Direita"],
                    ["top", "Topo"],
                    ["middle", "Centro vertical"],
                    ["bottom", "Base"],
                    ["distribute-x", "Distribuir horizontalmente"],
                    ["distribute-y", "Distribuir verticalmente"],
                  ] as const
                ).map(([action, label]) => (
                  <Button
                    key={action}
                    type="button"
                    variant="outline"
                    disabled={
                      layoutDisabled ||
                      layoutIds.length <
                        (action.startsWith("distribute") ? 3 : 2)
                    }
                    onClick={() => applyLayout(action)}
                  >
                    {label}
                  </Button>
                ))}
              </div>
            </div>
          </details>

          {/* Not a status region: the page has one, for "Saved". */}
          {choiceProblemMessage ? (
            <p aria-live="polite" className="notice notice-warning">
              {choiceProblemMessage}
            </p>
          ) : null}

          <div
            className={`grid min-w-0 gap-3 ${pageCount > 1 ? "xl:grid-cols-[104px_minmax(0,1fr)]" : ""}`}
          >
            {pageCount > 1 ? (
              <PdfPageNavigator
                activePage={activePage}
                disabled={isFieldInteracting || isContinuing || isLeaving}
                documentUrl={preferredDocumentUrl}
                fields={fields}
                onSelect={(page) =>
                  changePage(
                    page,
                    pageCount,
                    setActivePage,
                    setSelectedFieldId,
                    setArmedTool,
                  )
                }
                pages={record.pages}
              />
            ) : null}
            <div className="panel min-w-0 overflow-hidden rounded-[1.25rem]">
              <div
                className={`relative overflow-auto p-3 sm:p-6 ${
                  zoomLevel > DEFAULT_DOCUMENT_ZOOM_LEVEL && !armedTool
                    ? isDocumentPanning
                      ? "cursor-grabbing"
                      : "cursor-grab"
                    : ""
                }`}
                data-paper-grid
                onPointerCancel={endDocumentPan}
                onPointerDown={beginDocumentPan}
                onPointerMove={handleDocumentPanMove}
                onPointerUp={endDocumentPan}
                ref={paperGridRef}
              >
                <div
                  className={`mx-auto ${zoomLevel > DEFAULT_DOCUMENT_ZOOM_LEVEL ? "w-full" : "flex justify-center"}`}
                >
                  <div
                    className="relative overflow-hidden rounded-md bg-white shadow-[0_1px_2px_rgba(28,29,43,0.08),0_12px_32px_rgba(28,29,43,0.12)]"
                    style={{
                      width: `${zoomLevel * 100}%`,
                    }}
                  >
                    <div
                      className={`relative overflow-hidden ${draggedTool ? "ring-2 ring-inset ring-(--accent)" : ""}`}
                      data-field-viewport
                      onDragOver={(event) => {
                        event.preventDefault();
                        event.dataTransfer.dropEffect =
                          toolDragRef.current && !layoutDisabled
                            ? "copy"
                            : "none";
                      }}
                      onDrop={dropTool}
                      onPointerDown={(event) =>
                        clearSelectedFieldFromViewportClick(
                          event,
                          armedTool,
                          setSelectedFieldId,
                        )
                      }
                      style={{
                        aspectRatio: `${activePageRecord.widthPt} / ${activePageRecord.heightPt}`,
                      }}
                    >
                      <PdfPageCanvas
                        documentUrl={preferredDocumentUrl}
                        pageNumber={activePage}
                      />

                      {armedTool ? (
                        <button
                          aria-label={`Inserir ${getFieldTool(armedTool).label} na página ${activePage}`}
                          className="absolute inset-0 z-10 cursor-copy bg-transparent"
                          onClick={(event) =>
                            !layoutDisabled &&
                            placeField(
                              event.currentTarget.getBoundingClientRect(),
                              event.detail === 0 ? undefined : event.clientX,
                              event.detail === 0 ? undefined : event.clientY,
                              activePage,
                              armedTool,
                              fieldCounterRef,
                              selectedSignerId,
                              setArmedTool,
                              setFields,
                              setSelectedFieldId,
                            )
                          }
                          disabled={layoutDisabled}
                          type="button"
                        >
                          <span className="sr-only">
                            Inserir {getFieldTool(armedTool).label} no documento
                            PDF
                          </span>
                        </button>
                      ) : null}

                      {fields.length === 0 ? (
                        <div className="absolute inset-0 z-1 flex items-center justify-center px-6">
                          <div className="max-w-[300px] rounded-[1.25rem] border-2 border-dashed border-(--border-strong) bg-white/92 px-6 py-7 text-center">
                            <p className="text-lg font-extrabold tracking-[-0.02em] text-(--fg)">
                              Nenhum campo inserido ainda
                            </p>
                            <p className="mt-2 text-sm leading-6 text-(--secondary)">
                              Escolha um campo e clique na página para inseri-lo
                              para o signatário selecionado.
                            </p>
                          </div>
                        </div>
                      ) : null}

                      {pageFields.map((field) => {
                        const signer =
                          signers.find(
                            (entry) => entry.id === field.signerId,
                          ) ?? signers[0];

                        return (
                          <InteractivePlacedField
                            coordinateScale={1}
                            field={field}
                            isSelected={selectedField?.id === field.id}
                            key={field.id}
                            label={
                              field.type === "radio" && field.label
                                ? `Botão de opção: ${field.label}`
                                : getFieldTool(field.type).placeholderLabel
                            }
                            onInteractionChange={handleFieldInteraction}
                            onMove={(deltaX, deltaY) =>
                              moveWithSnap(field.id, deltaX, deltaY)
                            }
                            onNudge={(x, y) =>
                              nudgeSelection(
                                x,
                                y,
                                layoutIds.includes(field.id)
                                  ? layoutIds
                                  : [field.id],
                              )
                            }
                            disabled={
                              !hydrated ||
                              isContinuing ||
                              isLeaving ||
                              hasConflict
                            }
                            layoutSelected={layoutIds.includes(field.id)}
                            onResize={(corner, deltaX, deltaY) =>
                              resizeField(
                                field.id,
                                corner,
                                deltaX,
                                deltaY,
                                setFields,
                              )
                            }
                            onSelect={() => {
                              setArmedTool(null);
                              setSelectedSignerId(field.signerId);
                              setSelectedFieldId(field.id);
                            }}
                            signer={signer}
                          />
                        );
                      })}

                      {snapGuides.x !== undefined ? (
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-y-0 z-12 w-px bg-(--accent)"
                          style={{ left: `${snapGuides.x * 100}%` }}
                        />
                      ) : null}
                      {snapGuides.y !== undefined ? (
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-0 z-12 h-px bg-(--accent)"
                          style={{ top: `${snapGuides.y * 100}%` }}
                        />
                      ) : null}

                      {draggedTool ? (
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 z-11 rounded-md border-2 border-dashed border-(--accent)"
                        />
                      ) : null}
                      {armedTool ? (
                        <div className="pointer-events-none absolute inset-x-4 bottom-4 z-11 rounded-2xl bg-white/95 px-4 py-3 shadow-(--shadow-lift) ring-1 ring-[rgb(var(--accent-rgb)/0.18)] sm:inset-x-6 sm:bottom-6">
                          <p className="text-[0.8125rem] font-bold text-(--accent-ink)">
                            Pronto para inserir
                          </p>
                          <p className="mt-1 text-sm text-(--secondary)">
                            Clique na página para inserir{" "}
                            <span className="font-semibold text-(--fg)">
                              {getFieldTool(armedTool).label}
                            </span>{" "}
                            para{" "}
                            <span className="font-semibold text-(--fg)">
                              {selectedSigner.name}
                            </span>
                            .
                          </p>
                        </div>
                      ) : null}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {selectedField && fieldEditorActions ? (
            <div className="panel rounded-[1.25rem] p-4 lg:hidden">
              <FieldEditor
                {...fieldEditorActions}
                field={selectedField}
                groupSize={selectedGroupSize}
                page={activePageRecord}
                disabled={layoutDisabled}
                key={selectedField.id}
                signers={signers}
              />
            </div>
          ) : null}

          <div className="grid gap-4 lg:hidden">
            <SelectedSignerPanel
              armedTool={armedTool}
              selectedSigner={selectedSigner}
            />
          </div>
        </section>

        <aside className="hidden lg:block">
          <div className="sticky top-[4.5rem] flex max-h-[calc(100vh-4.5rem)] flex-col gap-4 overflow-y-auto py-5 pr-5">
            <section className="panel space-y-3 rounded-[1.25rem] p-4">
              <p className="section-eyebrow px-1">Inspetor</p>
              <div>
                {selectedField && fieldEditorActions ? (
                  <FieldEditor
                    {...fieldEditorActions}
                    field={selectedField}
                    groupSize={selectedGroupSize}
                    page={activePageRecord}
                    disabled={layoutDisabled}
                    key={selectedField.id}
                    signers={signers}
                  />
                ) : (
                  <EmptyFieldInspector
                    armedTool={armedTool}
                    selectedSigner={selectedSigner}
                  />
                )}
              </div>
            </section>

            <SelectedSignerPanel
              armedTool={armedTool}
              selectedSigner={selectedSigner}
            />
          </div>
        </aside>
      </div>

      {isMobileToolsOpen ? (
        <MobileFieldToolsSheet
          armedTool={armedTool}
          onClose={() => setIsMobileToolsOpen(false)}
          onSelectTool={(tool) => {
            if (layoutDisabled) return;
            setLayoutSelection({ page: activePage, ids: [] });
            handleToolSelect(
              tool,
              setArmedTool,
              setSelectedFieldId,
              setIsMobileToolsOpen,
            );
          }}
          returnFocusRef={openMobileToolsRef}
        />
      ) : null}
    </CanvasShell>
  );
}

const fieldToolIcons: Record<PrepareFieldType, LucideIcon> = {
  checkbox: SquareCheckIcon,
  date: CalendarIcon,
  dropdown: SquareChevronDownIcon,
  initials: CaseSensitiveIcon,
  name: UserRoundIcon,
  number: HashIcon,
  radio: CircleDotIcon,
  signature: SignatureIcon,
  text: TypeIcon,
};

type MobileFieldToolsSheetProps = {
  armedTool: PrepareFieldType | null;
  onClose: () => void;
  onSelectTool: (tool: PrepareFieldType) => void;
  returnFocusRef: RefObject<HTMLButtonElement | null>;
};

/**
 * The phone-sized list of field tools, shown over the editor. It is a modal
 * dialog: focus moves into it when it opens, stays inside it while it is
 * open, and goes back to "Abrir ferramentas de campos" when it closes. Escape closes it
 * like Done does, leaving the chosen tool as it was. It is never taller than
 * the screen: Done stays at the top and the tools scroll beneath it.
 */
function MobileFieldToolsSheet({
  armedTool,
  onClose,
  onSelectTool,
  returnFocusRef,
}: MobileFieldToolsSheetProps) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const doneRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const returnFocusTo = returnFocusRef.current;

    doneRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }

      if (event.key !== "Tab" || !sheetRef.current) {
        return;
      }

      const focusable = Array.from(
        sheetRef.current.querySelectorAll<HTMLElement>(
          "button:not([disabled])",
        ),
      );
      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (!first || !last) {
        return;
      }

      const active = document.activeElement;
      const isInside = sheetRef.current.contains(active);

      if (event.shiftKey && (active === first || !isInside)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !isInside)) {
        event.preventDefault();
        first.focus();
      }
    }

    // The sheet is hidden (lg:hidden) on the desktop layout but would stay
    // mounted, its listener still catching Tab and Escape. So it closes when
    // the window grows to that layout.
    const desktopLayout = window.matchMedia("(min-width: 64rem)");

    function handleLayoutChange(event: MediaQueryListEvent) {
      if (event.matches) {
        onCloseRef.current();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    desktopLayout.addEventListener("change", handleLayoutChange);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      desktopLayout.removeEventListener("change", handleLayoutChange);
      returnFocusTo?.focus();
    };
  }, [returnFocusRef]);

  return (
    <div className="fixed inset-0 z-40 lg:hidden">
      <button
        aria-label="Fechar ferramentas de campos"
        className="absolute inset-0 bg-[rgba(28,29,43,0.32)]"
        onClick={onClose}
        tabIndex={-1}
        type="button"
      />
      <div
        aria-label="Ferramentas de campos"
        aria-modal="true"
        className="absolute inset-x-0 bottom-0 flex max-h-[calc(100dvh-1rem)] flex-col rounded-t-[1.75rem] bg-white pt-5 shadow-[0_-24px_60px_rgba(28,29,43,0.18)]"
        ref={sheetRef}
        role="dialog"
      >
        <div className="shrink-0 px-4 pb-4">
          <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-(--surface-strong)" />
          <div className="flex items-center justify-between">
            <p className="section-eyebrow">Campos</p>
            <button
              className="min-h-11 px-2 text-sm font-bold text-(--accent-ink)"
              onClick={onClose}
              ref={doneRef}
              type="button"
            >
              Concluir
            </button>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <div className="grid gap-2 sm:grid-cols-2">
            {fieldTools.map((tool) => (
              <FieldToolButton
                isActive={armedTool === tool.type}
                key={`mobile-${tool.type}`}
                onSelect={() => onSelectTool(tool.type)}
                tool={tool}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function FieldToolButton({ isActive, onSelect, tool }: FieldToolButtonProps) {
  const Icon = fieldToolIcons[tool.type];

  return (
    <button
      aria-label={tool.label}
      aria-pressed={isActive}
      className={`flex min-h-12 items-center gap-3 rounded-[0.875rem] px-2.5 text-left text-sm font-bold transition ${
        isActive
          ? "bg-(--accent) text-white shadow-(--shadow-sm)"
          : "bg-(--surface) text-(--fg) hover:bg-(--accent-softer) hover:text-(--accent-ink)"
      }`}
      onClick={onSelect}
      type="button"
    >
      <span
        aria-hidden="true"
        className={`inline-flex size-8 shrink-0 items-center justify-center rounded-[0.625rem] ${
          isActive ? "bg-white/20 text-white" : "bg-white text-(--accent)"
        }`}
      >
        <Icon className="size-4" strokeWidth={2.2} />
      </span>
      <span className="flex-1">{tool.label}</span>
      <span
        className={`pr-1.5 text-xs font-semibold ${
          isActive ? "text-white/85" : "text-(--tertiary)"
        }`}
      >
        {isActive ? "Inserindo" : "Inserir"}
      </span>
    </button>
  );
}

function SignerCard({
  fieldCount,
  hasSignatureField,
  isActive,
  onSelect,
  signer,
}: SignerCardProps) {
  return (
    <button
      aria-pressed={isActive}
      className={`w-full rounded-[0.875rem] px-3 py-3 text-left transition ${
        isActive
          ? "bg-(--accent-softer) ring-2 ring-(--accent)"
          : "bg-(--surface) hover:bg-(--accent-softer)"
      }`}
      onClick={onSelect}
      type="button"
    >
      <div className="flex items-start gap-3">
        <span
          className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-full text-[0.8125rem] font-bold"
          style={{
            backgroundColor: signer.tint,
            color: signer.color,
          }}
        >
          {getInitials(signer.name, { max: 4 })}
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-(--fg)">
            {signer.name}
          </p>
          <p className="mt-0.5 text-xs text-(--secondary)">
            {fieldCount}{" "}
            {fieldCount === 1 ? "campo inserido" : "campos inseridos"}
          </p>
          <p
            className={`mt-1.5 text-xs font-bold ${
              hasSignatureField ? "text-(--success)" : "text-(--danger)"
            }`}
          >
            {hasSignatureField ? "Assinatura pronta" : "Assinatura necessária"}
          </p>
        </div>
      </div>
    </button>
  );
}

function EmptyFieldInspector({
  armedTool,
  selectedSigner,
}: {
  armedTool: PrepareFieldType | null;
  selectedSigner: PrepareShellSigner;
}) {
  const activeTool = armedTool ? getFieldTool(armedTool) : null;

  return (
    <div className="well px-4 py-4">
      <p className="text-sm font-bold text-(--fg)">
        {activeTool
          ? `${activeTool.label}: pronto para inserir`
          : "Nenhum campo selecionado"}
      </p>
      <p className="mt-1.5 text-sm leading-6 text-(--secondary)">
        {activeTool
          ? `Clique no documento para inserir ${activeTool.label.toLowerCase()} para ${selectedSigner.name}.`
          : "Selecione um campo na página para editar suas configurações ou escolha uma ferramenta à esquerda para inserir outro."}
      </p>
    </div>
  );
}

function SelectedSignerPanel({
  armedTool,
  selectedSigner,
}: {
  armedTool: PrepareFieldType | null;
  selectedSigner: PrepareShellSigner;
}) {
  const activeTool = armedTool ? getFieldTool(armedTool) : null;

  return (
    <section className="panel space-y-3 rounded-[1.25rem] p-4">
      <p className="section-eyebrow px-1">Signatário selecionado</p>
      <div className="flex items-center gap-3 px-1">
        <span
          className="inline-flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-bold"
          style={{
            backgroundColor: selectedSigner.tint,
            color: selectedSigner.color,
          }}
        >
          {getInitials(selectedSigner.name, { max: 4 })}
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-(--fg)">
            {selectedSigner.name}
          </p>
          <p className="mt-0.5 text-[0.8125rem] text-(--secondary)">
            {activeTool
              ? `Inserindo ${activeTool.label.toLowerCase()}`
              : "Novos campos serão atribuídos a este signatário"}
          </p>
        </div>
      </div>
    </section>
  );
}

function SaveStatusIndicator({
  onRetrySave,
  saveError,
  saveState,
  hasConflict,
}: {
  onRetrySave: () => void;
  hasConflict: boolean;
  saveError: string | null;
  saveState: SaveState;
}) {
  const isError = saveState === "error" && saveError;
  const isSaving = saveState === "saving";

  return (
    <div
      aria-live="polite"
      className={`inline-flex min-h-10 items-center gap-2.5 rounded-full px-3.5 py-1.5 text-[0.8125rem] ${
        isError ? "bg-(--danger-soft)" : "bg-(--surface)"
      }`}
      data-field-save-state={saveState}
      role={isError ? "alert" : "status"}
    >
      <span
        aria-hidden="true"
        className={`inline-flex size-5 items-center justify-center rounded-full ${
          isError
            ? "bg-white text-(--danger)"
            : isSaving
              ? "text-(--secondary)"
              : "bg-(--success-soft) text-(--success)"
        }`}
      >
        {isError ? (
          <span className="text-[13px] font-bold leading-none">!</span>
        ) : isSaving ? (
          <span className="size-3.5 animate-spin rounded-full border-2 border-(--border-strong) border-t-(--accent)" />
        ) : (
          <svg
            aria-hidden="true"
            className="size-3.5"
            fill="none"
            viewBox="0 0 16 16"
          >
            <path
              d="M3.5 8.5 6.5 11.5 12.5 4.5"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
            />
          </svg>
        )}
      </span>
      <div className="min-w-0">
        <p className="font-bold text-(--fg)">
          {isError ? "Falha ao salvar" : isSaving ? "Salvando..." : "Salvo"}
        </p>
        {saveError ? (
          <p className="break-words text-xs text-(--danger)">{saveError}</p>
        ) : null}
      </div>
      {isError ? (
        <button
          className="btn-quiet btn-quiet-danger min-h-8 px-3 text-xs"
          onClick={onRetrySave}
          type="button"
        >
          {hasConflict ? "Recarregar campos" : "Tentar novamente"}
        </button>
      ) : null}
    </div>
  );
}

function FieldEditor({
  field,
  groupSize,
  page,
  disabled,
  onGeometry,
  onAddRadioButton,
  onDelete,
  onSetLabel,
  onSetOptions,
  onSetRequired,
  onSignerChange,
  signers,
}: FieldEditorProps) {
  const tool = getFieldTool(field.type);
  const isOptionalField = canBeOptional(field.type);
  // What is being typed, kept as typed. The field itself holds the tidied
  // value, and saving hands that back; without a copy of its own the box
  // would lose a trailing space or an empty line in mid-thought. The editor
  // is keyed by field, so these start again for each one.
  const [labelDraft, setLabelDraft] = useState(field.label ?? "");
  const [optionsDraft, setOptionsDraft] = useState(
    (field.options ?? []).join("\n"),
  );
  const optionCount = field.options?.length ?? 0;
  // The editor is on the page twice, once for narrow screens and once in
  // the side panel, and only one of the two is typed in. What the other
  // holds goes stale, so each shows its own text only while that still
  // stands for the saved value. Otherwise, after the window changes width,
  // typing would put the stale text back over what was saved.
  const shownLabel = labelTextToShow(labelDraft, field.label);
  const shownOptions = optionsTextToShow(optionsDraft, field.options);
  // For the same reason its inputs cannot share fixed ids.
  const editorId = useId();
  const optionsId = `${editorId}-options`;
  const labelId = `${editorId}-label`;

  return (
    <section aria-label="Configurações do campo" role="region">
      <div className="px-1">
        <p className="section-eyebrow">Configurações do campo</p>
        <p className="mt-1 text-base font-extrabold text-(--fg)">
          {tool.label}
        </p>
      </div>

      <div className="mt-4 space-y-4">
        <div>
          <p className="px-1 text-[0.8125rem] font-semibold text-(--secondary)">
            Atribuído a
          </p>
          <div className="mt-2 grid gap-2">
            {signers.map((signer) => {
              const isAssigned = field.signerId === signer.id;

              return (
                <button
                  aria-pressed={isAssigned}
                  className={`flex min-h-11 items-center gap-2.5 rounded-xl px-3 text-left text-sm font-bold transition ${
                    isAssigned
                      ? "bg-(--accent-softer) text-(--fg) ring-2 ring-(--accent)"
                      : "bg-(--surface) text-(--fg) hover:bg-(--accent-softer)"
                  }`}
                  key={signer.id}
                  onClick={() => onSignerChange(signer.id)}
                  type="button"
                >
                  <span
                    aria-hidden="true"
                    className="size-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: signer.color }}
                  />
                  <span className="truncate">{signer.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        {field.type === "dropdown" ? (
          <div>
            <label
              className="block px-1 text-[0.8125rem] font-semibold text-(--secondary)"
              htmlFor={optionsId}
            >
              Opções
            </label>
            <textarea
              aria-describedby={`${optionsId}-help`}
              className="field-input mt-2 min-h-32 resize-y leading-6"
              id={optionsId}
              onChange={(event) => {
                setOptionsDraft(event.target.value);
                onSetOptions(parseOptionLines(event.target.value));
              }}
              placeholder={"Sim\nNão\nNão sei"}
              spellCheck={false}
              value={shownOptions}
            />
            <p
              className={`mt-1.5 px-1 text-xs leading-5 ${
                optionCount < 2
                  ? "font-semibold text-(--warning)"
                  : "text-(--tertiary)"
              }`}
              id={`${optionsId}-help`}
            >
              {optionCount < 2
                ? "Uma opção por linha. Adicione pelo menos duas."
                : `Uma opção por linha. ${String(optionCount)} de até ${String(MAX_FIELD_OPTIONS)}. O signatário escolhe uma.`}
            </p>
          </div>
        ) : null}

        {field.type === "radio" ? (
          <div>
            <label
              className="block px-1 text-[0.8125rem] font-semibold text-(--secondary)"
              htmlFor={labelId}
            >
              Significado desta opção
            </label>
            <input
              aria-describedby={`${labelId}-help`}
              className="field-input mt-2"
              id={labelId}
              maxLength={MAX_FIELD_OPTION_LENGTH}
              onChange={(event) => {
                setLabelDraft(event.target.value);
                onSetLabel(
                  toWellFormedText(event.target.value).trim() || undefined,
                );
              }}
              placeholder="Sim"
              value={shownLabel}
            />
            <p
              className={`mt-1.5 px-1 text-xs leading-5 ${
                groupSize < 2
                  ? "font-semibold text-(--warning)"
                  : "text-(--tertiary)"
              }`}
              id={`${labelId}-help`}
            >
              {groupSize < 2
                ? "O grupo precisa de pelo menos mais um botão de opção."
                : `${String(groupSize)} opções no grupo. O signatário escolhe uma.`}
            </p>
            <button
              className="btn-quiet mt-2 w-full"
              disabled={groupSize >= MAX_RADIO_GROUP_BUTTONS}
              onClick={onAddRadioButton}
              type="button"
            >
              + Adicionar opção ao grupo
            </button>
          </div>
        ) : null}

        {isOptionalField ? (
          <div>
            <p className="px-1 text-[0.8125rem] font-semibold text-(--secondary)">
              {field.type === "radio"
                ? "Obrigatório (grupo inteiro)"
                : "Obrigatório"}
            </p>
            <div className="segmented mt-2 flex w-full">
              {[
                {
                  label: "Obrigatório",
                  value: true,
                },
                {
                  label: "Opcional",
                  value: false,
                },
              ].map((option) => (
                <button
                  aria-pressed={field.required === option.value}
                  className="segmented-item flex-1"
                  key={option.label}
                  onClick={() => onSetRequired(option.value)}
                  type="button"
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        <FieldPrecisionEditor
          key={`${field.id}:${field.x}:${field.y}:${field.width}:${field.height}`}
          field={field}
          page={page}
          minimum={{ width: tool.minWidth, height: tool.minHeight }}
          disabled={disabled}
          onApply={onGeometry}
        />
        <Button
          disabled={disabled}
          className="w-full bg-(--danger-soft) text-(--danger) hover:bg-(--surface-strong)"
          onClick={onDelete}
          type="button"
          variant="ghost"
        >
          Excluir
        </Button>
      </div>
    </section>
  );
}

function handleToolSelect(
  tool: PrepareFieldType,
  setArmedTool: Dispatch<SetStateAction<PrepareFieldType | null>>,
  setSelectedFieldId: Dispatch<SetStateAction<string | null>>,
  setIsMobileToolsOpen: Dispatch<SetStateAction<boolean>>,
) {
  setSelectedFieldId(null);
  setArmedTool((currentTool) => (currentTool === tool ? null : tool));
  setIsMobileToolsOpen(false);
}

function placeField(
  pageRect: Pick<DOMRect, "left" | "top" | "width" | "height">,
  clientX: number | undefined,
  clientY: number | undefined,
  activePage: number,
  armedTool: PrepareFieldType,
  fieldCounterRef: MutableRefObject<number>,
  selectedSignerId: string,
  setArmedTool: Dispatch<SetStateAction<PrepareFieldType | null>>,
  setFields: Dispatch<SetStateAction<PrepareField[]>>,
  setSelectedFieldId: Dispatch<SetStateAction<string | null>>,
) {
  if (pageRect.width <= 0 || pageRect.height <= 0 || !selectedSignerId) return;
  const tool = getFieldTool(armedTool);
  const nextRect = placeFieldAtViewportPoint({
    clientX:
      clientX === undefined ? pageRect.width / 2 : clientX - pageRect.left,
    clientY:
      clientY === undefined ? pageRect.height / 2 : clientY - pageRect.top,
    fieldHeight: tool.defaultHeight,
    fieldWidth: tool.defaultWidth,
    viewportHeight: pageRect.height,
    viewportWidth: pageRect.width,
  });

  fieldCounterRef.current += 1;
  const nextField: PrepareField = {
    ...nextRect,
    // A radio button starts a group of its own; more are added from the
    // inspector.
    groupId: tool.type === "radio" ? newLocalId() : undefined,
    id:
      typeof window !== "undefined" && "crypto" in window
        ? window.crypto.randomUUID()
        : `field-${fieldCounterRef.current}`,
    label: tool.type === "radio" ? "Opção 1" : undefined,
    options: tool.type === "dropdown" ? [] : undefined,
    page: activePage,
    // Text, number and checkbox fields start optional; a dropdown or a
    // group of radio buttons is usually a question that needs an answer.
    required:
      tool.type === "text" || tool.type === "number" || tool.type === "checkbox"
        ? false
        : true,
    signerId: selectedSignerId,
    type: tool.type,
  };

  releaseStaleFocusForCanvas(document.activeElement);
  setFields((currentFields) => [...currentFields, nextField]);
  setSelectedFieldId(nextField.id);
  setArmedTool(null);
}

function reassignField(
  fieldId: string,
  signerId: string,
  setFields: Dispatch<SetStateAction<PrepareField[]>>,
) {
  setFields((currentFields) => {
    const target = currentFields.find((field) => field.id === fieldId);

    // The buttons of a radio group are answered by one person.
    return currentFields.map((field) =>
      target && isSameChoice(target, field) ? { ...field, signerId } : field,
    );
  });
}

function updateField(
  fieldId: string,
  patch: Pick<
    Partial<PrepareField>,
    "label" | "options" | "x" | "y" | "width" | "height"
  >,
  setFields: Dispatch<SetStateAction<PrepareField[]>>,
) {
  setFields((currentFields) =>
    currentFields.map((field) =>
      field.id === fieldId ? { ...field, ...patch } : field,
    ),
  );
}

/** Adds a radio button just below this one, in the same group. */
function addRadioButton(
  fieldId: string,
  setFields: Dispatch<SetStateAction<PrepareField[]>>,
  setSelectedFieldId: Dispatch<SetStateAction<string | null>>,
) {
  const nextId = newLocalId();

  setFields((currentFields) => {
    const source = currentFields.find((field) => field.id === fieldId);

    if (!source || source.type !== "radio" || !source.groupId) {
      return currentFields;
    }

    const group = currentFields.filter((field) => isSameChoice(source, field));

    if (
      group.length >= MAX_RADIO_GROUP_BUTTONS ||
      currentFields.some((field) => field.id === nextId)
    ) {
      return currentFields;
    }

    // Below the lowest button of the group on this page, or as low as the
    // page allows.
    const lowest = group
      .filter((field) => field.page === source.page)
      .reduce((bottom, field) => Math.max(bottom, field.y), source.y);

    return [
      ...currentFields,
      {
        ...source,
        id: nextId,
        label: `Opção ${String(group.length + 1)}`,
        y: Math.min(1 - source.height, lowest + source.height * 1.6),
      },
    ];
  });
  setSelectedFieldId(nextId);
}

function moveField(
  fieldId: string,
  deltaX: number,
  deltaY: number,
  setFields: Dispatch<SetStateAction<PrepareField[]>>,
) {
  if (deltaX === 0 && deltaY === 0) {
    return;
  }

  setFields((currentFields) =>
    currentFields.map((field) =>
      field.id === fieldId
        ? {
            ...field,
            ...moveFieldRect({
              deltaX,
              deltaY,
              rect: field,
            }),
          }
        : field,
    ),
  );
}

function resizeField(
  fieldId: string,
  corner: FieldResizeHandle,
  deltaX: number,
  deltaY: number,
  setFields: Dispatch<SetStateAction<PrepareField[]>>,
) {
  if (deltaX === 0 && deltaY === 0) {
    return;
  }

  setFields((currentFields) =>
    currentFields.map((field) => {
      if (field.id !== fieldId) {
        return field;
      }

      const tool = getFieldTool(field.type);
      const resizedRect = resizeFieldRectFromHandle({
        corner,
        deltaX,
        deltaY,
        minHeight: tool.minHeight,
        minWidth: tool.minWidth,
        rect: field,
      });

      return {
        ...field,
        ...resizedRect,
      };
    }),
  );
}

function setFieldRequired(
  fieldId: string,
  required: boolean,
  setFields: Dispatch<SetStateAction<PrepareField[]>>,
) {
  setFields((currentFields) => {
    const target = currentFields.find((field) => field.id === fieldId);

    if (!target || !canBeOptional(target.type)) {
      return currentFields;
    }

    // A radio group is required or optional as a whole.
    return currentFields.map((field) =>
      isSameChoice(target, field) ? { ...field, required } : field,
    );
  });
}

function deleteField(
  fieldId: string,
  setFields: Dispatch<SetStateAction<PrepareField[]>>,
  setSelectedFieldId: Dispatch<SetStateAction<string | null>>,
) {
  setFields((currentFields) =>
    currentFields.filter((field) => field.id !== fieldId),
  );
  setSelectedFieldId(null);
}

function changePage(
  nextPage: number,
  pageCount: number,
  setActivePage: Dispatch<SetStateAction<number>>,
  setSelectedFieldId: Dispatch<SetStateAction<string | null>>,
  setArmedTool: Dispatch<SetStateAction<PrepareFieldType | null>>,
) {
  setActivePage(clamp(nextPage, 1, pageCount));
  setSelectedFieldId(null);
  setArmedTool(null);
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}
