"use client";

import { useEffect, useRef, useState } from "react";

import {
  loadPdfJsModule,
  PDF_JS_STANDARD_FONT_DATA_URL,
} from "@/lib/pdfjs-client";

type PdfModule = Awaited<ReturnType<typeof loadPdfJsModule>>;
type PdfDocument = Awaited<ReturnType<PdfModule["getDocument"]>["promise"]>;
type PdfPage = Awaited<ReturnType<PdfDocument["getPage"]>>;
type RenderTask = ReturnType<PdfPage["render"]>;

type PageSize = { pageNumber: number; widthPt: number; heightPt: number };
type PageField = {
  id: string;
  page: number;
  x: number;
  y: number;
  width: number;
  height: number;
};

type PageNavigatorProps = {
  activePage: number;
  disabled: boolean;
  documentUrl: string | null;
  fields: readonly PageField[];
  onSelect: (page: number) => void;
  pages: readonly PageSize[];
};

// One PDF.js document per navigator, not one download per thumbnail.
// Only visible thumbnails have a render task and canvas backing pixels.
function PageThumbnail({
  document,
  page,
  active,
}: {
  document: PdfDocument | null;
  page: PageSize;
  active: boolean;
}) {
  const wrapperRef = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => {
      setVisible(entry?.isIntersecting ?? false);
    });
    observer.observe(wrapper);
    return () => observer.disconnect();
  }, []);

  // The wrapper stays mounted while the backing canvas is allocated only
  // for a visible page. Leaving the viewport discards the render state.
  const shouldRender =
    visible || (typeof IntersectionObserver === "undefined" && active);

  return (
    <span aria-hidden="true" className="absolute inset-0" ref={wrapperRef}>
      {document && shouldRender ? (
        <RenderedThumbnail document={document} pageNumber={page.pageNumber} />
      ) : (
        <span data-pdf-thumbnail="pending" />
      )}
    </span>
  );
}

function RenderedThumbnail({
  document,
  pageNumber,
}: {
  document: PdfDocument;
  pageNumber: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [rendered, setRendered] = useState<{
    document: PdfDocument;
    pageNumber: number;
  } | null>(null);
  const ready =
    rendered !== null &&
    rendered.document === document &&
    rendered.pageNumber === pageNumber;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;
    let pdfPage: PdfPage | null = null;
    let task: RenderTask | null = null;

    async function render() {
      try {
        pdfPage = await document.getPage(pageNumber);
        if (cancelled) {
          pdfPage.cleanup();
          return;
        }
        const base = pdfPage.getViewport({ scale: 1 });
        const scale = Math.min(128 / base.width, 168 / base.height);
        const viewport = pdfPage.getViewport({ scale });
        const target = canvasRef.current;
        if (!target) return;
        target.width = Math.max(1, Math.ceil(viewport.width));
        target.height = Math.max(1, Math.ceil(viewport.height));
        const context = target.getContext("2d");
        if (!context) return;
        task = pdfPage.render({
          canvas: target,
          canvasContext: context,
          viewport,
        });
        await task.promise;
        if (!cancelled) setRendered({ document, pageNumber });
      } catch {
        // The existing field map and page selection remain usable on failure.
      }
    }

    void render();
    return () => {
      cancelled = true;
      task?.cancel();
      if (task) {
        void task.promise
          .catch(() => undefined)
          .finally(() => pdfPage?.cleanup());
      } else {
        pdfPage?.cleanup();
      }
      canvas.width = 1;
      canvas.height = 1;
    };
  }, [document, pageNumber]);

  return (
    <canvas
      aria-hidden="true"
      className={`absolute inset-0 h-full w-full ${ready ? "opacity-100" : "opacity-0"}`}
      data-pdf-thumbnail={ready ? "ready" : "pending"}
      ref={canvasRef}
      width={1}
      height={1}
    />
  );
}

export function PdfPageNavigator({
  activePage,
  disabled,
  documentUrl,
  fields,
  onSelect,
  pages,
}: PageNavigatorProps) {
  const [loaded, setLoaded] = useState<{
    url: string;
    document: PdfDocument;
  } | null>(null);
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!documentUrl) return;
    let cancelled = false;
    let task: ReturnType<PdfModule["getDocument"]> | null = null;
    void (async () => {
      try {
        const pdfjs = await loadPdfJsModule();
        if (cancelled) return;
        task = pdfjs.getDocument({
          standardFontDataUrl: PDF_JS_STANDARD_FONT_DATA_URL,
          url: documentUrl,
        });
        const document = await task.promise;
        if (!cancelled) setLoaded({ url: documentUrl, document });
      } catch {
        // Field map remains available when the preview cannot be loaded.
      }
    })();
    return () => {
      cancelled = true;
      if (task) void task.destroy().catch(() => undefined);
    };
  }, [documentUrl]);

  useEffect(() => {
    const nav = navRef.current;
    const selected = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!nav || !selected) return;
    const outer = nav.getBoundingClientRect();
    const inner = selected.getBoundingClientRect();
    // Scroll the navigator only, never jump the editor or document viewport.
    if (inner.left < outer.left) nav.scrollLeft += inner.left - outer.left;
    if (inner.right > outer.right) nav.scrollLeft += inner.right - outer.right;
    if (inner.top < outer.top) nav.scrollTop += inner.top - outer.top;
    if (inner.bottom > outer.bottom)
      nav.scrollTop += inner.bottom - outer.bottom;
  }, [activePage]);

  const document =
    loaded && loaded.url === documentUrl ? loaded.document : null;
  const byPage = new Map<number, PageField[]>();
  for (const field of fields) {
    const items = byPage.get(field.page) ?? [];
    items.push(field);
    byPage.set(field.page, items);
  }

  return (
    <nav
      aria-label="Páginas do documento"
      className="flex min-w-0 max-w-full gap-2 overflow-x-auto p-1 xl:sticky xl:top-[9rem] xl:max-h-[65vh] xl:flex-col xl:self-start xl:overflow-y-auto"
      ref={navRef}
    >
      {pages.map((page) => {
        const active = activePage === page.pageNumber;
        const scale = Math.min(64 / page.widthPt, 84 / page.heightPt);
        const pageFields = byPage.get(page.pageNumber) ?? [];
        return (
          <button
            aria-current={active ? "page" : undefined}
            aria-label={`Ir à página ${page.pageNumber}`}
            className={`flex min-w-20 shrink-0 flex-col items-center gap-1 rounded-xl border p-2 text-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--accent) disabled:opacity-50 ${active ? "border-(--accent) bg-(--accent-soft)" : "border-(--border) bg-(--paper)"}`}
            disabled={disabled}
            key={page.pageNumber}
            onClick={() => onSelect(page.pageNumber)}
            type="button"
          >
            <span
              aria-hidden="true"
              className="flex h-[84px] w-16 items-center justify-center"
            >
              <span
                className="relative block overflow-hidden rounded-sm bg-white shadow-sm"
                style={{
                  width: page.widthPt * scale,
                  height: page.heightPt * scale,
                }}
              >
                <PageThumbnail
                  active={active}
                  document={document}
                  page={page}
                />
                {pageFields.map((field) => (
                  <span
                    className="pointer-events-none absolute border border-(--accent) bg-(--accent-soft)"
                    key={field.id}
                    style={{
                      left: `${field.x * 100}%`,
                      top: `${field.y * 100}%`,
                      width: `${field.width * 100}%`,
                      height: `${field.height * 100}%`,
                    }}
                  />
                ))}
              </span>
            </span>
            <span className="font-medium">{page.pageNumber}</span>
          </button>
        );
      })}
    </nav>
  );
}
