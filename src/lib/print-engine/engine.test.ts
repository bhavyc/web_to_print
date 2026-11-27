import { describe, expect, it } from "vitest";
import { FALLBACK_PRODUCTS, FALLBACK_TEMPLATES } from "@/data/catalog-fallback";
import { buildXeroInvoicePayload, calculatePrice } from "@/lib/pricing/engine";
import {
  clampElementToSafeZone,
  fitTextToBox,
  getSafeZoneBoundsPct,
} from "@/lib/designer/constraints";
import { templateToDesignDocument } from "@/lib/designer/svg-builder";
import {
  formatOutputDirectoryName,
  generateProductionPackage,
} from "@/lib/print-engine/generator";

describe("Pricing Engine & Volume Discounts", () => {
  const labelsProduct = FALLBACK_PRODUCTS[0];

  it("computes instant per-unit pricing and applies volume discount floor", () => {
    const base = calculatePrice(labelsProduct, {
      widthMm: 90,
      heightMm: 60,
      materialId: "matte-vinyl",
      finishId: "kiss-cut",
      quantity: 50,
    });
    const bulk = calculatePrice(labelsProduct, {
      widthMm: 90,
      heightMm: 60,
      materialId: "matte-vinyl",
      finishId: "kiss-cut",
      quantity: 500,
    });

    expect(base.discountPct).toBe(0);
    expect(bulk.discountPct).toBe(35);
    expect(bulk.unitPriceExVat).toBeLessThan(base.unitPriceExVat);
    expect(bulk.totalIncVat).toBeCloseTo(
      bulk.subtotalExVat + bulk.vatAmount,
      2
    );
    expect(base.nextTier?.minQty).toBe(100);
  });

  it("builds a Xero-ready ACCREC invoice payload", () => {
    const config = {
      widthMm: 90,
      heightMm: 60,
      orientation: "landscape" as const,
      materialId: "matte-vinyl",
      finishId: "kiss-cut",
      quantity: 100,
    };
    const pricing = calculatePrice(labelsProduct, config);
    const xero = buildXeroInvoicePayload({
      orderNumber: "DH-2026-1001",
      customerEmail: "buyer@example.com",
      customerName: "Ada Lovelace",
      product: labelsProduct,
      config,
      pricing,
    });

    expect(xero.Type).toBe("ACCREC");
    expect(xero.LineItems).toHaveLength(2);
    expect(xero.Total).toBe(pricing.totalIncVat);
    expect(xero.LineItems[0].AccountCode).toBe(labelsProduct.xero_account_code);
  });
});

describe("Designer Constraints & Per-Placeholder Fitting", () => {
  const bibProduct = FALLBACK_PRODUCTS[1];

  it("clamps out-of-bounds elements strictly inside safe zone", () => {
    const bounds = getSafeZoneBoundsPct(bibProduct, {
      widthMm: 210,
      heightMm: 150,
      orientation: "landscape",
      materialId: "tyvek-105",
      finishId: "corner-holes",
      quantity: 100,
    });

    const clamped = clampElementToSafeZone(
      {
        id: "test",
        type: "text",
        label: "Test",
        text: "OUT OF BOUNDS",
        xPct: -15,
        yPct: 95,
        wPct: 60,
        hPct: 20,
        fontFamily: "Space Grotesk",
        fontSize: 20,
        minFontSize: 8,
        maxFontSize: 24,
        tracking: 0,
        minTracking: -1,
        maxTracking: 2,
        shrinkToFit: true,
        color: "#111315",
        align: "center",
        rotation: 0,
      },
      bounds
    );

    expect(clamped.xPct).toBeGreaterThanOrEqual(bounds.minX);
    expect(clamped.yPct + clamped.hPct).toBeLessThanOrEqual(bounds.maxY + 0.01);
  });

  it("shrinks long names and tightens tracking within min/max bounds", () => {
    const shortFit = fitTextToBox({
      text: "ANA LI",
      boxWidthPt: 180,
      boxHeightPt: 36,
      fontFamily: "Space Grotesk",
      minFontSize: 9,
      maxFontSize: 24,
      minTracking: -1.5,
      maxTracking: 1.5,
      shrinkToFit: true,
    });

    const longFit = fitTextToBox({
      text: "ALEXANDER VANDERBILT-MONTGOMERY III",
      boxWidthPt: 180,
      boxHeightPt: 36,
      fontFamily: "Space Grotesk",
      minFontSize: 9,
      maxFontSize: 24,
      minTracking: -1.5,
      maxTracking: 1.5,
      shrinkToFit: true,
    });

    expect(shortFit.fontSizePt).toBe(24);
    expect(longFit.wasShrunk).toBe(true);
    expect(longFit.fontSizePt).toBeLessThan(shortFit.fontSizePt);
    expect(longFit.fontSizePt).toBeGreaterThanOrEqual(9);
  });
});

describe("Server-Side Print-File & CSV Variable-Data Engine", () => {
  it("generates OrderID_ProductType_Date_Output package with per-row PDF/PNG + batch PDF + ZIP", async () => {
    const bibProduct = FALLBACK_PRODUCTS[1];
    const template = FALLBACK_TEMPLATES.find(
      (t) => t.product_id === bibProduct.id
    );
    const design = templateToDesignDocument(template, bibProduct);
    const config = {
      widthMm: 210,
      heightMm: 150,
      orientation: "landscape" as const,
      materialId: "tyvek-105",
      finishId: "corner-holes",
      quantity: 100,
    };

    const folderName = formatOutputDirectoryName(
      "DH-2026-1001",
      bibProduct.slug,
      new Date("2026-11-27T10:00:00Z")
    );
    expect(folderName).toBe("DH-2026-1001_TyvekRaceBibs_20261127_Output");

    const pkg = await generateProductionPackage({
      orderNumber: "DH-2026-1001",
      product: bibProduct,
      config,
      design,
      csvData: {
        headers: ["number", "name", "category"],
        rows: [
          { number: "101", name: "MAYA PATEL", category: "OPEN W" },
          {
            number: "102",
            name: "CHRISTOPHER BARTHOLOMEW-JONES",
            category: "MASTERS",
          },
        ],
        columnMapping: {
          bib_number: "number",
          athlete_name: "name",
          category: "category",
        },
      },
    });

    // 2 rows * (1 PNG + 1 PDF) + 1 Combined Batch PDF + 1 manifest.json = 6 files
    expect(pkg.files).toHaveLength(6);
    expect(pkg.zipBuffer.length).toBeGreaterThan(5000);
    expect(pkg.files.some((f) => f.fileName.includes("CombinedBatch_2rows.pdf"))).toBe(true);
  });
});
