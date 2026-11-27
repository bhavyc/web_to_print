export type UserRole = "visitor" | "customer" | "admin";

export type PipelineStatus =
  | "QUOTE"
  | "ORDER"
  | "ARTWORK"
  | "PROOF"
  | "PRODUCTION"
  | "COMPLETED";

export const PIPELINE_STAGES: PipelineStatus[] = [
  "QUOTE",
  "ORDER",
  "ARTWORK",
  "PROOF",
  "PRODUCTION",
  "COMPLETED",
];

export type ProofStatus =
  | "pending_review"
  | "approved"
  | "changes_requested"
  | "superseded";

export type Orientation = "landscape" | "portrait";

export interface MaterialOption {
  id: string;
  name: string;
  description: string;
  multiplier: number;
}

export interface FinishOption {
  id: string;
  name: string;
  extra_per_unit: number;
  setup_extra: number;
}

export interface VolumeTier {
  min_qty: number;
  discount_pct: number;
}

export interface Division {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  description: string;
  accent_color: string;
  badge_code: string;
  sort_order: number;
  is_active: boolean;
}

export interface Product {
  id: string;
  division_id: string;
  slug: string;
  name: string;
  summary: string;
  base_setup_fee: number;
  rate_per_sq_cm: number;
  min_unit_price: number;
  min_width_mm: number;
  max_width_mm: number;
  min_height_mm: number;
  max_height_mm: number;
  default_width_mm: number;
  default_height_mm: number;
  bleed_mm: number;
  safe_margin_mm: number;
  dpi: number;
  supported_orientations: Orientation[];
  materials: MaterialOption[];
  finishes: FinishOption[];
  quantity_presets: number[];
  volume_tiers: VolumeTier[];
  supports_csv_merge: boolean;
  vat_rate: number;
  xero_account_code: string;
  is_active: boolean;
}

export interface PlaceholderRule {
  id: string;
  label: string;
  type: "text" | "image";
  x_pct: number;
  y_pct: number;
  w_pct: number;
  h_pct: number;
  default_text: string;
  font_family: "Space Grotesk" | "Inter" | "JetBrains Mono";
  min_font_size: number;
  max_font_size: number;
  min_tracking: number;
  max_tracking: number;
  shrink_to_fit: boolean;
  color: string;
  align: "left" | "center" | "right";
  rotation: number;
}

export interface ProductTemplate {
  id: string;
  product_id: string;
  name: string;
  category: string;
  background_color: string;
  accent_color: string;
  schema_json: {
    placeholders: PlaceholderRule[];
  };
  is_active: boolean;
}

export interface GalleryItem {
  id: string;
  division_id: string;
  product_id: string | null;
  title: string;
  client_label: string;
  specs_summary: string;
  material_name: string;
  dimensions_mm: string;
  preview_config: {
    bg: string;
    fg: string;
    accent: string;
    code: string;
    headline: string;
  };
  featured: boolean;
}

export interface ProductConfiguration {
  widthMm: number;
  heightMm: number;
  orientation: Orientation;
  materialId: string;
  finishId: string;
  quantity: number;
}

export interface PricingBreakdown {
  areaSqCm: number;
  materialMultiplier: number;
  baseUnitCost: number;
  finishPerUnit: number;
  setupFee: number;
  discountPct: number;
  unitPriceBeforeDiscount: number;
  unitPriceExVat: number;
  subtotalExVat: number;
  vatRate: number;
  vatAmount: number;
  totalIncVat: number;
  unitPriceIncVat: number;
  nextTier?: {
    minQty: number;
    discountPct: number;
    unitsNeeded: number;
  } | null;
}

export interface DesignElement {
  id: string;
  type: "text" | "logo" | "badge";
  label: string;
  text: string;
  imageDataUrl?: string;
  /** Coordinates in percentage (0-100) relative to the trim area */
  xPct: number;
  yPct: number;
  wPct: number;
  hPct: number;
  fontFamily: "Space Grotesk" | "Inter" | "JetBrains Mono";
  fontSize: number;
  minFontSize: number;
  maxFontSize: number;
  tracking: number;
  minTracking: number;
  maxTracking: number;
  shrinkToFit: boolean;
  color: string;
  align: "left" | "center" | "right";
  rotation: number;
  /** Optional CSV column key to bind during variable-data merge */
  csvColumn?: string;
}

export interface DesignDocument {
  templateId: string | null;
  backgroundColor: string;
  accentColor: string;
  showBleedGuides: boolean;
  elements: DesignElement[];
}

export interface CsvMergePayload {
  headers: string[];
  rows: Record<string, string>[];
  columnMapping: Record<string, string>; // elementId -> csvHeader
}
