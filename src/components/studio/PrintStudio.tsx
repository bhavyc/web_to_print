"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import Papa from "papaparse";
import { useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  BookmarkCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Eye,
  FileSpreadsheet,
  ImagePlus,
  Lock,
  Plus,
  RotateCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Type,
  Upload,
} from "lucide-react";
import {
  clampElementToSafeZone,
  evaluatePrintReadiness,
  fitTextToBox,
  getSafeZoneBoundsPct,
} from "@/lib/designer/constraints";
import {
  buildCsvRowPreviewSvg,
  buildDesignSvg,
  resolveElementText,
  templateToDesignDocument,
} from "@/lib/designer/svg-builder";
import {
  calculatePrice,
  formatGBP,
  normalizeConfiguration,
} from "@/lib/pricing/engine";
import type {
  CsvMergePayload,
  DesignDocument,
  DesignElement,
  Division,
  Orientation,
  Product,
  ProductTemplate,
} from "@/types/print";

const MM_TO_PT = 72 / 25.4;

const SAMPLE_CSV_ROWS: Record<string, Record<string, string>[]> = {
  "tyvek-race-bibs": [
    { number: "1001", name: "ELENA ROSTOVA", category: "ELITE W" },
    { number: "1002", name: "ALEXANDER VANDERBILT-SCHMIDT", category: "PRO MEN" },
    { number: "1003", name: "MAYA PATEL", category: "OPEN W" },
    { number: "1004", name: "LIAM O'CONNOR", category: "MASTERS 40+" },
    { number: "1005", name: "SOPHIA CHEN-WILLIAMS", category: "U23 ELITE" },
  ],
  "mtb-enduro-plate": [
    { number: "217", name: "MARCUS VANCE · PRO MEN", category: "ENDURO PRO" },
    { number: "218", name: "CHLOE HARGREAVES-SMITH", category: "ELITE WOMEN" },
    { number: "219", name: "TOBIAS MULLER", category: "E-MTB OPEN" },
    { number: "220", name: "NOAH KERRIGAN", category: "JUNIOR U19" },
  ],
  default: [
    { number: "01", name: "SOPHIA CHEN", category: "1ST PLACE · ELITE" },
    { number: "02", name: "SEBASTIAN MONTGOMERY-WARD", category: "2ND PLACE · PRO" },
    { number: "03", name: "AMARA OKAFOR", category: "3RD PLACE · OPEN" },
  ],
};

interface InitialQuerySpec {
  w?: number;
  h?: number;
  o?: Orientation;
  m?: string;
  f?: string;
  q?: number;
}

export function PrintStudio({
  divisions,
  products,
  templates,
  initialProduct,
  initialQuery,
  initialDesign,
  initialDesignTitle,
  isAuthenticated,
  userEmail,
  stripeEnabled,
}: {
  divisions: Division[];
  products: Product[];
  templates: ProductTemplate[];
  initialProduct: Product;
  initialQuery: InitialQuerySpec;
  initialDesign?: DesignDocument | null;
  initialDesignTitle?: string | null;
  isAuthenticated: boolean;
  userEmail: string | null;
  stripeEnabled: boolean;
}) {
  const router = useRouter();
  const product = initialProduct;
  const division = divisions.find((d) => d.id === product.division_id);
  const productTemplates = templates.filter((t) => t.product_id === product.id);

  // Configuration State
  const [widthMm, setWidthMm] = useState(
    initialQuery.w ?? product.default_width_mm
  );
  const [heightMm, setHeightMm] = useState(
    initialQuery.h ?? product.default_height_mm
  );
  const [orientation, setOrientation] = useState<Orientation>(
    initialQuery.o ?? product.supported_orientations[0] ?? "landscape"
  );
  const [materialId, setMaterialId] = useState(
    initialQuery.m ?? product.materials[0]?.id ?? ""
  );
  const [finishId, setFinishId] = useState(
    initialQuery.f ?? product.finishes[0]?.id ?? ""
  );
  const [quantity, setQuantity] = useState(
    initialQuery.q ?? product.quantity_presets[1] ?? product.quantity_presets[0] ?? 50
  );

  const config = useMemo(
    () =>
      normalizeConfiguration(product, {
        widthMm,
        heightMm,
        orientation,
        materialId,
        finishId,
        quantity,
      }),
    [product, widthMm, heightMm, orientation, materialId, finishId, quantity]
  );

  const pricing = useMemo(
    () => calculatePrice(product, config),
    [product, config]
  );

  const safeBounds = useMemo(
    () => getSafeZoneBoundsPct(product, config),
    [product, config]
  );

  // Designer State
  const [artworkMode, setArtworkMode] = useState<"designer" | "upload">("designer");
  const [design, setDesign] = useState<DesignDocument>(() =>
    initialDesign ?? templateToDesignDocument(productTemplates[0], product)
  );
  const [selectedElementId, setSelectedElementId] = useState<string | null>(
    () =>
      initialDesign?.elements?.[0]?.id ??
      productTemplates[0]?.schema_json.placeholders[0]?.id ??
      "headline"
  );
  const [showGuides, setShowGuides] = useState(true);
  const [boundaryHit, setBoundaryHit] = useState(false);

  // Upload Path State
  const [uploadedFile, setUploadedFile] = useState<{
    path: string;
    fileName: string;
    sizeBytes: number;
    format: string;
  } | null>(null);
  const [uploadingFile, setUploadingFile] = useState(false);

  // CSV Variable-Data State
  const [csvData, setCsvData] = useState<CsvMergePayload | null>(null);
  const [previewRowIdx, setPreviewRowIdx] = useState(0);

  // Save / Checkout State
  const [designTitle, setDesignTitle] = useState(
    initialDesignTitle || `${product.name} Custom Spec`
  );
  const [savingDesign, setSavingDesign] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [paymentMode, setPaymentMode] = useState<"demo_card" | "stripe">(
    stripeEnabled ? "stripe" : "demo_card"
  );
  const [shippingLine1, setShippingLine1] = useState("14 Foundry Lane");
  const [shippingCity, setShippingCity] = useState("Sheffield");
  const [shippingPostcode, setShippingPostcode] = useState("S1 2BJ");
  const [customerNotes, setCustomerNotes] = useState("");
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  // Interactive Canvas Dragging
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    elementId: string;
    startClientX: number;
    startClientY: number;
    origXPct: number;
    origYPct: number;
  } | null>(null);

  const selectedElement = useMemo(
    () => design.elements.find((e) => e.id === selectedElementId) ?? null,
    [design.elements, selectedElementId]
  );

  const readiness = useMemo(
    () =>
      evaluatePrintReadiness({
        product,
        config,
        design,
        artworkMode,
        uploadedFileName: uploadedFile?.fileName,
      }),
    [product, config, design, artworkMode, uploadedFile]
  );

  // Live Proof SVG (identical renderer to server-side print engine)
  const liveProofSvg = useMemo(() => {
    if (csvData && csvData.rows.length > 0) {
      return buildCsvRowPreviewSvg({
        product,
        config,
        design,
        csvData,
        rowIndex: previewRowIdx,
        showGuides,
      });
    }
    return buildDesignSvg({
      product,
      config,
      design,
      includeBleedAndMarks: true,
      showGuides,
      slugLabel: `${config.widthMm}x${config.heightMm}mm · +${product.bleed_mm}mm BLEED`,
    });
  }, [product, config, design, csvData, previewRowIdx, showGuides]);

  // Compute fitting diagnostic for selected element
  const selectedFitInfo = useMemo(() => {
    if (!selectedElement || selectedElement.type === "logo") return null;
    const activeRow = csvData?.rows?.[previewRowIdx];
    const text = resolveElementText(
      selectedElement,
      activeRow,
      csvData?.columnMapping
    );
    const boxW = (selectedElement.wPct / 100) * config.widthMm * MM_TO_PT;
    const boxH = (selectedElement.hPct / 100) * config.heightMm * MM_TO_PT;
    return fitTextToBox({
      text,
      boxWidthPt: boxW,
      boxHeightPt: boxH,
      fontFamily: selectedElement.fontFamily,
      minFontSize: selectedElement.minFontSize,
      maxFontSize: Math.min(selectedElement.maxFontSize, selectedElement.fontSize),
      minTracking: selectedElement.minTracking,
      maxTracking: selectedElement.maxTracking,
      shrinkToFit: selectedElement.shrinkToFit,
    });
  }, [selectedElement, csvData, previewRowIdx, config.widthMm, config.heightMm]);

  function updateElement(id: string, patch: Partial<DesignElement>) {
    setDesign((prev) => ({
      ...prev,
      elements: prev.elements.map((el) => {
        if (el.id !== id) return el;
        const next = { ...el, ...patch };
        const clamped = clampElementToSafeZone(next, safeBounds);
        if (
          clamped.xPct !== next.xPct ||
          clamped.yPct !== next.yPct ||
          clamped.wPct !== next.wPct ||
          clamped.hPct !== next.hPct
        ) {
          setBoundaryHit(true);
          setTimeout(() => setBoundaryHit(false), 900);
        }
        return clamped;
      }),
    }));
  }

  function handlePointerDown(e: React.PointerEvent, el: DesignElement) {
    e.stopPropagation();
    setSelectedElementId(el.id);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragStateRef.current = {
      elementId: el.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origXPct: el.xPct,
      origYPct: el.yPct,
    };
  }

  function handlePointerMove(e: React.PointerEvent) {
    const drag = dragStateRef.current;
    const box = canvasRef.current?.getBoundingClientRect();
    if (!drag || !box) return;

    const dxPct = ((e.clientX - drag.startClientX) / box.width) * 100;
    const dyPct = ((e.clientY - drag.startClientY) / box.height) * 100;
    updateElement(drag.elementId, {
      xPct: drag.origXPct + dxPct,
      yPct: drag.origYPct + dyPct,
    });
  }

  function handlePointerUp() {
    dragStateRef.current = null;
  }

  function addTextLayer() {
    const newEl = clampElementToSafeZone(
      {
        id: `layer_${Date.now().toString(36)}`,
        type: "text",
        label: `Custom Text ${design.elements.length + 1}`,
        text: "NEW PRINT LAYER",
        xPct: safeBounds.minX + 6,
        yPct: safeBounds.minY + 6,
        wPct: 50,
        hPct: 16,
        fontFamily: "Space Grotesk",
        fontSize: 18,
        minFontSize: 8,
        maxFontSize: 32,
        tracking: 0,
        minTracking: -1.5,
        maxTracking: 3,
        shrinkToFit: true,
        color: design.backgroundColor === "#111315" ? "#FAF8F5" : "#111315",
        align: "center",
        rotation: 0,
      },
      safeBounds
    );
    setDesign((prev) => ({ ...prev, elements: [...prev.elements, newEl] }));
    setSelectedElementId(newEl.id);
  }

  function handleLogoUpload(file: File | undefined) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      const logoEl = clampElementToSafeZone(
        {
          id: `logo_${Date.now().toString(36)}`,
          type: "logo",
          label: file.name.slice(0, 20),
          text: "",
          imageDataUrl: dataUrl,
          xPct: safeBounds.minX + 4,
          yPct: safeBounds.minY + 4,
          wPct: 24,
          hPct: 24,
          fontFamily: "Space Grotesk",
          fontSize: 14,
          minFontSize: 8,
          maxFontSize: 20,
          tracking: 0,
          minTracking: 0,
          maxTracking: 0,
          shrinkToFit: false,
          color: "#111315",
          align: "center",
          rotation: 0,
        },
        safeBounds
      );
      setDesign((prev) => ({ ...prev, elements: [...prev.elements, logoEl] }));
      setSelectedElementId(logoEl.id);
    };
    reader.readAsDataURL(file);
  }

  async function handleFinishedArtworkUpload(file: File | undefined) {
    if (!file) return;
    if (!isAuthenticated) {
      setToast({
        type: "err",
        text: "Please sign in first to upload finished production artwork.",
      });
      return;
    }
    setUploadingFile(true);
    setToast(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/uploads", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        setToast({ type: "err", text: data.error || "Upload failed" });
      } else {
        setUploadedFile(data);
        setToast({ type: "ok", text: `Uploaded ${data.fileName} (${data.format})` });
      }
    } catch {
      setToast({ type: "err", text: "Upload failed" });
    } finally {
      setUploadingFile(false);
    }
  }

  function handleCsvFile(file: File | undefined) {
    if (!file) return;
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        const headers = results.meta.fields ?? [];
        const rows = results.data.filter((r) =>
          Object.values(r).some((v) => String(v ?? "").trim() !== "")
        );
        if (!headers.length || !rows.length) {
          setToast({ type: "err", text: "CSV file had no valid rows or headers." });
          return;
        }
        const autoMap: Record<string, string> = {};
        for (const el of design.elements) {
          if (el.csvColumn && headers.includes(el.csvColumn)) {
            autoMap[el.id] = el.csvColumn;
          } else {
            const match = headers.find(
              (h) =>
                h.toLowerCase() === el.id.toLowerCase() ||
                el.label.toLowerCase().includes(h.toLowerCase())
            );
            if (match) autoMap[el.id] = match;
          }
        }
        setCsvData({ headers, rows, columnMapping: autoMap });
        setPreviewRowIdx(0);
        setToast({
          type: "ok",
          text: `Loaded ${rows.length} variable-data rows from ${file.name}.`,
        });
      },
    });
  }

  function loadSampleCsv() {
    const sampleRows = SAMPLE_CSV_ROWS[product.slug] ?? SAMPLE_CSV_ROWS.default;
    const headers = Object.keys(sampleRows[0]);
    const autoMap: Record<string, string> = {};
    for (const el of design.elements) {
      if (el.csvColumn && headers.includes(el.csvColumn)) {
        autoMap[el.id] = el.csvColumn;
      }
    }
    setCsvData({ headers, rows: sampleRows, columnMapping: autoMap });
    setPreviewRowIdx(0);
    setToast({
      type: "ok",
      text: `Loaded ${sampleRows.length} sample variable-data rows. Step through rows to verify shrink-to-fit!`,
    });
  }

  async function handleSaveDesign() {
    if (!isAuthenticated) {
      router.push(`/login?next=${encodeURIComponent(`/studio/${product.slug}`)}`);
      return;
    }
    setSavingDesign(true);
    setToast(null);
    try {
      const res = await fetch("/api/designs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: product.id,
          templateId: design.templateId,
          title: designTitle,
          configuration: config,
          designJson: design,
          artworkMode,
          uploadedFilePath: uploadedFile?.path ?? null,
          uploadedFileName: uploadedFile?.fileName ?? null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToast({ type: "err", text: data.error || "Unable to save design" });
      } else {
        setToast({
          type: "ok",
          text: `Saved "${designTitle}" (${data.readiness?.score ?? 100}% print-ready) to your account.`,
        });
      }
    } catch {
      setToast({ type: "err", text: "Network error saving design" });
    } finally {
      setSavingDesign(false);
    }
  }

  async function handlePlaceOrder(e: React.FormEvent) {
    e.preventDefault();
    if (!isAuthenticated) {
      router.push(`/login?next=${encodeURIComponent(`/studio/${product.slug}`)}`);
      return;
    }
    if (artworkMode === "upload" && !uploadedFile) {
      setToast({
        type: "err",
        text: "Please upload your finished artwork file first.",
      });
      return;
    }

    setSubmittingOrder(true);
    setToast(null);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: product.id,
          designTitle,
          configuration: config,
          designJson: design,
          artworkMode,
          uploadedFilePath: uploadedFile?.path ?? null,
          uploadedFileName: uploadedFile?.fileName ?? null,
          csvData,
          shippingAddress: {
            line1: shippingLine1,
            city: shippingCity,
            postcode: shippingPostcode,
            country: "United Kingdom",
          },
          customerNotes,
          paymentMode,
          saveDesign: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToast({ type: "err", text: data.error || "Order submission failed" });
        return;
      }

      if (data.stripeCheckoutUrl) {
        window.location.href = data.stripeCheckoutUrl;
        return;
      }

      router.push(`/dashboard?newOrder=${data.order.order_number}`);
      router.refresh();
    } catch {
      setToast({ type: "err", text: "Network error placing order" });
    } finally {
      setSubmittingOrder(false);
    }
  }

  const trimAspect = config.widthMm / config.heightMm;

  return (
    <div className="mx-auto max-w-7xl px-3.5 py-4 pb-24 sm:px-6 sm:py-6 lg:pb-8 lg:px-8 space-y-5 sm:space-y-6">
      {/* Division Switcher Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl border border-[#DDD6CA] bg-[#FAF8F5] p-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar sm:flex-wrap sm:overflow-visible sm:pb-0">
          {products.map((p) => {
            const div = divisions.find((d) => d.id === p.division_id);
            const active = p.id === product.id;
            return (
              <Link
                key={p.id}
                href={`/studio/${p.slug}`}
                className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? "bg-[#111315] text-[#FAF8F5]"
                    : "text-[#5B5A55] hover:bg-[#F3EFE8] hover:text-[#111315]"
                }`}
              >
                {div?.name ?? p.name}
              </Link>
            );
          })}
        </div>
        <span className="font-mono text-[10px] sm:text-[11px] uppercase tracking-wider text-[#2D6A4F]">
          {division?.badge_code} · {product.dpi} DPI · +{product.bleed_mm}mm BLEED
        </span>
      </div>

      {toast && (
        <div
          className={`flex items-center justify-between rounded-xl border px-4 py-3 text-xs font-medium ${
            toast.type === "ok"
              ? "border-[#2D6A4F]/30 bg-[#2D6A4F]/10 text-[#214E3A]"
              : "border-red-300 bg-red-50 text-red-800"
          }`}
        >
          <span className="flex items-center gap-2">
            {toast.type === "ok" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            {toast.text}
          </span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="font-mono text-[11px] underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12 items-start">
        {/* CONFIGURATOR & PRICING (Stacks below Designer on mobile so Canvas is first!) */}
        <aside className="order-2 lg:order-1 lg:col-span-4 min-w-0 space-y-5">
          <div className="rounded-2xl border border-[#DDD6CA] bg-[#FAF8F5] p-5 space-y-5">
            <div>
              <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#B97A3D]">
                1 · PARAMETER-DRIVEN CONFIGURATOR
              </span>
              <h1 className="mt-1 font-[family-name:var(--font-display)] text-xl font-bold text-[#111315]">
                {product.name}
              </h1>
              <p className="mt-1 text-xs text-[#5B5A55]">{product.summary}</p>
            </div>

            {/* Dynamic Sizing */}
            <div className="space-y-3 rounded-xl border border-[#DDD6CA] bg-[#F3EFE8]/60 p-3.5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] uppercase tracking-wider text-[#5B5A55]">
                  Dynamic Dimensions (mm)
                </span>
                <span className="font-mono text-[11px] font-semibold text-[#111315]">
                  {config.widthMm} × {config.heightMm} mm
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-mono text-[10px] text-[#5B5A55] mb-1">
                    Width ({product.min_width_mm}–{product.max_width_mm})
                  </label>
                  <input
                    type="number"
                    min={product.min_width_mm}
                    max={product.max_width_mm}
                    value={widthMm}
                    onChange={(e) => setWidthMm(Number(e.target.value))}
                    className="w-full rounded-lg border border-[#DDD6CA] bg-white px-2.5 py-1.5 font-mono text-sm font-semibold"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] text-[#5B5A55] mb-1">
                    Height ({product.min_height_mm}–{product.max_height_mm})
                  </label>
                  <input
                    type="number"
                    min={product.min_height_mm}
                    max={product.max_height_mm}
                    value={heightMm}
                    onChange={(e) => setHeightMm(Number(e.target.value))}
                    className="w-full rounded-lg border border-[#DDD6CA] bg-white px-2.5 py-1.5 font-mono text-sm font-semibold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                {(["landscape", "portrait"] as const).map((o) => (
                  <button
                    key={o}
                    type="button"
                    onClick={() => {
                      if (o !== orientation) {
                        setOrientation(o);
                        setWidthMm(heightMm);
                        setHeightMm(widthMm);
                      }
                    }}
                    className={`rounded-lg py-1.5 text-xs font-medium capitalize cursor-pointer ${
                      orientation === o
                        ? "bg-[#111315] text-white"
                        : "border border-[#DDD6CA] bg-white text-[#5B5A55]"
                    }`}
                  >
                    {o}
                  </button>
                ))}
              </div>
            </div>

            {/* Material & Finish */}
            <div className="space-y-3">
              <div>
                <label className="block font-mono text-[10px] uppercase tracking-wider text-[#5B5A55] mb-1">
                  Material
                </label>
                <select
                  value={config.materialId}
                  onChange={(e) => setMaterialId(e.target.value)}
                  className="w-full rounded-lg border border-[#DDD6CA] bg-white px-3 py-2 text-xs font-medium"
                >
                  {product.materials.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-mono text-[10px] uppercase tracking-wider text-[#5B5A55] mb-1">
                  Finish / Hardware
                </label>
                <select
                  value={config.finishId}
                  onChange={(e) => setFinishId(e.target.value)}
                  className="w-full rounded-lg border border-[#DDD6CA] bg-white px-3 py-2 text-xs font-medium"
                >
                  {product.finishes.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Quantity & Volume Tier */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="font-mono text-[10px] uppercase tracking-wider text-[#5B5A55]">
                  Quantity
                </label>
                {pricing.discountPct > 0 && (
                  <span className="font-mono text-[10px] font-bold text-[#2D6A4F]">
                    -{pricing.discountPct}% VOLUME TIER
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {product.quantity_presets.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => setQuantity(q)}
                    className={`rounded-md px-2.5 py-1.5 font-mono text-xs font-semibold cursor-pointer ${
                      config.quantity === q
                        ? "bg-[#2D6A4F] text-white"
                        : "border border-[#DDD6CA] bg-white text-[#111315]"
                    }`}
                  >
                    {q}
                  </button>
                ))}
                <input
                  type="number"
                  min={1}
                  max={100000}
                  value={quantity}
                  onChange={(e) => setQuantity(Math.max(1, Number(e.target.value)))}
                  className="w-20 rounded-md border border-[#DDD6CA] bg-white px-2 py-1.5 font-mono text-xs font-semibold"
                />
              </div>
              {pricing.nextTier && (
                <p className="mt-1.5 flex items-center gap-1 text-[11px] text-[#B97A3D]">
                  <Sparkles className="h-3 w-3" />
                  +{pricing.nextTier.unitsNeeded} units unlocks{" "}
                  {pricing.nextTier.discountPct}% off
                </p>
              )}
            </div>

            {/* Instant VAT-Inclusive Price Card */}
            <div className="rounded-xl bg-[#111315] p-4 text-[#FAF8F5] space-y-2.5">
              <div className="flex items-baseline justify-between">
                <div>
                  <span className="block font-mono text-[10px] uppercase tracking-wider text-[#A8A39A]">
                    Total (VAT Inc.)
                  </span>
                  <span className="font-[family-name:var(--font-display)] text-3xl font-bold">
                    {formatGBP(pricing.totalIncVat)}
                  </span>
                </div>
                <div className="text-right font-mono text-xs text-[#D8E2DC]">
                  <div>{formatGBP(pricing.unitPriceIncVat)} / ea</div>
                  <div className="text-[10px] text-[#8E8980]">
                    Setup {formatGBP(pricing.setupFee)}
                  </div>
                </div>
              </div>
              <div className="flex justify-between border-t border-white/10 pt-2 font-mono text-[10px] text-[#A8A39A]">
                <span>Ex VAT: {formatGBP(pricing.subtotalExVat)}</span>
                <span>VAT 20%: {formatGBP(pricing.vatAmount)}</span>
              </div>
            </div>
          </div>

          {/* Print-Readiness Preflight Card */}
          <div className="rounded-2xl border border-[#DDD6CA] bg-[#FAF8F5] p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-[#111315] font-semibold">
                <ShieldCheck className="h-4 w-4 text-[#2D6A4F]" />
                Preflight Score
              </span>
              <span className="rounded-full bg-[#2D6A4F]/15 px-2.5 py-0.5 font-mono text-xs font-bold text-[#2D6A4F]">
                {readiness.score}/100
              </span>
            </div>
            <ul className="space-y-1.5">
              {readiness.checks.map((c) => (
                <li key={c.label} className="flex items-start gap-2 text-xs">
                  <CheckCircle2
                    className={`h-3.5 w-3.5 mt-0.5 shrink-0 ${
                      c.passed ? "text-[#2D6A4F]" : "text-amber-600"
                    }`}
                  />
                  <div>
                    <span className="font-medium text-[#111315]">{c.label}: </span>
                    <span className="text-[#5B5A55]">{c.detail}</span>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </aside>

        {/* DESIGNER CANVAS & VARIABLE-DATA ENGINE (Appears first on mobile!) */}
        <section className="order-1 lg:order-2 lg:col-span-8 min-w-0 space-y-5">
          <div className="rounded-2xl border border-[#DDD6CA] bg-[#FAF8F5] overflow-hidden">
            {/* Designer Mode Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DDD6CA] bg-[#F3EFE8]/70 px-4 py-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setArtworkMode("designer")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                    artworkMode === "designer"
                      ? "bg-[#111315] text-white"
                      : "border border-[#DDD6CA] bg-white text-[#5B5A55]"
                  }`}
                >
                  <Type className="h-3.5 w-3.5" />
                  In-Browser Designer
                </button>
                <button
                  type="button"
                  onClick={() => setArtworkMode("upload")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                    artworkMode === "upload"
                      ? "bg-[#111315] text-white"
                      : "border border-[#DDD6CA] bg-white text-[#5B5A55]"
                  }`}
                >
                  <Upload className="h-3.5 w-3.5" />
                  Upload Finished File
                </button>
              </div>

              {artworkMode === "designer" && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowGuides((s) => !s)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-mono text-[11px] cursor-pointer ${
                      showGuides
                        ? "bg-[#2D6A4F]/15 text-[#214E3A] font-semibold"
                        : "border border-[#DDD6CA] bg-white text-[#5B5A55]"
                    }`}
                  >
                    <Eye className="h-3.5 w-3.5" />
                    {showGuides ? "Bleed/Safe Guides ON" : "Guides OFF"}
                  </button>
                  <button
                    type="button"
                    onClick={addTextLayer}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#DDD6CA] bg-white px-2.5 py-1.5 text-xs font-medium hover:border-[#111315] cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Text
                  </button>
                  <label className="inline-flex items-center gap-1 rounded-lg border border-[#DDD6CA] bg-white px-2.5 py-1.5 text-xs font-medium hover:border-[#111315] cursor-pointer">
                    <ImagePlus className="h-3.5 w-3.5" /> Add Logo
                    <input
                      type="file"
                      accept="image/png,image/svg+xml,image/jpeg"
                      className="hidden"
                      onChange={(e) => handleLogoUpload(e.target.files?.[0])}
                    />
                  </label>
                </div>
              )}
            </div>

            {artworkMode === "upload" ? (
              <div className="p-8 sm:p-12 text-center space-y-4">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#2D6A4F]/10 text-[#2D6A4F]">
                  <Upload className="h-7 w-7" />
                </div>
                <div>
                  <h2 className="font-[family-name:var(--font-display)] text-lg font-bold">
                    Upload Press-Ready Artwork
                  </h2>
                  <p className="mt-1 text-xs text-[#5B5A55]">
                    Accepted formats: <strong>PDF, SVG, AI, PNG</strong> (max
                    12MB). Target canvas: {config.widthMm} × {config.heightMm}mm
                    + {product.bleed_mm}mm bleed @ {product.dpi} DPI.
                  </p>
                </div>

                <label className="inline-flex items-center gap-2 rounded-xl bg-[#2D6A4F] px-5 py-3 text-xs font-semibold text-white hover:bg-[#214E3A] cursor-pointer">
                  {uploadingFile ? "Uploading..." : "Select Artwork File"}
                  <input
                    type="file"
                    accept=".pdf,.svg,.ai,.png"
                    className="hidden"
                    disabled={uploadingFile}
                    onChange={(e) =>
                      handleFinishedArtworkUpload(e.target.files?.[0])
                    }
                  />
                </label>

                {uploadedFile && (
                  <div className="mx-auto max-w-md rounded-xl border border-[#2D6A4F]/30 bg-[#2D6A4F]/5 p-4 text-left text-xs">
                    <div className="font-semibold text-[#214E3A]">
                      {uploadedFile.fileName}
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] text-[#5B5A55]">
                      {uploadedFile.format} ·{" "}
                      {(uploadedFile.sizeBytes / 1024).toFixed(1)} KB · Locked
                      to order proof v1
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-4 sm:p-6 space-y-5">
                {/* Real-Time Proof & Interactive Constrained Canvas (Cutting Mat Studio) */}
                <div className="rounded-xl border border-[#2B3036] bg-cutting-mat p-4 sm:p-6 flex flex-col items-center justify-center text-[#FAF8F4]">
                  <div className="mb-3 flex w-full flex-wrap items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-wider text-[#A8A39A]">
                    <span className="flex items-center gap-1.5 text-[#74C69D]">
                      <Lock className="h-3 w-3" />
                      Safe Print Zone Locked ({product.safe_margin_mm}mm margin)
                    </span>
                    {boundaryHit ? (
                      <span className="rounded bg-[#C07A38] px-2.5 py-0.5 font-semibold text-white">
                        Boundary Clamped — Unprintable Zone Blocked
                      </span>
                    ) : (
                      <span>
                        Canvas: {config.widthMm} × {config.heightMm} mm · Drag
                        inside safe box
                      </span>
                    )}
                  </div>

                  {/* Quick Layer Selector Strip */}
                  <div className="mb-4 flex w-full flex-wrap items-center justify-center gap-1.5">
                    {design.elements.map((el) => {
                      const active = el.id === selectedElementId;
                      return (
                        <button
                          key={el.id}
                          type="button"
                          onClick={() => setSelectedElementId(el.id)}
                          className={`rounded-full px-3 py-1 font-mono text-[10px] transition-all cursor-pointer ${
                            active
                              ? "bg-[#245C43] text-white ring-1 ring-[#74C69D]/50"
                              : "bg-white/10 text-[#D4CFC7] hover:bg-white/20"
                          }`}
                        >
                          {el.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* WYSIWYG Proof Canvas with Elevation & Bleed Frame */}
                  <div
                    ref={canvasRef}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    style={{
                      aspectRatio: `${trimAspect}`,
                      maxHeight: "390px",
                      width: "100%",
                      maxWidth: trimAspect >= 1 ? "560px" : "360px",
                    }}
                    className="relative touch-none select-none overflow-hidden rounded-xs shadow-[0_24px_60px_rgba(0,0,0,0.65)] ring-1 ring-white/20 bg-white"
                  >
                    {/* Exact server-matching SVG proof render */}
                    <div
                      className="h-full w-full [&>svg]:h-full [&>svg]:w-full [&>svg]:block"
                      dangerouslySetInnerHTML={{ __html: liveProofSvg }}
                    />

                    {/* Interactive Layer Hitboxes (strictly clamped inside safe zone) */}
                    {design.elements.map((el) => {
                      const isSel = el.id === selectedElementId;
                      return (
                        <div
                          key={el.id}
                          onPointerDown={(e) => handlePointerDown(e, el)}
                          style={{
                            left: `${el.xPct}%`,
                            top: `${el.yPct}%`,
                            width: `${el.wPct}%`,
                            height: `${el.hPct}%`,
                          }}
                          title={`Drag ${el.label}`}
                          className={`absolute touch-none cursor-move rounded-xs transition-colors ${
                            isSel
                              ? "ring-2 ring-[#2D6A4F] bg-[#2D6A4F]/5"
                              : "hover:ring-1 hover:ring-[#B97A3D]"
                          }`}
                        >
                          {isSel && (
                            <span className="absolute -top-4 left-0 rounded bg-[#2D6A4F] px-1.5 py-0.5 font-mono text-[9px] text-white whitespace-nowrap">
                              {el.label}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Guide Legend */}
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-4 font-mono text-[10px] text-[#A8A39A]">
                    <span className="flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 border border-dashed border-[#74C69D]" />
                      Green: Safe Printable Area
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 border border-dashed border-[#C07A38]" />
                      Copper: Trim Edge ({config.widthMm}×{config.heightMm}mm)
                    </span>
                    <span>Outer Margin: +{product.bleed_mm}mm Bleed &amp; Crop Marks</span>
                  </div>
                </div>

                {/* Selected Layer Inspector + Canvas Palette */}
                <div className="grid gap-4 md:grid-cols-2">
                  {/* Layer Controls */}
                  <div className="rounded-xl border border-[#DDD6CA] bg-[#F3EFE8]/60 p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[11px] uppercase tracking-wider text-[#111315] font-semibold">
                        Selected Layer
                      </span>
                      {selectedElement && design.elements.length > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            const remaining = design.elements.filter(
                              (e) => e.id !== selectedElement.id
                            );
                            setDesign((prev) => ({ ...prev, elements: remaining }));
                            setSelectedElementId(remaining[0]?.id ?? null);
                          }}
                          className="inline-flex items-center gap-1 text-[11px] text-red-700 hover:underline cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" /> Remove
                        </button>
                      )}
                    </div>

                    {selectedElement ? (
                      <div className="space-y-3">
                        {selectedElement.type !== "logo" && (
                          <>
                            <div>
                              <label className="block font-mono text-[10px] text-[#5B5A55] mb-1">
                                Content ({selectedElement.label})
                              </label>
                              <input
                                type="text"
                                value={selectedElement.text}
                                onChange={(e) =>
                                  updateElement(selectedElement.id, {
                                    text: e.target.value,
                                  })
                                }
                                className="w-full rounded-lg border border-[#DDD6CA] bg-white px-3 py-1.5 text-sm font-medium"
                              />
                              {selectedFitInfo?.wasShrunk && (
                                <p className="mt-1 font-mono text-[10px] text-[#2D6A4F]">
                                  Auto-fit active: scaled to{" "}
                                  {selectedFitInfo.fontSizePt}pt, tracking{" "}
                                  {selectedFitInfo.trackingPx}px
                                </p>
                              )}
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <label className="block font-mono text-[10px] text-[#5B5A55] mb-1">
                                  Font Face
                                </label>
                                <select
                                  value={selectedElement.fontFamily}
                                  onChange={(e) =>
                                    updateElement(selectedElement.id, {
                                      fontFamily: e.target
                                        .value as DesignElement["fontFamily"],
                                    })
                                  }
                                  className="w-full rounded-lg border border-[#DDD6CA] bg-white px-2 py-1.5 text-xs"
                                >
                                  <option value="Space Grotesk">Space Grotesk</option>
                                  <option value="Inter">Inter</option>
                                  <option value="JetBrains Mono">JetBrains Mono</option>
                                </select>
                              </div>
                              <div>
                                <label className="block font-mono text-[10px] text-[#5B5A55] mb-1">
                                  Max Size ({selectedElement.minFontSize}–{selectedElement.maxFontSize}pt)
                                </label>
                                <input
                                  type="number"
                                  min={selectedElement.minFontSize}
                                  max={selectedElement.maxFontSize}
                                  value={selectedElement.fontSize}
                                  onChange={(e) =>
                                    updateElement(selectedElement.id, {
                                      fontSize: Number(e.target.value),
                                    })
                                  }
                                  className="w-full rounded-lg border border-[#DDD6CA] bg-white px-2 py-1.5 font-mono text-xs"
                                />
                              </div>
                            </div>
                          </>
                        )}

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          <div>
                            <label className="block font-mono text-[10px] text-[#5B5A55] mb-1">
                              Width %
                            </label>
                            <input
                              type="number"
                              min={10}
                              max={92}
                              value={Math.round(selectedElement.wPct)}
                              onChange={(e) =>
                                updateElement(selectedElement.id, {
                                  wPct: Number(e.target.value),
                                })
                              }
                              className="w-full rounded-lg border border-[#DDD6CA] bg-white px-2 py-1 font-mono text-xs"
                            />
                          </div>
                          <div>
                            <label className="block font-mono text-[10px] text-[#5B5A55] mb-1">
                              Height %
                            </label>
                            <input
                              type="number"
                              min={6}
                              max={90}
                              value={Math.round(selectedElement.hPct)}
                              onChange={(e) =>
                                updateElement(selectedElement.id, {
                                  hPct: Number(e.target.value),
                                })
                              }
                              className="w-full rounded-lg border border-[#DDD6CA] bg-white px-2 py-1 font-mono text-xs"
                            />
                          </div>
                          <div>
                            <label className="block font-mono text-[10px] text-[#5B5A55] mb-1">
                              Rotation°
                            </label>
                            <div className="flex items-center gap-1">
                              <RotateCw className="h-3 w-3 text-[#5B5A55]" />
                              <input
                                type="number"
                                min={-45}
                                max={45}
                                value={selectedElement.rotation}
                                onChange={(e) =>
                                  updateElement(selectedElement.id, {
                                    rotation: Number(e.target.value),
                                  })
                                }
                                className="w-full rounded-lg border border-[#DDD6CA] bg-white px-2 py-1 font-mono text-xs"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="block font-mono text-[10px] text-[#5B5A55] mb-1">
                              Ink Colour
                            </label>
                            <input
                              type="color"
                              value={selectedElement.color}
                              onChange={(e) =>
                                updateElement(selectedElement.id, {
                                  color: e.target.value,
                                })
                              }
                              className="h-7 w-full cursor-pointer rounded border border-[#DDD6CA] bg-white p-0.5"
                            />
                          </div>
                        </div>

                        {selectedElement.type !== "logo" && (
                          <div className="flex items-center justify-between gap-2 pt-1">
                            <span className="font-mono text-[10px] uppercase text-[#5B5A55]">
                              Align
                            </span>
                            <div className="grid grid-cols-3 gap-1">
                              {(["left", "center", "right"] as const).map((al) => (
                                <button
                                  key={al}
                                  type="button"
                                  onClick={() =>
                                    updateElement(selectedElement.id, { align: al })
                                  }
                                  className={`rounded px-2.5 py-1 font-mono text-[10px] uppercase cursor-pointer ${
                                    selectedElement.align === al
                                      ? "bg-[#111315] text-white"
                                      : "border border-[#DDD6CA] bg-white text-[#5B5A55]"
                                  }`}
                                >
                                  {al}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      <p className="text-xs text-[#5B5A55]">
                        Click any layer on the canvas to edit text, font, size,
                        rotation, or colour.
                      </p>
                    )}
                  </div>

                  {/* Surface Palette & Templates */}
                  <div className="rounded-xl border border-[#DDD6CA] bg-[#F3EFE8]/60 p-4 space-y-3">
                    <span className="block font-mono text-[11px] uppercase tracking-wider text-[#111315] font-semibold">
                      Template & Surface Finish
                    </span>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block font-mono text-[10px] text-[#5B5A55] mb-1">
                          Substrate Colour
                        </label>
                        <input
                          type="color"
                          value={design.backgroundColor}
                          onChange={(e) =>
                            setDesign((prev) => ({
                              ...prev,
                              backgroundColor: e.target.value,
                            }))
                          }
                          className="h-8 w-full cursor-pointer rounded border border-[#DDD6CA] bg-white p-0.5"
                        />
                      </div>
                      <div>
                        <label className="block font-mono text-[10px] text-[#5B5A55] mb-1">
                          Header Accent Bar
                        </label>
                        <input
                          type="color"
                          value={design.accentColor}
                          onChange={(e) =>
                            setDesign((prev) => ({
                              ...prev,
                              accentColor: e.target.value,
                            }))
                          }
                          className="h-8 w-full cursor-pointer rounded border border-[#DDD6CA] bg-white p-0.5"
                        />
                      </div>
                    </div>

                    {productTemplates.length > 0 && (
                      <div>
                        <label className="block font-mono text-[10px] text-[#5B5A55] mb-1">
                          Reset to Division Template
                        </label>
                        <div className="flex flex-wrap gap-1.5">
                          {productTemplates.map((tpl) => (
                            <button
                              key={tpl.id}
                              type="button"
                              onClick={() => {
                                const next = templateToDesignDocument(tpl, product);
                                setDesign(next);
                                setSelectedElementId(next.elements[0]?.id ?? null);
                              }}
                              className="rounded-md border border-[#DDD6CA] bg-white px-2.5 py-1 text-xs font-medium hover:border-[#2D6A4F] cursor-pointer"
                            >
                              {tpl.name}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div>
                      <label className="block font-mono text-[10px] text-[#5B5A55] mb-1">
                        Design Name (for Saved Library)
                      </label>
                      <input
                        type="text"
                        value={designTitle}
                        onChange={(e) => setDesignTitle(e.target.value)}
                        className="w-full rounded-lg border border-[#DDD6CA] bg-white px-3 py-1.5 text-xs font-medium"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* CSV VARIABLE-DATA MERGE ENGINE PANEL (§07) */}
          {product.supports_csv_merge && artworkMode === "designer" && (
            <div className="rounded-2xl border border-[#DDD6CA] bg-[#FAF8F5] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#B97A3D]">
                    SERVER-SIDE VARIABLE-DATA ENGINE
                  </span>
                  <h2 className="font-[family-name:var(--font-display)] text-base font-bold text-[#111315]">
                    CSV Batch Merge & Per-Row Shrink-to-Fit
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={loadSampleCsv}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#B97A3D]/40 bg-[#B97A3D]/10 px-3 py-1.5 text-xs font-semibold text-[#8C5A28] hover:bg-[#B97A3D]/20 cursor-pointer"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5" />
                    Load Sample CSV
                  </button>
                  <label className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD6CA] bg-white px-3 py-1.5 text-xs font-medium hover:border-[#111315] cursor-pointer">
                    <Upload className="h-3.5 w-3.5" />
                    Upload .CSV
                    <input
                      type="file"
                      accept=".csv,text/csv"
                      className="hidden"
                      onChange={(e) => handleCsvFile(e.target.files?.[0])}
                    />
                  </label>
                </div>
              </div>

              {csvData ? (
                <div className="space-y-3 rounded-xl border border-[#DDD6CA] bg-[#F3EFE8]/60 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-[#2D6A4F]">
                      {csvData.rows.length} rows queued → Server will generate{" "}
                      {csvData.rows.length} individual PDF/PNGs + 1 combined press PDF
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewRowIdx((i) =>
                            i > 0 ? i - 1 : csvData.rows.length - 1
                          )
                        }
                        className="rounded border border-[#DDD6CA] bg-white p-1 hover:border-[#111315] cursor-pointer"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <span className="font-mono text-xs">
                        Row {previewRowIdx + 1} / {csvData.rows.length}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewRowIdx((i) =>
                            (i + 1) % csvData.rows.length
                          )
                        }
                        className="rounded border border-[#DDD6CA] bg-white p-1 hover:border-[#111315] cursor-pointer"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setCsvData(null)}
                        className="ml-2 text-xs text-red-700 underline cursor-pointer"
                      >
                        Clear CSV
                      </button>
                    </div>
                  </div>

                  {/* Column Mapping */}
                  <div className="grid gap-2 sm:grid-cols-3">
                    {design.elements
                      .filter((e) => e.type !== "logo")
                      .map((el) => (
                        <div key={el.id} className="rounded-lg bg-white p-2.5 border border-[#DDD6CA]">
                          <label className="block font-mono text-[10px] text-[#5B5A55] mb-1">
                            {el.label} ← CSV Col
                          </label>
                          <select
                            value={csvData.columnMapping[el.id] ?? ""}
                            onChange={(e) =>
                              setCsvData((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      columnMapping: {
                                        ...prev.columnMapping,
                                        [el.id]: e.target.value,
                                      },
                                    }
                                  : prev
                              )
                            }
                            className="w-full rounded border border-[#DDD6CA] px-2 py-1 font-mono text-xs"
                          >
                            <option value="">(Static Text)</option>
                            {csvData.headers.map((h) => (
                              <option key={h} value={h}>
                                {h}
                              </option>
                            ))}
                          </select>
                        </div>
                      ))}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-[#5B5A55]">
                  Optional: Upload a CSV roster (e.g.{" "}
                  <code className="font-mono">number, name, category</code>) to
                  auto-generate per-row high-resolution print files on the server.
                </p>
              )}
            </div>
          )}

          {/* ACTION BAR: Save Design + Checkout */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[#DDD6CA] bg-[#FAF8F5] p-4">
            <button
              type="button"
              onClick={handleSaveDesign}
              disabled={savingDesign}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#111315] px-4 py-3 text-xs font-semibold text-[#111315] hover:bg-[#111315] hover:text-white transition-colors cursor-pointer"
            >
              <BookmarkCheck className="h-4 w-4" />
              {savingDesign ? "Saving..." : "Save Design to Account"}
            </button>

            <button
              type="button"
              onClick={() => {
                if (!isAuthenticated) {
                  router.push(
                    `/login?next=${encodeURIComponent(`/studio/${product.slug}`)}`
                  );
                  return;
                }
                setCheckoutOpen(true);
              }}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#2D6A4F] px-6 py-3 text-sm font-semibold text-white hover:bg-[#214E3A] transition-colors shadow-sm cursor-pointer"
            >
              <CreditCard className="h-4 w-4" />
              Checkout · {formatGBP(pricing.totalIncVat)} (inc. VAT)
            </button>
          </div>
        </section>
      </div>

      {/* MOBILE STICKY BOTTOM CHECKOUT BAR */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-[#DDD6CA] bg-[#FAF8F5]/95 backdrop-blur-md px-4 py-2.5 flex items-center justify-between gap-3 shadow-[0_-8px_24px_rgba(0,0,0,0.08)]">
        <div className="min-w-0">
          <div className="font-mono text-[10px] uppercase text-[#5B5A55] truncate">
            {config.quantity}× · {config.widthMm}×{config.heightMm}mm
          </div>
          <div className="font-display text-lg font-bold text-[#111315]">
            {formatGBP(pricing.totalIncVat)}{" "}
            <span className="font-mono text-[10px] font-normal text-[#5B5A55]">
              inc. VAT
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            if (!isAuthenticated) {
              router.push(
                `/login?next=${encodeURIComponent(`/studio/${product.slug}`)}`
              );
              return;
            }
            setCheckoutOpen(true);
          }}
          className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-[#245C43] px-4 py-2.5 text-xs font-semibold text-white shadow-sm cursor-pointer"
        >
          <CreditCard className="h-3.5 w-3.5" />
          Checkout
        </button>
      </div>

      {/* CHECKOUT DRAWER / MODAL (§05 Transactional Checkout) */}
      {checkoutOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl border border-[#DDD6CA] bg-[#FAF8F5] p-5 sm:p-6 shadow-2xl space-y-5">
            <div className="flex items-start justify-between border-b border-[#DDD6CA] pb-3">
              <div>
                <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#2D6A4F]">
                  TRANSACTIONAL CHECKOUT · NO SUBSCRIPTION
                </span>
                <h2 className="font-[family-name:var(--font-display)] text-xl font-bold">
                  Confirm & Issue Proof v1
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutOpen(false)}
                className="font-mono text-xs text-[#5B5A55] hover:text-[#111315] cursor-pointer"
              >
                Close ✕
              </button>
            </div>

            <form onSubmit={handlePlaceOrder} className="space-y-4">
              <div className="rounded-xl bg-[#111315] p-4 text-[#FAF8F5] flex items-center justify-between">
                <div className="text-xs">
                  <div className="font-semibold">{product.name}</div>
                  <div className="font-mono text-[11px] text-[#A8A39A]">
                    {config.quantity} units · {config.widthMm}×{config.heightMm}mm
                    {csvData ? ` · ${csvData.rows.length} CSV rows` : ""}
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-[family-name:var(--font-display)] text-xl font-bold">
                    {formatGBP(pricing.totalIncVat)}
                  </div>
                  <div className="font-mono text-[10px] text-[#74C69D]">
                    VAT Inclusive
                  </div>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="block font-mono text-[10px] uppercase text-[#5B5A55] mb-1">
                    Dispatch Address
                  </label>
                  <input
                    required
                    value={shippingLine1}
                    onChange={(e) => setShippingLine1(e.target.value)}
                    className="w-full rounded-lg border border-[#DDD6CA] bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] uppercase text-[#5B5A55] mb-1">
                    City
                  </label>
                  <input
                    required
                    value={shippingCity}
                    onChange={(e) => setShippingCity(e.target.value)}
                    className="w-full rounded-lg border border-[#DDD6CA] bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] uppercase text-[#5B5A55] mb-1">
                    Postcode
                  </label>
                  <input
                    required
                    value={shippingPostcode}
                    onChange={(e) => setShippingPostcode(e.target.value)}
                    className="w-full rounded-lg border border-[#DDD6CA] bg-white px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block font-mono text-[10px] uppercase text-[#5B5A55] mb-1">
                  Payment Method ({userEmail})
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMode("demo_card")}
                    className={`rounded-xl border p-3 text-left text-xs cursor-pointer ${
                      paymentMode === "demo_card"
                        ? "border-[#2D6A4F] bg-[#2D6A4F]/10"
                        : "border-[#DDD6CA] bg-white"
                    }`}
                  >
                    <div className="font-semibold text-[#111315]">
                      PCI Sandbox Card (4242)
                    </div>
                    <div className="font-mono text-[10px] text-[#5B5A55]">
                      Instant test capture + Xero record
                    </div>
                  </button>
                  <button
                    type="button"
                    disabled={!stripeEnabled}
                    onClick={() => setPaymentMode("stripe")}
                    className={`rounded-xl border p-3 text-left text-xs ${
                      !stripeEnabled
                        ? "opacity-50 cursor-not-allowed bg-[#F3EFE8]"
                        : paymentMode === "stripe"
                          ? "border-[#2D6A4F] bg-[#2D6A4F]/10 cursor-pointer"
                          : "border-[#DDD6CA] bg-white cursor-pointer"
                    }`}
                  >
                    <div className="font-semibold text-[#111315]">
                      Stripe Live Checkout
                    </div>
                    <div className="font-mono text-[10px] text-[#5B5A55]">
                      {stripeEnabled ? "Hosted PCI Session" : "Requires STRIPE_SECRET_KEY"}
                    </div>
                  </button>
                </div>
              </div>

              <div>
                <label className="block font-mono text-[10px] uppercase text-[#5B5A55] mb-1">
                  Production Notes (Optional)
                </label>
                <input
                  value={customerNotes}
                  onChange={(e) => setCustomerNotes(e.target.value)}
                  placeholder="e.g., Split boxes by wave category"
                  className="w-full rounded-lg border border-[#DDD6CA] bg-white px-3 py-2 text-xs"
                />
              </div>

              <button
                type="submit"
                disabled={submittingOrder}
                className="w-full rounded-xl bg-[#2D6A4F] py-3.5 text-sm font-semibold text-white hover:bg-[#214E3A] transition-colors cursor-pointer"
              >
                {submittingOrder
                  ? "Capturing Order & Issuing Proof v1..."
                  : `Pay ${formatGBP(pricing.totalIncVat)} & Generate Proof v1`}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
