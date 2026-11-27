"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, Layers, Ruler, Sparkles, Tag } from "lucide-react";
import {
  calculatePrice,
  formatGBP,
  normalizeConfiguration,
} from "@/lib/pricing/engine";
import type { Division, Orientation, Product } from "@/types/print";

export function InstantCalculator({
  divisions,
  products,
}: {
  divisions: Division[];
  products: Product[];
}) {
  const [selectedProductId, setSelectedProductId] = useState(
    products[0]?.id ?? ""
  );

  const product = useMemo(
    () => products.find((p) => p.id === selectedProductId) ?? products[0],
    [products, selectedProductId]
  );

  const division = useMemo(
    () => divisions.find((d) => d.id === product?.division_id),
    [divisions, product]
  );

  const [widthMm, setWidthMm] = useState<number>(
    product?.default_width_mm ?? 90
  );
  const [heightMm, setHeightMm] = useState<number>(
    product?.default_height_mm ?? 60
  );
  const [orientation, setOrientation] = useState<Orientation>(
    product?.supported_orientations[0] ?? "landscape"
  );
  const [materialId, setMaterialId] = useState<string>(
    product?.materials[0]?.id ?? ""
  );
  const [finishId, setFinishId] = useState<string>(
    product?.finishes[0]?.id ?? ""
  );
  const [quantity, setQuantity] = useState<number>(
    product?.quantity_presets[1] ?? 100
  );

  function handleProductSwitch(nextId: string) {
    const next = products.find((p) => p.id === nextId);
    if (!next) return;
    setSelectedProductId(nextId);
    setWidthMm(next.default_width_mm);
    setHeightMm(next.default_height_mm);
    setOrientation(next.supported_orientations[0] ?? "landscape");
    setMaterialId(next.materials[0]?.id ?? "");
    setFinishId(next.finishes[0]?.id ?? "");
    setQuantity(next.quantity_presets[1] ?? next.quantity_presets[0] ?? 50);
  }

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

  const studioHref = `/studio/${product.slug}?w=${config.widthMm}&h=${config.heightMm}&o=${config.orientation}&m=${config.materialId}&f=${config.finishId}&q=${config.quantity}`;

  // Proportional blueprint preview box dimensions (fits cleanly in 180x96 viewport)
  const ratio = config.widthMm / config.heightMm;
  const blueprintW = ratio >= 1 ? 128 : Math.max(48, Math.round(76 * ratio));
  const blueprintH = ratio >= 1 ? Math.max(40, Math.round(128 / ratio)) : 76;

  return (
    <div className="rounded-2xl border border-[#D8D0C2] bg-[#FAF8F4] shadow-xl overflow-hidden">
      {/* Division Tabs */}
      <div className="border-b border-[#DDD5C7] bg-[#EFE9DD] p-3 sm:p-4">
        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar sm:flex-wrap sm:overflow-visible sm:pb-0">
          {products.map((p) => {
            const div = divisions.find((d) => d.id === p.division_id);
            const active = p.id === product.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => handleProductSwitch(p.id)}
                className={`shrink-0 inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer ${
                  active
                    ? "bg-[#111315] text-[#FAF8F4] shadow-sm"
                    : "bg-[#FAF8F4] text-[#5A5852] border border-[#D8D0C2] hover:border-[#111315] hover:text-[#111315]"
                }`}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: div?.accent_color ?? "#245C43" }}
                />
                <span>{div?.name ?? p.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid lg:grid-cols-12">
        {/* Left: Parametric Controls */}
        <div className="lg:col-span-7 min-w-0 p-4 sm:p-8 space-y-5 sm:space-y-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#245C43] font-semibold">
                {division?.badge_code} · DYNAMIC PARAMETER ENGINE
              </span>
              <h3 className="mt-1 font-display text-2xl font-bold text-[#111315]">
                {product.name}
              </h3>
              <p className="mt-1 text-xs text-[#5A5852]">{product.summary}</p>
            </div>
            {product.supports_csv_merge && (
              <span className="shrink-0 rounded-full border border-[#245C43]/30 bg-[#245C43]/10 px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#245C43]">
                CSV Merge
              </span>
            )}
          </div>

          {/* Dynamic Sizing */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 rounded-xl border border-[#DDD5C7] bg-[#F2EDE4]/70 p-4">
            <div>
              <label className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-[#5A5852] mb-1.5">
                <span>Width (mm)</span>
                <span className="text-[#111315]">
                  {product.min_width_mm}–{product.max_width_mm}
                </span>
              </label>
              <input
                type="number"
                min={product.min_width_mm}
                max={product.max_width_mm}
                value={widthMm}
                onChange={(e) => setWidthMm(Number(e.target.value))}
                className="w-full rounded-lg border border-[#D4CCB9] bg-white px-3 py-2 font-mono text-sm font-bold text-[#111315] focus:border-[#245C43] focus:outline-none"
              />
            </div>

            <div>
              <label className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-[#5A5852] mb-1.5">
                <span>Height (mm)</span>
                <span className="text-[#111315]">
                  {product.min_height_mm}–{product.max_height_mm}
                </span>
              </label>
              <input
                type="number"
                min={product.min_height_mm}
                max={product.max_height_mm}
                value={heightMm}
                onChange={(e) => setHeightMm(Number(e.target.value))}
                className="w-full rounded-lg border border-[#D4CCB9] bg-white px-3 py-2 font-mono text-sm font-bold text-[#111315] focus:border-[#245C43] focus:outline-none"
              />
            </div>

            <div>
              <label className="block font-mono text-[10px] uppercase tracking-wider text-[#5A5852] mb-1.5">
                Orientation
              </label>
              <div className="grid grid-cols-2 gap-1.5">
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
                    className={`rounded-lg py-2 text-xs font-semibold capitalize transition-colors cursor-pointer ${
                      orientation === o
                        ? "bg-[#111315] text-[#FAF8F4]"
                        : "bg-white border border-[#D4CCB9] text-[#5A5852]"
                    }`}
                  >
                    {o}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Substrate & Finish */}
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-mono text-[10px] uppercase tracking-wider text-[#5A5852] mb-1.5">
                Substrate / Material
              </label>
              <select
                value={config.materialId}
                onChange={(e) => setMaterialId(e.target.value)}
                className="w-full rounded-xl border border-[#D4CCB9] bg-white px-3.5 py-2.5 text-sm font-medium text-[#111315] focus:border-[#245C43] focus:outline-none"
              >
                {product.materials.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-mono text-[10px] uppercase tracking-wider text-[#5A5852] mb-1.5">
                Production Finish
              </label>
              <select
                value={config.finishId}
                onChange={(e) => setFinishId(e.target.value)}
                className="w-full rounded-xl border border-[#D4CCB9] bg-white px-3.5 py-2.5 text-sm font-medium text-[#111315] focus:border-[#245C43] focus:outline-none"
              >
                {product.finishes.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Quantity & Volume Tier Pills */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="font-mono text-[10px] uppercase tracking-wider text-[#5A5852]">
                Run Quantity &amp; Volume Tiers
              </label>
              {pricing.nextTier && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#C07A38]">
                  <Sparkles className="h-3 w-3" />+
                  {pricing.nextTier.unitsNeeded} units unlocks{" "}
                  {pricing.nextTier.discountPct}% off
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {product.quantity_presets.map((q) => {
                const tier = [...product.volume_tiers]
                  .sort((a, b) => b.min_qty - a.min_qty)
                  .find((t) => q >= t.min_qty);
                const selected = config.quantity === q;
                return (
                  <button
                    key={q}
                    type="button"
                    onClick={() => setQuantity(q)}
                    className={`rounded-xl px-3.5 py-2 font-mono text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                      selected
                        ? "bg-[#245C43] text-white shadow-sm"
                        : "border border-[#D4CCB9] bg-white text-[#111315] hover:border-[#245C43]"
                    }`}
                  >
                    <span>{q.toLocaleString()}</span>
                    {tier && tier.discount_pct > 0 && (
                      <span
                        className={`rounded px-1.5 py-0.5 text-[9px] ${
                          selected
                            ? "bg-white/20 text-white"
                            : "bg-[#245C43]/10 text-[#245C43]"
                        }`}
                      >
                        -{tier.discount_pct}%
                      </span>
                    )}
                  </button>
                );
              })}
              <input
                type="number"
                min={1}
                max={100000}
                value={quantity}
                onChange={(e) => setQuantity(Math.max(1, Number(e.target.value)))}
                aria-label="Custom quantity"
                className="w-24 rounded-xl border border-[#D4CCB9] bg-white px-3 py-2 font-mono text-xs font-bold text-[#111315] focus:border-[#245C43] focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Right: Dark Blueprint & Instant Quote Panel */}
        <div className="lg:col-span-5 min-w-0 flex flex-col justify-between bg-[#0E1012] p-5 sm:p-8 text-[#FAF8F4]">
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
              <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#C07A38]">
                Live Press Quote
              </span>
              {pricing.discountPct > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#245C43] px-2.5 py-0.5 font-mono text-[10px] font-bold text-white">
                  <Tag className="h-3 w-3" />
                  {pricing.discountPct}% VOLUME SAVING
                </span>
              )}
            </div>

            {/* Live Proportional Footprint Blueprint */}
            <div className="rounded-xl border border-white/10 bg-[#15181C] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <span className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-[#9A958C]">
                  <Ruler className="h-3 w-3 text-[#74C69D]" />
                  Proportional Die Preview
                </span>
                <div className="font-mono text-sm font-bold text-white">
                  {config.widthMm} × {config.heightMm} mm
                </div>
                <div className="font-mono text-[10px] text-[#74C69D]">
                  +{product.bleed_mm}mm bleed · {product.safe_margin_mm}mm safe
                </div>
              </div>
              <div className="flex h-24 w-full sm:w-36 items-center justify-center shrink-0">
                <div
                  style={{ width: `${blueprintW}px`, height: `${blueprintH}px` }}
                  className="relative flex items-center justify-center rounded-xs border border-dashed border-[#C07A38] bg-[#245C43]/20 transition-all duration-300"
                >
                  <div className="inset-1.5 absolute border border-dashed border-[#74C69D]/60" />
                  <span className="font-mono text-[9px] text-[#FAF8F4]">
                    {pricing.areaSqCm}cm²
                  </span>
                </div>
              </div>
            </div>

            {/* Price Readout */}
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <div>
                <span className="block font-mono text-[10px] uppercase tracking-wider text-[#9A958C]">
                  Total (VAT Inclusive)
                </span>
                <span className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
                  {formatGBP(pricing.totalIncVat)}
                </span>
              </div>
              <div className="text-left sm:text-right">
                <span className="block font-mono text-[10px] uppercase tracking-wider text-[#9A958C]">
                  Per Unit
                </span>
                <span className="font-mono text-lg font-bold text-[#74C69D]">
                  {formatGBP(pricing.unitPriceIncVat)}
                </span>
              </div>
            </div>

            <dl className="space-y-1.5 rounded-xl bg-white/5 p-3.5 font-mono text-[11px]">
              <div className="flex justify-between text-[#D4CFC7]">
                <dt>Pre-press Setup</dt>
                <dd>{formatGBP(pricing.setupFee)}</dd>
              </div>
              <div className="flex justify-between text-[#D4CFC7]">
                <dt>Subtotal (ex VAT)</dt>
                <dd>{formatGBP(pricing.subtotalExVat)}</dd>
              </div>
              <div className="flex justify-between text-[#9A958C]">
                <dt>VAT ({Math.round(pricing.vatRate * 100)}%)</dt>
                <dd>{formatGBP(pricing.vatAmount)}</dd>
              </div>
            </dl>
          </div>

          <div className="mt-6 space-y-2.5">
            <Link
              href={studioHref}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#245C43] px-5 py-3.5 text-sm font-semibold text-white hover:bg-[#2F7555] transition-all shadow-lg shadow-[#245C43]/30"
            >
              <Layers className="h-4 w-4" />
              Design Artwork &amp; Proof Now
              <ArrowRight className="h-4 w-4" />
            </Link>
            <p className="text-center font-mono text-[10px] uppercase tracking-wider text-[#8E8980]">
              Instant Proof v1 · Server-Side 300 DPI RIP
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
