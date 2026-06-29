// Client-side PDF text extraction using pdfjs-dist
import * as pdfjsLib from "pdfjs-dist";
// @ts-expect-error - Vite resolves worker URL imports at build time.
import workerSrc from "pdfjs-dist/build/pdf.worker.min.mjs?url";

pdfjsLib.GlobalWorkerOptions.workerSrc = workerSrc;

type PdfTextItem = {
  str: string;
  width: number;
  transform: number[];
};

function isTextItem(item: unknown): item is PdfTextItem {
  return (
    typeof item === "object" &&
    item !== null &&
    "str" in item &&
    "width" in item &&
    "transform" in item
  );
}

export function textItemsToLines(items: unknown[]): string[] {
  const rows: Array<{ y: number; items: Array<{ x: number; width: number; text: string }> }> = [];

  for (const item of items) {
    if (!isTextItem(item) || !item.str.trim()) continue;
    const x = item.transform[4];
    const y = item.transform[5];
    let row = rows.find((candidate) => Math.abs(candidate.y - y) < 1);
    if (!row) {
      row = { y, items: [] };
      rows.push(row);
    }
    row.items.push({ x, width: item.width, text: item.str });
  }

  return rows
    .sort((a, b) => b.y - a.y)
    .map((row) => {
      row.items.sort((a, b) => a.x - b.x);
      const overlappingGlyphs =
        row.items.length > 8 &&
        row.items.filter((item) => item.text.trim().length <= 3).length / row.items.length > 0.65;

      if (overlappingGlyphs) {
        const positions: Array<{ x: number; text: string }> = [];
        for (const item of row.items) {
          const existing = positions.find((position) => Math.abs(position.x - item.x) < 0.2);
          if (!existing) positions.push({ x: item.x, text: item.text });
          else if (item.text.length > existing.text.length) existing.text = item.text;
        }
        return positions
          .map((item) => item.text.trimStart()[0] ?? "")
          .join("")
          .replace(/\s+/g, " ")
          .trim();
      }

      return row.items
        .map((item) => item.text)
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
    })
    .filter(Boolean);
}

export async function extractPdfText(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
  const pages: Array<{ pageNumber: number; text: string }> = [];

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const lines = textItemsToLines(content.items);
    pages.push({ pageNumber: i, text: lines.join("\n") });
  }

  const scannedPages = pages.filter((page) => page.text.replace(/\s/g, "").length < 20);
  if (scannedPages.length > 0) {
    const { createWorker } = await import("tesseract.js");
    const worker = await createWorker("eng");

    try {
      for (const scannedPage of scannedPages) {
        const page = await pdf.getPage(scannedPage.pageNumber);
        const viewport = page.getViewport({ scale: 2.25 });
        const canvas = document.createElement("canvas");
        const context = canvas.getContext("2d", { willReadFrequently: true });
        if (!context) throw new Error("Browser tidak dapat menyiapkan canvas untuk OCR.");

        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, canvas.width, canvas.height);

        await page.render({
          canvas,
          canvasContext: context,
          viewport,
        }).promise;

        const result = await worker.recognize(canvas);
        scannedPage.text = result.data.text.trim();
        canvas.width = 0;
        canvas.height = 0;
      }
    } finally {
      await worker.terminate();
    }
  }

  return pages.map((page) => `\n--- Page ${page.pageNumber} ---\n${page.text}\n`).join("");
}
