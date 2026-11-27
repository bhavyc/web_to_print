import type {
  PricingBreakdown,
  Product,
  ProductConfiguration,
} from "@/types/print";

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function round4(n: number): number {
  return Math.round((n + Number.EPSILON) * 10000) / 10000;
}

/**
 * Clamps dimensions cleanly to the product's parametric bounds,
 * honoring orientation when min/max ranges allow it.
 */
export function normalizeConfiguration(
  product: Product,
  raw: Partial<ProductConfiguration>
): ProductConfiguration {
  const orientation =
    raw.orientation && product.supported_orientations.includes(raw.orientation)
      ? raw.orientation
      : product.supported_orientations[0] || "landscape";

  const requestedW = Number(raw.widthMm ?? product.default_width_mm);
  const requestedH = Number(raw.heightMm ?? product.default_height_mm);

  const widthMm = Math.min(
    product.max_width_mm,
    Math.max(product.min_width_mm, Math.round(requestedW))
  );
  const heightMm = Math.min(
    product.max_height_mm,
    Math.max(product.min_height_mm, Math.round(requestedH))
  );

  const material =
    product.materials.find((m) => m.id === raw.materialId) ??
    product.materials[0];
  const finish =
    product.finishes.find((f) => f.id === raw.finishId) ?? product.finishes[0];

  const quantity = Math.max(
    1,
    Math.min(100000, Math.round(Number(raw.quantity ?? product.quantity_presets[0] ?? 50)))
  );

  return {
    widthMm,
    heightMm,
    orientation,
    materialId: material?.id ?? "default",
    finishId: finish?.id ?? "default",
    quantity,
  };
}

/**
 * Parameter-driven live pricing engine (PRD §02, §04, §05).
 * Computes dynamic per-unit price from area, material multiplier, finish,
 * automatic volume discount tier, setup fee, and VAT-inclusive totals.
 */
export function calculatePrice(
  product: Product,
  rawConfig: Partial<ProductConfiguration>
): PricingBreakdown {
  const config = normalizeConfiguration(product, rawConfig);
  const material =
    product.materials.find((m) => m.id === config.materialId) ??
    product.materials[0];
  const finish =
    product.finishes.find((f) => f.id === config.finishId) ?? product.finishes[0];

  const areaSqCm = round2((config.widthMm * config.heightMm) / 100);
  const materialMultiplier = material?.multiplier ?? 1;
  const finishPerUnit = finish?.extra_per_unit ?? 0;
  const setupFee = round2(
    Number(product.base_setup_fee) + (finish?.setup_extra ?? 0)
  );

  const rawAreaUnitCost =
    areaSqCm * Number(product.rate_per_sq_cm) * materialMultiplier;
  const baseUnitCost = round4(
    Math.max(Number(product.min_unit_price), rawAreaUnitCost)
  );

  // Sort tiers descending to pick highest unlocked volume discount
  const sortedTiers = [...product.volume_tiers].sort(
    (a, b) => b.min_qty - a.min_qty
  );
  const matchedTier = sortedTiers.find((t) => config.quantity >= t.min_qty);
  const discountPct = matchedTier ? matchedTier.discount_pct : 0;

  const ascendingTiers = [...product.volume_tiers].sort(
    (a, b) => a.min_qty - b.min_qty
  );
  const upcomingTier = ascendingTiers.find(
    (t) => t.min_qty > config.quantity && t.discount_pct > discountPct
  );

  const unitPriceBeforeDiscount = round4(baseUnitCost + finishPerUnit);
  const discountedRunUnit = unitPriceBeforeDiscount * (1 - discountPct / 100);

  const subtotalExVat = round2(setupFee + discountedRunUnit * config.quantity);
  const unitPriceExVat = round4(subtotalExVat / config.quantity);
  const vatRate = Number(product.vat_rate ?? 0.2);
  const vatAmount = round2(subtotalExVat * vatRate);
  const totalIncVat = round2(subtotalExVat + vatAmount);
  const unitPriceIncVat = round2(totalIncVat / config.quantity);

  return {
    areaSqCm,
    materialMultiplier,
    baseUnitCost,
    finishPerUnit,
    setupFee,
    discountPct,
    unitPriceBeforeDiscount,
    unitPriceExVat,
    subtotalExVat,
    vatRate,
    vatAmount,
    totalIncVat,
    unitPriceIncVat,
    nextTier: upcomingTier
      ? {
          minQty: upcomingTier.min_qty,
          discountPct: upcomingTier.discount_pct,
          unitsNeeded: upcomingTier.min_qty - config.quantity,
        }
      : null,
  };
}

/**
 * Generates a Xero Accounting API v2 compatible Invoice payload (PRD §05, §14).
 */
export function buildXeroInvoicePayload(params: {
  orderNumber: string;
  customerEmail: string;
  customerName: string;
  product: Product;
  config: ProductConfiguration;
  pricing: PricingBreakdown;
  issuedAtIso?: string;
}) {
  const {
    orderNumber,
    customerEmail,
    customerName,
    product,
    config,
    pricing,
    issuedAtIso = new Date().toISOString().slice(0, 10),
  } = params;

  const materialName =
    product.materials.find((m) => m.id === config.materialId)?.name ??
    config.materialId;
  const finishName =
    product.finishes.find((f) => f.id === config.finishId)?.name ??
    config.finishId;

  return {
    Type: "ACCREC",
    InvoiceNumber: orderNumber,
    Reference: `${product.slug} (${config.widthMm}x${config.heightMm}mm)`,
    Status: "AUTHORISED",
    Date: issuedAtIso,
    DueDate: issuedAtIso,
    CurrencyCode: "GBP",
    LineAmountTypes: "Exclusive",
    Contact: {
      Name: customerName || customerEmail,
      EmailAddress: customerEmail,
    },
    LineItems: [
      {
        Description: `${product.name} — ${config.widthMm}×${config.heightMm}mm (${config.orientation}), ${materialName}, ${finishName}`,
        Quantity: config.quantity,
        UnitAmount: Number(
          (
            (pricing.subtotalExVat - pricing.setupFee) /
            config.quantity
          ).toFixed(4)
        ),
        DiscountRate: pricing.discountPct,
        AccountCode: product.xero_account_code || "200",
        TaxType: "OUTPUT2",
      },
      {
        Description: `Pre-press & Plate Setup Fee (${product.name})`,
        Quantity: 1,
        UnitAmount: pricing.setupFee,
        AccountCode: product.xero_account_code || "200",
        TaxType: "OUTPUT2",
      },
    ],
    SubTotal: pricing.subtotalExVat,
    TotalTax: pricing.vatAmount,
    Total: pricing.totalIncVat,
  };
}

export function formatGBP(amount: number): string {
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}
