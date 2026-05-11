/**
 * Renders PDF pages to image data URLs so they can be sent as
 * multimodal vision input to chat models. This is what allows the model
 * to "see" images, charts, diagrams and scanned content embedded in PDFs —
 * something pure text extraction (vectorization) cannot deliver.
 */
import * as pdfjsLib from "pdfjs-dist";
import pdfjsWorker from "pdfjs-dist/build/pdf.worker.mjs?url";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

export interface PdfPageImage {
  name: string;
  dataUrl: string;
}

/**
 * Renders the first `maxPages` of a PDF File into JPEG data URLs.
 * Uses moderate scale + JPEG compression so payload stays manageable.
 */
export async function renderPdfPagesToImages(
  file: File,
  options: { maxPages?: number; scale?: number; quality?: number } = {},
): Promise<PdfPageImage[]> {
  const { maxPages = 8, scale = 1.5, quality = 0.72 } = options;
  try {
    const buffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(buffer) }).promise;
    const pageCount = Math.min(pdf.numPages, maxPages);
    const out: PdfPageImage[] = [];
    for (let i = 1; i <= pageCount; i++) {
      const page = await pdf.getPage(i);
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const ctx = canvas.getContext("2d");
      if (!ctx) continue;
      // Fill white background — many PDFs are transparent which renders black on canvas.
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport, canvas }).promise;
      const dataUrl = canvas.toDataURL("image/jpeg", quality);
      out.push({ name: `${file.name} — page ${i}`, dataUrl });
    }
    return out;
  } catch (err) {
    console.error("renderPdfPagesToImages failed", err);
    return [];
  }
}
