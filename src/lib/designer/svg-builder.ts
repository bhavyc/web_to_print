import type {
  CsvMergePayload,
  DesignDocument,
  DesignElement,
  Product,
  ProductConfiguration,
  ProductTemplate,
} from "@/types/print";
import { fitTextToBox, getSafeZoneBoundsPct } from "./constraints";

const MM_TO_PT = 72 / 25.4;

function escapeXml(str: string): string {
  return str
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

/**
 * Converts a ProductTemplate into an editable DesignDocument locked to safe bounds.
 */
export function templateToDesignDocument(
  template: ProductTemplate | undefined,
  product: Product
): DesignDocument {
  if (!template) {
    return {
      templateId: null,
      backgroundColor: "#FAF8F5",
      accentColor: "#2D6A4F",
      showBleedGuides: true,
      elements: [
        {
          id: "headline",
          type: "text",
          label: "Primary Headline",
          text: product.name.toUpperCase(),
          xPct: 10,
          yPct: 24,
          wPct: 80,
          hPct: 26,
          fontFamily: "Space Grotesk",
          fontSize: 22,
          minFontSize: 10,
          maxFontSize: 36,
          tracking: 0,
          minTracking: -1.5,
          maxTracking: 3,
          shrinkToFit: true,
          color: "#111315",
          align: "center",
          rotation: 0,
        },
        {
          id: "subtitle",
          type: "text",
          label: "Secondary Detail",
          text: "DIGITAL HEROES PRESS · CUSTOM SPEC",
          xPct: 12,
          yPct: 58,
          wPct: 76,
          hPct: 18,
          fontFamily: "JetBrains Mono",
          fontSize: 12,
          minFontSize: 8,
          maxFontSize: 18,
          tracking: 0.5,
          minTracking: -1,
          maxTracking: 2.5,
          shrinkToFit: true,
          color: "#2D6A4F",
          align: "center",
          rotation: 0,
        },
      ],
    };
  }

  const elements: DesignElement[] = template.schema_json.placeholders.map(
    (p) => ({
      id: p.id,
      type: p.type === "image" ? "logo" : "text",
      label: p.label,
      text: p.default_text,
      xPct: p.x_pct,
      yPct: p.y_pct,
      wPct: p.w_pct,
      hPct: p.h_pct,
      fontFamily: p.font_family,
      fontSize: p.max_font_size,
      minFontSize: p.min_font_size,
      maxFontSize: p.max_font_size,
      tracking: 0,
      minTracking: p.min_tracking,
      maxTracking: p.max_tracking,
      shrinkToFit: p.shrink_to_fit,
      color: p.color,
      align: p.align,
      rotation: p.rotation,
      csvColumn: inferCsvColumn(p.id, p.label),
    })
  );

  return {
    templateId: template.id,
    backgroundColor: template.background_color,
    accentColor: template.accent_color,
    showBleedGuides: true,
    elements,
  };
}

function inferCsvColumn(id: string, label: string): string | undefined {
  const hay = `${id} ${label}`.toLowerCase();
  if (hay.includes("number") || hay.includes("bib") || hay.includes("code"))
    return "number";
  if (hay.includes("name") || hay.includes("recipient") || hay.includes("athlete"))
    return "name";
  if (hay.includes("category") || hay.includes("wave") || hay.includes("award"))
    return "category";
  return undefined;
}

export interface BuildSvgOptions {
  product: Product;
  config: ProductConfiguration;
  design: DesignDocument;
  /** Optional CSV row overrides keyed by element.id or csv column */
  rowData?: Record<string, string>;
  columnMapping?: Record<string, string>;
  /** Include bleed margin + crop marks + slug line (true for print-ready & proofs) */
  includeBleedAndMarks?: boolean;
  /** Show safe-zone dashed boundary (for interactive preview / proof inspection) */
  showGuides?: boolean;
  /** Optional order metadata printed in bleed slug */
  slugLabel?: string;
}

/**
 * Resolves the active text for a design element, applying CSV variable-data merge
 * when a row is provided.
 */
export function resolveElementText(
  el: DesignElement,
  rowData?: Record<string, string>,
  columnMapping?: Record<string, string>
): string {
  if (!rowData) return el.text;
  const mappedCol = columnMapping?.[el.id] ?? el.csvColumn;
  if (mappedCol && rowData[mappedCol] !== undefined && rowData[mappedCol] !== "") {
    return String(rowData[mappedCol]);
  }
  // Direct fallback match by element id
  if (rowData[el.id] !== undefined && rowData[el.id] !== "") {
    return String(rowData[el.id]);
  }
  return el.text;
}

/**
 * Pure, deterministic SVG renderer used identically in browser proof previews
 * and server-side 300 DPI PNG / PDF generation (PRD §06, §07, §08).
 * Coordinates use PDF points (1 mm = 2.83464567 pt) so font sizes map 1:1 to physical mm.
 */
export function buildDesignSvg(options: BuildSvgOptions): string {
  const {
    product,
    config,
    design,
    rowData,
    columnMapping,
    includeBleedAndMarks = true,
    showGuides = false,
    slugLabel,
  } = options;

  const bleedMm = includeBleedAndMarks ? Number(product.bleed_mm) : 0;
  const trimW = config.widthMm * MM_TO_PT;
  const trimH = config.heightMm * MM_TO_PT;
  const bleedPt = bleedMm * MM_TO_PT;

  const totalW = trimW + bleedPt * 2;
  const totalH = trimH + bleedPt * 2;

  const safeBounds = getSafeZoneBoundsPct(product, config);
  const safeX = bleedPt + (safeBounds.minX / 100) * trimW;
  const safeY = bleedPt + (safeBounds.minY / 100) * trimH;
  const safeW = ((safeBounds.maxX - safeBounds.minX) / 100) * trimW;
  const safeH = ((safeBounds.maxY - safeBounds.minY) / 100) * trimH;

  const elementNodes = design.elements
    .map((el) => {
      const boxX = bleedPt + (el.xPct / 100) * trimW;
      const boxY = bleedPt + (el.yPct / 100) * trimH;
      const boxW = (el.wPct / 100) * trimW;
      const boxH = (el.hPct / 100) * trimH;
      const cx = boxX + boxW / 2;
      const cy = boxY + boxH / 2;

      const transformAttr =
        el.rotation !== 0 ? ` transform="rotate(${el.rotation} ${cx} ${cy})"` : "";

      if (el.type === "logo" && el.imageDataUrl) {
        return `<g${transformAttr}>
          <image href="${escapeXml(el.imageDataUrl)}" x="${boxX.toFixed(2)}" y="${boxY.toFixed(2)}" width="${boxW.toFixed(2)}" height="${boxH.toFixed(2)}" preserveAspectRatio="xMidYMid meet" />
        </g>`;
      }

      const resolvedText = resolveElementText(el, rowData, columnMapping);
      const fitted = fitTextToBox({
        text: resolvedText,
        boxWidthPt: boxW,
        boxHeightPt: boxH,
        fontFamily: el.fontFamily,
        minFontSize: el.minFontSize,
        maxFontSize: Math.min(el.maxFontSize, el.fontSize || el.maxFontSize),
        minTracking: el.minTracking,
        maxTracking: el.maxTracking,
        shrinkToFit: el.shrinkToFit,
      });

      const anchor =
        el.align === "left" ? "start" : el.align === "right" ? "end" : "middle";
      const textX =
        el.align === "left"
          ? boxX + 2
          : el.align === "right"
            ? boxX + boxW - 2
            : cx;

      const lineHeight = fitted.fontSizePt * 1.15;
      const totalTextH = fitted.lines.length * lineHeight;
      const firstBaselineY =
        boxY + (boxH - totalTextH) / 2 + fitted.fontSizePt * 0.86;

      const tspans = fitted.lines
        .map((line, idx) => {
          const y = firstBaselineY + idx * lineHeight;
          return `<tspan x="${textX.toFixed(2)}" y="${y.toFixed(2)}">${escapeXml(line)}</tspan>`;
        })
        .join("");

      return `<g${transformAttr}>
        <text font-family="${escapeXml(el.fontFamily)}, sans-serif" font-size="${fitted.fontSizePt}" font-weight="700" letter-spacing="${fitted.trackingPx}px" fill="${escapeXml(el.color)}" text-anchor="${anchor}">${tspans}</text>
      </g>`;
    })
    .join("\n");

  // Accent structural bar matching boutique-industrial aesthetic
  const accentStripe = `<rect x="0" y="0" width="${totalW.toFixed(2)}" height="${(bleedPt + 3.5 * MM_TO_PT).toFixed(2)}" fill="${escapeXml(design.accentColor)}" opacity="0.92" />`;

  // Precision division marks (e.g., MTB zip-tie punches or bib corner eyelets)
  const divisionHardwareMarks =
    product.slug === "tyvek-race-bibs"
      ? [
          [bleedPt + 6 * MM_TO_PT, bleedPt + 6 * MM_TO_PT],
          [bleedPt + trimW - 6 * MM_TO_PT, bleedPt + 6 * MM_TO_PT],
          [bleedPt + 6 * MM_TO_PT, bleedPt + trimH - 6 * MM_TO_PT],
          [bleedPt + trimW - 6 * MM_TO_PT, bleedPt + trimH - 6 * MM_TO_PT],
        ]
          .map(
            ([hx, hy]) =>
              `<circle cx="${hx.toFixed(2)}" cy="${hy.toFixed(2)}" r="${(2.2 * MM_TO_PT).toFixed(2)}" fill="none" stroke="#9A9A95" stroke-width="0.6" stroke-dasharray="1.5,1.5" />`
          )
          .join("")
      : product.slug === "mtb-enduro-plate"
        ? [0.22, 0.5, 0.78]
            .map(
              (ratio) =>
                `<rect x="${(bleedPt + trimW * ratio - 3 * MM_TO_PT).toFixed(2)}" y="${(bleedPt + 5 * MM_TO_PT).toFixed(2)}" width="${(6 * MM_TO_PT).toFixed(2)}" height="${(2.2 * MM_TO_PT).toFixed(2)}" rx="1.5" fill="none" stroke="#8C8C87" stroke-width="0.7" />`
            )
            .join("")
        : "";

  // Printer crop marks in bleed margin
  const cropLen = Math.max(4, bleedPt * 0.75);
  const cropMarks = includeBleedAndMarks
    ? `<g stroke="#111315" stroke-width="0.5">
        <line x1="${bleedPt.toFixed(2)}" y1="0" x2="${bleedPt.toFixed(2)}" y2="${cropLen.toFixed(2)}" />
        <line x1="0" y1="${bleedPt.toFixed(2)}" x2="${cropLen.toFixed(2)}" y2="${bleedPt.toFixed(2)}" />
        <line x1="${(bleedPt + trimW).toFixed(2)}" y1="0" x2="${(bleedPt + trimW).toFixed(2)}" y2="${cropLen.toFixed(2)}" />
        <line x1="${(totalW - cropLen).toFixed(2)}" y1="${bleedPt.toFixed(2)}" x2="${totalW.toFixed(2)}" y2="${bleedPt.toFixed(2)}" />
        <line x1="${bleedPt.toFixed(2)}" y1="${(totalH - cropLen).toFixed(2)}" x2="${bleedPt.toFixed(2)}" y2="${totalH.toFixed(2)}" />
        <line x1="0" y1="${(bleedPt + trimH).toFixed(2)}" x2="${cropLen.toFixed(2)}" y2="${(bleedPt + trimH).toFixed(2)}" />
        <line x1="${(bleedPt + trimW).toFixed(2)}" y1="${(totalH - cropLen).toFixed(2)}" x2="${(bleedPt + trimW).toFixed(2)}" y2="${totalH.toFixed(2)}" />
        <line x1="${(totalW - cropLen).toFixed(2)}" y1="${(bleedPt + trimH).toFixed(2)}" x2="${totalW.toFixed(2)}" y2="${(bleedPt + trimH).toFixed(2)}" />
      </g>`
    : "";

  const guidesLayer = showGuides
    ? `<g pointer-events="none">
        <rect x="${bleedPt.toFixed(2)}" y="${bleedPt.toFixed(2)}" width="${trimW.toFixed(2)}" height="${trimH.toFixed(2)}" fill="none" stroke="#B97A3D" stroke-width="0.75" stroke-dasharray="3,2" />
        <rect x="${safeX.toFixed(2)}" y="${safeY.toFixed(2)}" width="${safeW.toFixed(2)}" height="${safeH.toFixed(2)}" fill="none" stroke="#2D6A4F" stroke-width="0.75" stroke-dasharray="2,2" />
      </g>`
    : "";

  const slugText =
    includeBleedAndMarks && slugLabel
      ? `<text x="${(bleedPt + 2).toFixed(2)}" y="${(totalH - 1.5).toFixed(2)}" font-family="JetBrains Mono, monospace" font-size="4.5" fill="#666660">${escapeXml(slugLabel)}</text>`
      : "";

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalW.toFixed(2)} ${totalH.toFixed(2)}" width="${totalW.toFixed(2)}" height="${totalH.toFixed(2)}">
  <rect x="0" y="0" width="${totalW.toFixed(2)}" height="${totalH.toFixed(2)}" fill="${escapeXml(design.backgroundColor)}" />
  ${accentStripe}
  ${divisionHardwareMarks}
  ${elementNodes}
  ${guidesLayer}
  ${cropMarks}
  ${slugText}
</svg>`;
}

/**
 * Helper to apply CSV mapping and generate preview SVG for a specific row index.
 */
export function buildCsvRowPreviewSvg(params: {
  product: Product;
  config: ProductConfiguration;
  design: DesignDocument;
  csvData: CsvMergePayload;
  rowIndex: number;
  showGuides?: boolean;
}): string {
  const row = params.csvData.rows[params.rowIndex] ?? params.csvData.rows[0];
  return buildDesignSvg({
    product: params.product,
    config: params.config,
    design: params.design,
    rowData: row,
    columnMapping: params.csvData.columnMapping,
    includeBleedAndMarks: true,
    showGuides: params.showGuides ?? true,
    slugLabel: `ROW ${String(params.rowIndex + 1).padStart(3, "0")} · ${params.config.widthMm}x${params.config.heightMm}mm`,
  });
}
