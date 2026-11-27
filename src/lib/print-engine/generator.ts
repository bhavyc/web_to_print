import path from "node:path";
import { Resvg } from "@resvg/resvg-js";
import JSZip from "jszip";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type {
  CsvMergePayload,
  DesignDocument,
  Product,
  ProductConfiguration,
} from "@/types/print";
import { buildDesignSvg } from "@/lib/designer/svg-builder";

const MM_TO_PT = 72 / 25.4;

const FONT_FILES = [
  path.join(process.cwd(), "src/assets/fonts/SpaceGrotesk.ttf"),
  path.join(process.cwd(), "src/assets/fonts/Inter.ttf"),
  path.join(process.cwd(), "src/assets/fonts/JetBrainsMono.ttf"),
];

/**
 * Formats the PRD §07 required directory name:
 * `OrderID_ProductType_Date_Output`
 */
export function formatOutputDirectoryName(
  orderNumber: string,
  productSlug: string,
  date: Date = new Date()
): string {
  const yyyymmdd = date.toISOString().slice(0, 10).replaceAll("-", "");
  const cleanType = productSlug
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("");
  return `${orderNumber}_${cleanType}_${yyyymmdd}_Output`;
}

/**
 * Renders an SVG string to a high-resolution PNG buffer at target DPI
 * (capped cleanly at 3600px max edge to keep serverless memory deterministic).
 */
export function renderSvgToHighResPng(params: {
  svg: string;
  widthMm: number;
  heightMm: number;
  bleedMm: number;
  dpi?: number;
}): { pngBuffer: Buffer; widthPx: number; heightPx: number; effectiveDpi: number } {
  const { svg, widthMm, heightMm, bleedMm, dpi = 300 } = params;
  const totalWidthMm = widthMm + bleedMm * 2;
  const totalHeightMm = heightMm + bleedMm * 2;

  const rawWidthPx = Math.round((totalWidthMm / 25.4) * dpi);
  const rawHeightPx = Math.round((totalHeightMm / 25.4) * dpi);
  const maxEdge = Math.max(rawWidthPx, rawHeightPx);
  const scaleFactor = maxEdge > 3600 ? 3600 / maxEdge : 1;

  const widthPx = Math.max(100, Math.round(rawWidthPx * scaleFactor));

  const resvg = new Resvg(svg, {
    fitTo: { mode: "width", value: widthPx },
    font: {
      fontFiles: FONT_FILES,
      loadSystemFonts: false,
      defaultFontFamily: "Space Grotesk",
    },
  });

  const pngData = resvg.render();
  return {
    pngBuffer: Buffer.from(pngData.asPng()),
    widthPx: pngData.width,
    heightPx: pngData.height,
    effectiveDpi: Math.round(dpi * scaleFactor),
  };
}

export interface RenderedPageInput {
  pngBuffer: Buffer;
  label: string;
}

/**
 * Builds a print-ready multi-page PDF with exact mm TrimBox + Bleed MediaBox
 * and precision vector crop marks (PRD §07).
 */
export async function buildPrintReadyPdf(params: {
  pages: RenderedPageInput[];
  widthMm: number;
  heightMm: number;
  bleedMm: number;
  orderNumber: string;
  productName: string;
}): Promise<Buffer> {
  const { pages, widthMm, heightMm, bleedMm, orderNumber, productName } = params;
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(`${orderNumber} — ${productName} Print-Ready Output`);
  pdfDoc.setProducer("Digital Heroes Web-to-Print Engine v1.0");
  pdfDoc.setCreator("Digital Heroes Press");

  const monoFont = await pdfDoc.embedFont(StandardFonts.Courier);
  const trimW = widthMm * MM_TO_PT;
  const trimH = heightMm * MM_TO_PT;
  const bleedPt = bleedMm * MM_TO_PT;
  const pageW = trimW + bleedPt * 2;
  const pageH = trimH + bleedPt * 2;

  for (let i = 0; i < pages.length; i++) {
    const pageInput = pages[i];
    const page = pdfDoc.addPage([pageW, pageH]);
    page.setTrimBox(bleedPt, bleedPt, trimW, trimH);
    page.setBleedBox(0, 0, pageW, pageH);

    const pngImage = await pdfDoc.embedPng(pageInput.pngBuffer);
    page.drawImage(pngImage, {
      x: 0,
      y: 0,
      width: pageW,
      height: pageH,
    });

    // Vector crop marks on top so RIP cutters register exact trim edges
    const markLen = Math.max(4, bleedPt * 0.72);
    const markColor = rgb(0.07, 0.08, 0.09);
    const lines: [number, number, number, number][] = [
      [bleedPt, 0, bleedPt, markLen],
      [0, bleedPt, markLen, bleedPt],
      [bleedPt + trimW, 0, bleedPt + trimW, markLen],
      [pageW - markLen, bleedPt, pageW, bleedPt],
      [bleedPt, pageH - markLen, bleedPt, pageH],
      [0, bleedPt + trimH, markLen, bleedPt + trimH],
      [bleedPt + trimW, pageH - markLen, bleedPt + trimW, pageH],
      [pageW - markLen, bleedPt + trimH, pageW, bleedPt + trimH],
    ];

    for (const [x1, y1, x2, y2] of lines) {
      page.drawLine({
        start: { x: x1, y: y1 },
        end: { x: x2, y: y2 },
        thickness: 0.5,
        color: markColor,
      });
    }

    page.drawText(`${orderNumber} | ${pageInput.label} | ${widthMm}x${heightMm}mm + ${bleedMm}mm bleed`, {
      x: bleedPt + 2,
      y: 2,
      size: 4.5,
      font: monoFont,
      color: rgb(0.35, 0.35, 0.33),
    });
  }

  const pdfBytes = await pdfDoc.save();
  return Buffer.from(pdfBytes);
}

export interface GeneratedProductionFile {
  fileName: string;
  fileType: "pdf" | "png" | "zip" | "manifest";
  rowIndex: number | null;
  buffer: Buffer;
  dpi: number;
  bleedMm: number;
}

export interface ProductionPackageResult {
  outputFolder: string;
  files: GeneratedProductionFile[];
  zipBuffer: Buffer;
  zipFileName: string;
  manifest: Record<string, unknown>;
}

/**
 * Generates the complete server-side production output package for an approved order:
 * - Supports single artwork OR full CSV variable-data merge (1 PNG + 1 PDF per row + combined batch PDF)
 * - Packages into `OrderID_ProductType_Date_Output` directory + downloadable ZIP.
 */
export async function generateProductionPackage(params: {
  orderNumber: string;
  product: Product;
  config: ProductConfiguration;
  design: DesignDocument;
  csvData?: CsvMergePayload | null;
  uploadedArtwork?: { fileName: string; buffer: Buffer } | null;
  maxBatchRows?: number;
}): Promise<ProductionPackageResult> {
  const {
    orderNumber,
    product,
    config,
    design,
    csvData,
    uploadedArtwork,
    maxBatchRows = 100,
  } = params;

  const outputFolder = formatOutputDirectoryName(orderNumber, product.slug);
  const bleedMm = Number(product.bleed_mm);
  const targetDpi = Number(product.dpi || 300);

  const generatedFiles: GeneratedProductionFile[] = [];
  const batchPages: RenderedPageInput[] = [];
  let effectiveDpi = targetDpi;

  const rows =
    csvData && Array.isArray(csvData.rows) && csvData.rows.length > 0
      ? csvData.rows.slice(0, maxBatchRows)
      : [null];

  for (let idx = 0; idx < rows.length; idx++) {
    const row = rows[idx];
    const rowTag = row ? `Row${String(idx + 1).padStart(3, "0")}` : "Master";
    const rowKey = row
      ? Object.values(row)[0]
          ?.toString()
          .replace(/[^a-zA-Z0-9_-]/g, "")
          .slice(0, 18) || rowTag
      : "Artwork";

    const svg = buildDesignSvg({
      product,
      config,
      design,
      rowData: row ?? undefined,
      columnMapping: csvData?.columnMapping,
      includeBleedAndMarks: true,
      showGuides: false,
      slugLabel: `${orderNumber} · ${rowTag} · ${config.widthMm}x${config.heightMm}mm @ ${targetDpi}DPI`,
    });

    const rendered = renderSvgToHighResPng({
      svg,
      widthMm: config.widthMm,
      heightMm: config.heightMm,
      bleedMm,
      dpi: targetDpi,
    });
    effectiveDpi = rendered.effectiveDpi;

    const pngName = `${orderNumber}_${rowTag}_${rowKey}_${effectiveDpi}DPI.png`;
    generatedFiles.push({
      fileName: pngName,
      fileType: "png",
      rowIndex: row ? idx + 1 : null,
      buffer: rendered.pngBuffer,
      dpi: effectiveDpi,
      bleedMm,
    });

    const singlePdfBuffer = await buildPrintReadyPdf({
      pages: [{ pngBuffer: rendered.pngBuffer, label: `${rowTag} (${rowKey})` }],
      widthMm: config.widthMm,
      heightMm: config.heightMm,
      bleedMm,
      orderNumber,
      productName: product.name,
    });

    const pdfName = `${orderNumber}_${rowTag}_${rowKey}_PrintReady.pdf`;
    generatedFiles.push({
      fileName: pdfName,
      fileType: "pdf",
      rowIndex: row ? idx + 1 : null,
      buffer: singlePdfBuffer,
      dpi: effectiveDpi,
      bleedMm,
    });

    batchPages.push({
      pngBuffer: rendered.pngBuffer,
      label: `${rowTag} (${rowKey})`,
    });
  }

  // If CSV merge had multiple rows, also build a combined multi-page press imposition PDF
  if (batchPages.length > 1) {
    const batchPdf = await buildPrintReadyPdf({
      pages: batchPages,
      widthMm: config.widthMm,
      heightMm: config.heightMm,
      bleedMm,
      orderNumber,
      productName: `${product.name} (${batchPages.length}-Row Batch)`,
    });
    generatedFiles.push({
      fileName: `${orderNumber}_CombinedBatch_${batchPages.length}rows.pdf`,
      fileType: "pdf",
      rowIndex: null,
      buffer: batchPdf,
      dpi: effectiveDpi,
      bleedMm,
    });
  }

  const manifest = {
    orderNumber,
    outputFolder,
    productSlug: product.slug,
    productName: product.name,
    dimensionsMm: { width: config.widthMm, height: config.heightMm },
    orientation: config.orientation,
    materialId: config.materialId,
    finishId: config.finishId,
    quantityOrdered: config.quantity,
    bleedMm,
    safeMarginMm: Number(product.safe_margin_mm),
    dpi: effectiveDpi,
    variableDataRowsGenerated: rows[0] ? rows.length : 0,
    generatedAt: new Date().toISOString(),
    files: generatedFiles.map((f) => ({
      fileName: f.fileName,
      fileType: f.fileType,
      rowIndex: f.rowIndex,
      sizeBytes: f.buffer.length,
    })),
  };

  const manifestBuffer = Buffer.from(JSON.stringify(manifest, null, 2), "utf8");
  generatedFiles.push({
    fileName: "manifest.json",
    fileType: "manifest",
    rowIndex: null,
    buffer: manifestBuffer,
    dpi: effectiveDpi,
    bleedMm,
  });

  if (uploadedArtwork) {
    const ext = uploadedArtwork.fileName.split(".").pop()?.toLowerCase();
    generatedFiles.push({
      fileName: `${orderNumber}_CustomerSource_${uploadedArtwork.fileName}`,
      fileType: ext === "png" ? "png" : "pdf",
      rowIndex: null,
      buffer: uploadedArtwork.buffer,
      dpi: effectiveDpi,
      bleedMm,
    });
  }

  // Bundle into ZIP preserving the PRD folder naming convention
  const zip = new JSZip();
  const folder = zip.folder(outputFolder);
  for (const file of generatedFiles) {
    folder?.file(file.fileName, file.buffer);
  }
  const zipBuffer = Buffer.from(await zip.generateAsync({ type: "nodebuffer" }));

  return {
    outputFolder,
    files: generatedFiles,
    zipBuffer,
    zipFileName: `${outputFolder}.zip`,
    manifest,
  };
}

/**
 * Generates a clean VAT-inclusive PDF invoice/receipt for Customer Dashboard (§10).
 */
export async function generateInvoicePdf(params: {
  orderNumber: string;
  createdAt: string;
  customerName: string;
  customerEmail: string;
  productName: string;
  config: ProductConfiguration;
  materialName: string;
  finishName: string;
  subtotalExVat: number;
  vatRate: number;
  vatAmount: number;
  totalIncVat: number;
  discountPct: number;
  paymentStatus: string;
  paymentReference: string;
}): Promise<Buffer> {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595.28, 841.89]); // A4
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const regular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const mono = await pdfDoc.embedFont(StandardFonts.Courier);

  const ink = rgb(0.07, 0.08, 0.09);
  const muted = rgb(0.38, 0.38, 0.36);
  const accent = rgb(0.18, 0.42, 0.31);

  page.drawRectangle({ x: 0, y: 785, width: 595.28, height: 57, color: ink });
  page.drawText("DIGITAL HEROES PRESS", {
    x: 44,
    y: 808,
    size: 16,
    font: bold,
    color: rgb(0.98, 0.97, 0.96),
  });
  page.drawText("TAX INVOICE / ORDER RECEIPT", {
    x: 380,
    y: 810,
    size: 10,
    font: mono,
    color: rgb(0.73, 0.48, 0.24),
  });

  page.drawText(`Invoice Number: ${params.orderNumber}`, {
    x: 44,
    y: 745,
    size: 12,
    font: bold,
    color: ink,
  });
  page.drawText(`Issued: ${new Date(params.createdAt).toLocaleDateString("en-GB")}`, {
    x: 44,
    y: 727,
    size: 10,
    font: regular,
    color: muted,
  });
  page.drawText(`Payment Status: ${params.paymentStatus.toUpperCase()} (${params.paymentReference || "CARD"})`, {
    x: 44,
    y: 711,
    size: 10,
    font: regular,
    color: accent,
  });

  page.drawText("BILLED TO", { x: 350, y: 745, size: 9, font: mono, color: muted });
  page.drawText(params.customerName || "Registered Customer", {
    x: 350,
    y: 729,
    size: 11,
    font: bold,
    color: ink,
  });
  page.drawText(params.customerEmail, {
    x: 350,
    y: 713,
    size: 10,
    font: regular,
    color: muted,
  });

  // Table header
  page.drawRectangle({
    x: 44,
    y: 650,
    width: 507,
    height: 26,
    color: rgb(0.95, 0.94, 0.92),
  });
  page.drawText("ITEM & SPECIFICATION", { x: 54, y: 659, size: 9, font: bold, color: ink });
  page.drawText("QTY", { x: 380, y: 659, size: 9, font: bold, color: ink });
  page.drawText("NET (EX VAT)", { x: 455, y: 659, size: 9, font: bold, color: ink });

  page.drawText(params.productName, { x: 54, y: 625, size: 11, font: bold, color: ink });
  page.drawText(
    `${params.config.widthMm}x${params.config.heightMm}mm · ${params.config.orientation} · ${params.materialName}`,
    { x: 54, y: 609, size: 9.5, font: regular, color: muted }
  );
  page.drawText(
    `Finish: ${params.finishName}${params.discountPct > 0 ? ` · Volume discount: ${params.discountPct}%` : ""}`,
    { x: 54, y: 594, size: 9.5, font: regular, color: muted }
  );

  page.drawText(String(params.config.quantity), {
    x: 380,
    y: 623,
    size: 10.5,
    font: mono,
    color: ink,
  });
  page.drawText(`£${params.subtotalExVat.toFixed(2)}`, {
    x: 455,
    y: 623,
    size: 10.5,
    font: mono,
    color: ink,
  });

  page.drawLine({
    start: { x: 44, y: 568 },
    end: { x: 551, y: 568 },
    thickness: 0.75,
    color: rgb(0.85, 0.84, 0.81),
  });

  page.drawText("Subtotal (ex VAT):", { x: 350, y: 538, size: 10, font: regular, color: muted });
  page.drawText(`£${params.subtotalExVat.toFixed(2)}`, { x: 470, y: 538, size: 10, font: mono, color: ink });

  page.drawText(`VAT (${Math.round(params.vatRate * 100)}%):`, { x: 350, y: 518, size: 10, font: regular, color: muted });
  page.drawText(`£${params.vatAmount.toFixed(2)}`, { x: 470, y: 518, size: 10, font: mono, color: ink });

  page.drawRectangle({
    x: 340,
    y: 482,
    width: 211,
    height: 28,
    color: accent,
  });
  page.drawText("TOTAL PAID (INC VAT):", {
    x: 350,
    y: 492,
    size: 9.5,
    font: bold,
    color: rgb(1, 1, 1),
  });
  page.drawText(`£${params.totalIncVat.toFixed(2)}`, {
    x: 472,
    y: 492,
    size: 11,
    font: bold,
    color: rgb(1, 1, 1),
  });

  page.drawText(
    "Digital Heroes Press · Xero-Ready Accounting Record · Transactional Web-to-Print",
    { x: 44, y: 60, size: 8.5, font: mono, color: muted }
  );

  return Buffer.from(await pdfDoc.save());
}
