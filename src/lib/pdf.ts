/** Opens a PDF in the browser. The caller destroys the task when it is done. */
export async function openPdf(bytes: Uint8Array) {
  const [pdf, worker] = await Promise.all([
    import("pdfjs-dist"),
    import("pdfjs-dist/build/pdf.worker.min.mjs"),
  ]);
  // Running it in the page keeps the security policy free of worker scripts.
  Object.assign(globalThis, { pdfjsWorker: worker });
  return pdf.getDocument({ data: bytes });
}

type RenderedPage = { canvas: HTMLCanvasElement; count: number };

/**
 * Draws the pages of a PDF, or the one picture of another file, one after another. Each canvas
 * is emptied when the next page is asked for, because 300 scanned pages do not fit in memory.
 */
export async function* renderPages(
  file: Blob,
  { width, maxPages }: { width: number; maxPages: number },
): AsyncGenerator<RenderedPage> {
  const newCanvas = (canvasWidth: number, canvasHeight: number) => {
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(canvasWidth);
    canvas.height = Math.round(canvasHeight);
    return { canvas, context: canvas.getContext("2d", { willReadFrequently: true })! };
  };
  if (file.type !== "application/pdf") {
    const picture = await createImageBitmap(file);
    const scale = Math.min(1, width / Math.min(picture.width, picture.height));
    const { canvas, context } = newCanvas(picture.width * scale, picture.height * scale);
    context.drawImage(picture, 0, 0, canvas.width, canvas.height);
    picture.close();
    yield { canvas, count: 1 };
    return;
  }
  const task = await openPdf(new Uint8Array(await file.arrayBuffer()));
  try {
    const document = await task.promise;
    const count = Math.min(document.numPages, maxPages);
    for (let number = 1; number <= count; number++) {
      const page = await document.getPage(number);
      const viewport = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width });
      const { canvas } = newCanvas(viewport.width, viewport.height);
      await page.render({ canvas, viewport }).promise;
      yield { canvas, count };
      page.cleanup();
      canvas.width = 0;
      canvas.height = 0;
    }
  } finally {
    await task.destroy();
  }
}
