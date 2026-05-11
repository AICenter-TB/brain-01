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
  pageNumber: number;
  totalPages: number;
}

function choosePdfVisionPages(totalPages: number, maxPages: number): number[] {
  if (totalPages <= maxPages) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  const visualBudget = totalPages > 24 ? Math.min(4, maxPages) : maxPages;
  const anchors = visualBudget <= 4
    ? [1, Math.ceil(totalPages / 3), Math.ceil((totalPages * 2) / 3), totalPages]
    : [1, 2, Math.ceil(totalPages * 0.4), Math.ceil(totalPages * 0.7), totalPages];

  return Array.from(new Set(anchors))
    .filter(page => page >= 1 && page <= totalPages)
    .slice(0, visualBudget);
}

/**
 * Renders the first `maxPages` of a PDF File into JPEG data URLs.
 * Uses moderate scale + JPEG compression so payload stays manageable.
 */
export async function renderPdfPagesToImages(
  file: File,
  options: { maxPages?: number; scale?: number; quality?: number } = {},
): Promise<PdfPageImage[]> {
  const { maxPages = 6, scale = 1.25, quality = 0.68 } = options;
  try {
    const buffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(buffer) }).promise;
    const pageNumbers = choosePdfVisionPages(pdf.numPages, maxPages);
    const out: PdfPageImage[] = [];
    for (const pageNumber of pageNumbers) {
      const page = await pdf.getPage(pageNumber);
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
      out.push({
        name: `${file.name} — visual sample page ${pageNumber} of ${pdf.numPages}`,
        dataUrl,
        pageNumber,
        totalPages: pdf.numPages,
      });
    }
    return out;
  } catch (err) {
    console.error("renderPdfPagesToImages failed", err);
    return [];
  }
}
