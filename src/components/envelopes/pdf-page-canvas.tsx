"use client";

import { useEffect, useRef, useState } from "react";

import {
  loadPdfJsModule,
  PDF_JS_STANDARD_FONT_DATA_URL,
  boundedPdfOutputScale,
} from "@/lib/pdfjs-client";

type PdfJsModule = Awaited<ReturnType<typeof loadPdfJsModule>>;
type PdfDocumentProxy = Awaited<
  ReturnType<PdfJsModule["getDocument"]>["promise"]
>;
type PdfPageProxy = Awaited<ReturnType<PdfDocumentProxy["getPage"]>>;
type PdfRenderTask = ReturnType<PdfPageProxy["render"]>;
export type PdfPageRenderState = "error" | "loading" | "ready";

type PdfPageCanvasProps = {
  documentUrl: string | null;
  onRenderStateChange?: (state: PdfPageRenderState) => void;
  pageNumber: number;
};

export function PdfPageCanvas({
  documentUrl,
  onRenderStateChange,
  pageNumber,
}: PdfPageCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [retry, setRetry] = useState(0);
  const [loaded, setLoaded] = useState<{
    url: string;
    attempt: number;
    document: PdfDocumentProxy;
  } | null>(null);
  const documentProxy =
    loaded && loaded.url === documentUrl && loaded.attempt === retry
      ? loaded.document
      : null;
  const [viewportSize, setViewportSize] = useState({
    height: 0,
    width: 0,
  });
  const [renderState, setRenderState] = useState<PdfPageRenderState>("loading");

  useEffect(() => {
    const canvas = canvasRef.current;

    if (!canvas) {
      return;
    }

    const viewportCandidate = canvas.closest("[data-field-viewport]");

    if (!(viewportCandidate instanceof HTMLElement)) {
      return;
    }

    const viewportElement: HTMLElement = viewportCandidate;

    function updateViewportSize() {
      const nextWidth = Math.round(viewportElement.clientWidth);
      const nextHeight = Math.round(viewportElement.clientHeight);

      if (nextWidth === 0 || nextHeight === 0) {
        return;
      }

      setViewportSize((currentSize) =>
        currentSize.width === nextWidth && currentSize.height === nextHeight
          ? currentSize
          : {
              height: nextHeight,
              width: nextWidth,
            },
      );
    }

    updateViewportSize();

    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", updateViewportSize);

      return () => {
        window.removeEventListener("resize", updateViewportSize);
      };
    }

    const resizeObserver = new ResizeObserver(() => {
      updateViewportSize();
    });

    resizeObserver.observe(viewportElement);

    return () => {
      resizeObserver.disconnect();
    };
  }, []);

  useEffect(() => {
    let isActive = true;
    let loadingTask: ReturnType<PdfJsModule["getDocument"]> | null = null;

    async function loadDocument() {
      setRenderState("loading");
      setLoaded(null);

      if (!documentUrl) {
        return;
      }

      try {
        const pdfjs = await loadPdfJsModule();
        if (!isActive) return;
        loadingTask = pdfjs.getDocument({
          standardFontDataUrl: PDF_JS_STANDARD_FONT_DATA_URL,
          // A retry bypasses a cached failed private response, without altering
          // the token or authorization boundary of the existing endpoint.
          url:
            retry === 0
              ? documentUrl
              : (() => {
                  const url = new URL(documentUrl, window.location.origin);
                  url.searchParams.set("_pdfRetry", String(retry));
                  return url.toString();
                })(),
        });
        const nextDocument = await loadingTask.promise;

        if (!isActive) return;
        setLoaded({ url: documentUrl, attempt: retry, document: nextDocument });
      } catch {
        if (isActive) {
          setLoaded(null);
          setRenderState("error");
        }
      }
    }

    void loadDocument();

    return () => {
      isActive = false;
      if (loadingTask) void loadingTask.destroy().catch(() => undefined);
    };
  }, [documentUrl, retry]);

  useEffect(() => {
    if (
      !documentProxy ||
      !canvasRef.current ||
      viewportSize.width === 0 ||
      viewportSize.height === 0
    ) {
      return;
    }

    let isActive = true;
    let activePage: PdfPageProxy | null = null;
    let renderTask: PdfRenderTask | null = null;
    let scratch: HTMLCanvasElement | null = null;

    async function renderPage() {
      setRenderState("loading");

      try {
        const page = await documentProxy.getPage(pageNumber);

        if (!isActive) {
          page.cleanup();
          return;
        }

        activePage = page;

        const baseViewport = page.getViewport({ scale: 1 });
        const scale = Math.min(
          viewportSize.width / baseViewport.width,
          viewportSize.height / baseViewport.height,
        );
        const viewport = page.getViewport({ scale });
        // Bound backing pixels independently of zoom and device pixel ratio.
        const outputScale = boundedPdfOutputScale(
          viewport.width,
          viewport.height,
          window.devicePixelRatio,
        );
        const canvas = canvasRef.current;

        if (!canvas) {
          return;
        }

        // Render to a private canvas per attempt: a cancelled page cannot
        // overwrite a newer page or share an active PDF.js render target.
        scratch = document.createElement("canvas");
        const context = scratch.getContext("2d");

        if (!context) {
          throw new Error("Unable to render PDF canvas context.");
        }

        scratch.width = Math.max(1, Math.floor(viewport.width * outputScale));
        scratch.height = Math.max(1, Math.floor(viewport.height * outputScale));

        renderTask = page.render({
          canvas: scratch,
          canvasContext: context,
          transform:
            outputScale === 1
              ? undefined
              : [outputScale, 0, 0, outputScale, 0, 0],
          viewport,
        });

        await renderTask.promise;

        if (!isActive) {
          return;
        }

        canvas.width = scratch.width;
        canvas.height = scratch.height;
        canvas.style.width = `${viewport.width}px`;
        canvas.style.height = `${viewport.height}px`;
        const destination = canvas.getContext("2d");
        if (!destination) throw new Error("PDF canvas unavailable");
        destination.drawImage(scratch, 0, 0);
        scratch.width = 1;
        scratch.height = 1;
        setRenderState("ready");
      } catch (error) {
        if (
          isActive &&
          (!error ||
            typeof error !== "object" ||
            !("name" in error) ||
            error.name !== "RenderingCancelledException")
        ) {
          setRenderState("error");
        }
      } finally {
        if (scratch) {
          scratch.width = 1;
          scratch.height = 1;
          scratch = null;
        }
      }
    }

    void renderPage();

    return () => {
      isActive = false;
      renderTask?.cancel();
      if (renderTask)
        void renderTask.promise
          .catch(() => undefined)
          .finally(() => activePage?.cleanup());
      else activePage?.cleanup();
    };
  }, [documentProxy, pageNumber, viewportSize.height, viewportSize.width]);

  useEffect(() => {
    onRenderStateChange?.(renderState);
  }, [onRenderStateChange, renderState]);

  return (
    <div
      className="absolute inset-0 flex items-center justify-center"
      data-pdf-render-state={renderState}
    >
      <canvas
        role="img"
        aria-label={`Página PDF renderizada ${pageNumber}`}
        className={`max-h-full max-w-full ${
          renderState === "ready" ? "opacity-100" : "opacity-0"
        }`}
        ref={canvasRef}
      />
      {renderState !== "ready" ? (
        <div className="absolute inset-0 z-1 flex items-center justify-center bg-white/92 px-6 text-center">
          <div className="well max-w-[320px] px-5 py-4">
            <p className="text-sm font-bold text-(--fg)">
              {renderState === "error"
                ? "Não foi possível exibir esta página do PDF."
                : "Renderizando página do documento..."}
            </p>
            <p className="mt-1.5 text-sm leading-6 text-(--secondary)">
              {renderState === "error"
                ? "Tente carregar o PDF novamente sem perder suas alterações."
                : "Preparando o PDF original para alinhar os campos ao tamanho da página."}
            </p>
            {renderState === "error" && documentUrl ? (
              <button
                type="button"
                className="btn-quiet mt-3"
                onClick={() => {
                  setRenderState("loading");
                  setRetry((value) => value + 1);
                }}
              >
                Tentar carregar PDF
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
