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

/** Draws every page of a PDF, or the one picture of another file, on a canvas. */
export async function renderPages(
  file: Blob,
  { width, maxPages }: { width: number; maxPages: number },
): Promise<HTMLCanvasElement[]> {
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
    return [canvas];
  }
  const task = await openPdf(new Uint8Array(await file.arrayBuffer()));
  try {
    const document = await task.promise;
    const pages: HTMLCanvasElement[] = [];
    for (let number = 1; number <= Math.min(document.numPages, maxPages); number++) {
      const page = await document.getPage(number);
      const viewport = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width });
      const { canvas } = newCanvas(viewport.width, viewport.height);
      await page.render({ canvas, viewport }).promise;
      pages.push(canvas);
    }
    return pages;
  } finally {
    await task.destroy();
  }
}
