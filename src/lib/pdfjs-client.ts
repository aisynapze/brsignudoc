type PdfJsModule = typeof import("pdfjs-dist/legacy/build/pdf.mjs");
type PdfDocumentProxy = Awaited<
  ReturnType<PdfJsModule["getDocument"]>["promise"]
>;
type PdfPageProxy = Awaited<ReturnType<PdfDocumentProxy["getPage"]>>;
type PdfRenderTask = ReturnType<PdfPageProxy["render"]>;

const PDF_JS_ASSET_BASE = "/pdfjs/5.5.207";
export const PDF_JS_STANDARD_FONT_DATA_URL = `${PDF_JS_ASSET_BASE}/standard_fonts/`;
export const PDF_JS_WORKER_SRC = `${PDF_JS_ASSET_BASE}/legacy/build/pdf.worker.min.mjs`;

let pdfJsModulePromise: Promise<PdfJsModule> | null = null;

function createRenderCanvas(width: number, height: number) {
  if (typeof document === "undefined") {
    throw new Error("Unable to create a PDF preview context.");
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Unable to create a PDF preview context.");
  return { canvas, context };
}

export async function loadPdfJsModule(): Promise<PdfJsModule> {
  pdfJsModulePromise ??= import("pdfjs-dist/legacy/build/pdf.mjs")
    .then((pdfjs) => {
      pdfjs.GlobalWorkerOptions.workerSrc = PDF_JS_WORKER_SRC;

      return pdfjs;
    })
    .catch((error) => {
      pdfJsModulePromise = null;
      throw error;
    });

  return pdfJsModulePromise;
}

export async function assertPdfPreviewRenderable(
  file: File | Uint8Array,
): Promise<void> {
  const pdfBytes =
    file instanceof Uint8Array
      ? file.slice()
      : new Uint8Array(await file.arrayBuffer());
  const pdfjs = await loadPdfJsModule();
  let loadingTask: ReturnType<PdfJsModule["getDocument"]> | null = null;
  let page: PdfPageProxy | null = null;
  let renderTask: PdfRenderTask | null = null;

  try {
    loadingTask = pdfjs.getDocument({
      data: pdfBytes,
      standardFontDataUrl: PDF_JS_STANDARD_FONT_DATA_URL,
    });
    const documentProxy = await loadingTask.promise;
    page = await documentProxy.getPage(1);

    const base = page.getViewport({ scale: 1 });
    const scale = Math.min(1, 2048 / Math.max(base.width, base.height));
    const viewport = page.getViewport({ scale });
    const { canvas, context } = createRenderCanvas(
      Math.max(1, Math.ceil(viewport.width)),
      Math.max(1, Math.ceil(viewport.height)),
    );

    renderTask = page.render({
      canvas,
      canvasContext: context,
      viewport,
    });

    await renderTask.promise;
  } finally {
    renderTask?.cancel();
    page?.cleanup();
    // Destroy the loading task once; it owns the document and worker transport.
    await loadingTask?.destroy();
  }
}

/** Cap backing pixels while preserving CSS size and page aspect ratio. */
export function boundedPdfOutputScale(
  width: number,
  height: number,
  deviceScale: number,
): number {
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0
  )
    throw new Error("Invalid PDF viewport");
  const desired =
    Number.isFinite(deviceScale) && deviceScale > 0 ? deviceScale : 1;
  return Math.min(
    desired,
    4096 / Math.max(width, height),
    Math.sqrt(8_000_000 / (width * height)),
  );
}
