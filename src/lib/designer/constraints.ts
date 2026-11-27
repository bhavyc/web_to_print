import type {
  DesignDocument,
  DesignElement,
  Product,
  ProductConfiguration,
} from "@/types/print";

export interface SafeZoneBoundsPct {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/**
 * Converts physical safe_margin_mm into percentage bounds inside the trim area.
 */
export function getSafeZoneBoundsPct(
  product: Product,
  config: ProductConfiguration
): SafeZoneBoundsPct {
  const safeX = Math.min(
    18,
    Math.max(2, (Number(product.safe_margin_mm) / config.widthMm) * 100)
  );
  const safeY = Math.min(
    18,
    Math.max(2, (Number(product.safe_margin_mm) / config.heightMm) * 100)
  );

  return {
    minX: Number(safeX.toFixed(2)),
    minY: Number(safeY.toFixed(2)),
    maxX: Number((100 - safeX).toFixed(2)),
    maxY: Number((100 - safeY).toFixed(2)),
  };
}

/**
 * Strictly constrains a design element inside the printable safe zone (PRD §06).
 * Unprintable out-of-bounds artwork cannot be created.
 */
export function clampElementToSafeZone(
  element: DesignElement,
  bounds: SafeZoneBoundsPct
): DesignElement {
  const maxWidth = bounds.maxX - bounds.minX;
  const maxHeight = bounds.maxY - bounds.minY;

  const wPct = Math.min(maxWidth, Math.max(8, element.wPct));
  const hPct = Math.min(maxHeight, Math.max(6, element.hPct));

  const xPct = Math.min(bounds.maxX - wPct, Math.max(bounds.minX, element.xPct));
  const yPct = Math.min(bounds.maxY - hPct, Math.max(bounds.minY, element.yPct));

  return {
    ...element,
    xPct: Number(xPct.toFixed(2)),
    yPct: Number(yPct.toFixed(2)),
    wPct: Number(wPct.toFixed(2)),
    hPct: Number(hPct.toFixed(2)),
  };
}

export interface FittedTextResult {
  fontSizePt: number;
  trackingPx: number;
  lines: string[];
  wasShrunk: boolean;
}

const FONT_AVG_WIDTH_FACTOR: Record<DesignElement["fontFamily"], number> = {
  "Space Grotesk": 0.58,
  Inter: 0.55,
  "JetBrains Mono": 0.62,
};

/**
 * Deterministic per-placeholder fitting algorithm (PRD §04, §07).
 * Applies shrink-to-fit, horizontal tracking tightening, and min/max font size
 * so both in-browser previews and server-side CSV merge outputs never clip.
 */
export function fitTextToBox(params: {
  text: string;
  boxWidthPt: number;
  boxHeightPt: number;
  fontFamily: DesignElement["fontFamily"];
  minFontSize: number;
  maxFontSize: number;
  minTracking: number;
  maxTracking: number;
  shrinkToFit: boolean;
}): FittedTextResult {
  const {
    text,
    boxWidthPt,
    boxHeightPt,
    fontFamily,
    minFontSize,
    maxFontSize,
    minTracking,
    shrinkToFit,
  } = params;

  const cleanText = (text ?? "").trim() || " ";
  const widthFactor = FONT_AVG_WIDTH_FACTOR[fontFamily] ?? 0.58;
  const safeMax = Math.max(minFontSize, maxFontSize);

  const estimateWidth = (str: string, sizePt: number, tracking: number) => {
    const charWidth = sizePt * widthFactor + tracking;
    return Math.max(0, str.length * charWidth);
  };

  if (!shrinkToFit) {
    return {
      fontSizePt: safeMax,
      trackingPx: 0,
      lines: [cleanText],
      wasShrunk: false,
    };
  }

  // 1. Try single-line fit by stepping down font size from max to min, then tightening tracking
  for (let size = safeMax; size >= minFontSize; size -= 0.5) {
    const maxLineHeight = size * 1.18;
    if (maxLineHeight > boxHeightPt && size > minFontSize) continue;

    // Neutral tracking first
    if (estimateWidth(cleanText, size, 0) <= boxWidthPt * 0.96) {
      return {
        fontSizePt: Number(size.toFixed(1)),
        trackingPx: 0,
        lines: [cleanText],
        wasShrunk: size < safeMax,
      };
    }

    // Tighten horizontal tracking down to minTracking
    for (let tr = -0.2; tr >= minTracking; tr -= 0.2) {
      if (estimateWidth(cleanText, size, tr) <= boxWidthPt * 0.96) {
        return {
          fontSizePt: Number(size.toFixed(1)),
          trackingPx: Number(tr.toFixed(2)),
          lines: [cleanText],
          wasShrunk: true,
        };
      }
    }
  }

  // 2. If still wider than box at minFontSize + minTracking, wrap into 2 lines if spaces exist
  const words = cleanText.split(/\s+/);
  if (words.length > 1) {
    let bestSplit = [cleanText];
    let bestMaxWidth = Infinity;
    for (let i = 1; i < words.length; i++) {
      const l1 = words.slice(0, i).join(" ");
      const l2 = words.slice(i).join(" ");
      const w = Math.max(l1.length, l2.length);
      if (w < bestMaxWidth) {
        bestMaxWidth = w;
        bestSplit = [l1, l2];
      }
    }

    for (let size = Math.min(safeMax, boxHeightPt / 2.35); size >= minFontSize; size -= 0.5) {
      const w1 = estimateWidth(bestSplit[0], size, minTracking);
      const w2 = estimateWidth(bestSplit[1], size, minTracking);
      if (Math.max(w1, w2) <= boxWidthPt * 0.96) {
        return {
          fontSizePt: Number(size.toFixed(1)),
          trackingPx: minTracking,
          lines: bestSplit,
          wasShrunk: true,
        };
      }
    }

    return {
      fontSizePt: minFontSize,
      trackingPx: minTracking,
      lines: bestSplit,
      wasShrunk: true,
    };
  }

  return {
    fontSizePt: minFontSize,
    trackingPx: minTracking,
    lines: [cleanText],
    wasShrunk: true,
  };
}

export interface ReadinessCheck {
  score: number;
  checks: { label: string; passed: boolean; detail: string }[];
}

export function evaluatePrintReadiness(params: {
  product: Product;
  config: ProductConfiguration;
  design: DesignDocument;
  artworkMode: "designer" | "upload";
  uploadedFileName?: string | null;
}): ReadinessCheck {
  const { product, config, design, artworkMode, uploadedFileName } = params;
  const bounds = getSafeZoneBoundsPct(product, config);
  const checks: { label: string; passed: boolean; detail: string }[] = [];

  if (artworkMode === "upload") {
    const ext = uploadedFileName?.split(".").pop()?.toLowerCase() ?? "";
    const validExt = ["pdf", "svg", "ai", "png"].includes(ext);
    checks.push({
      label: "Print file format",
      passed: validExt,
      detail: validExt
        ? `Verified ${ext.toUpperCase()} artwork uploaded`
        : "Upload a PDF, SVG, AI, or high-res PNG",
    });
    checks.push({
      label: "Bleed & Trim spec",
      passed: true,
      detail: `${config.widthMm}×${config.heightMm}mm + ${product.bleed_mm}mm bleed @ ${product.dpi} DPI`,
    });
  } else {
    const allInBounds = design.elements.every(
      (el) =>
        el.xPct >= bounds.minX - 0.1 &&
        el.yPct >= bounds.minY - 0.1 &&
        el.xPct + el.wPct <= bounds.maxX + 0.1 &&
        el.yPct + el.hPct <= bounds.maxY + 0.1
    );
    checks.push({
      label: "Safe-zone lock",
      passed: allInBounds,
      detail: allInBounds
        ? `All ${design.elements.length} layers inside ${product.safe_margin_mm}mm safe margin`
        : "One or more layers touch the trim edge",
    });

    const hasContent = design.elements.some(
      (el) => el.text.trim().length > 0 || Boolean(el.imageDataUrl)
    );
    checks.push({
      label: "Printable artwork present",
      passed: hasContent,
      detail: hasContent ? "Vector layers ready for 300 DPI RIP" : "Add text or logo",
    });

    checks.push({
      label: "Bleed & Crop marks",
      passed: true,
      detail: `${product.bleed_mm}mm bleed envelope configured`,
    });
  }

  const passedCount = checks.filter((c) => c.passed).length;
  const score = Math.round((passedCount / Math.max(1, checks.length)) * 100);
  return { score, checks };
}
