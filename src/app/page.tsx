import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  FileSpreadsheet,
  Lock,
  Printer,
  RotateCcw,
  Ruler,
} from "lucide-react";
import { InstantCalculator } from "@/components/home/InstantCalculator";
import { LiveWorkGallery } from "@/components/home/LiveWorkGallery";
import { DivisionArtwork } from "@/components/ui/DivisionArtwork";
import { getCatalogBundle } from "@/lib/catalog/queries";

export default async function HomePage() {
  const catalog = await getCatalogBundle();

  return (
    <div className="flex flex-col">
      {/* HERO: Boutique-Industrial Press Studio Showcase */}
      <section className="relative overflow-hidden border-b border-[#DDD5C7] bg-[#0E1012] text-[#FAF8F4]">
        {/* Ambient technical light & subtle grid */}
        <div
          className="pointer-events-none absolute inset-0 opacity-30"
          style={{
            backgroundImage:
              "linear-gradient(to right, rgba(255,255,255,0.05) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.05) 1px, transparent 1px)",
            backgroundSize: "48px 48px",
          }}
        />
        <div className="pointer-events-none absolute -right-28 -top-28 h-[420px] w-[420px] rounded-full bg-[#245C43]/30 blur-[110px]" />
        <div className="pointer-events-none absolute -bottom-24 left-10 h-64 w-64 rounded-full bg-[#C07A38]/20 blur-[90px]" />

        <div className="relative mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-20 lg:px-8">
          <div className="grid gap-8 sm:gap-12 lg:grid-cols-12 lg:items-center">
            {/* Left Copy */}
            <div className="lg:col-span-7 min-w-0 space-y-5 sm:space-y-6">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3.5 py-1 font-mono text-[11px] uppercase tracking-[0.2em] text-[#D8E2DC]">
                  <span className="h-2 w-2 rounded-full bg-[#52B788]" />
                  Six Print Divisions · One Owned Platform
                </span>
                {/* CMYK + Spot registration strip */}
                <div className="hidden sm:flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-2.5 py-1">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#00AEEF]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#EC008C]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#FFF200]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#245C43]" />
                  <span className="ml-1 font-mono text-[9px] text-[#A8A39A]">
                    300 DPI RIP
                  </span>
                </div>
              </div>

              <h1 className="font-display text-4xl font-bold tracking-tight sm:text-5xl lg:text-6xl leading-[1.03]">
                Custom print engineered{" "}
                <span className="font-serif italic font-normal text-[#74C69D]">
                  inside the lines.
                </span>
              </h1>

              <p className="max-w-xl text-base sm:text-lg text-[#C7C2B9] leading-relaxed">
                Configure exact millimetre specs, design inside locked printable
                zones, merge CSV athlete &amp; batch rosters, and approve
                versioned proofs that unlock automated production files.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link
                  href="/studio/tyvek-race-bibs"
                  className="inline-flex items-center gap-2 rounded-xl bg-[#245C43] px-6 py-3.5 text-sm font-semibold text-white hover:bg-[#2F7555] transition-all shadow-lg shadow-[#245C43]/25"
                >
                  Open Print Studio
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <a
                  href="#calculator"
                  className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/5 px-5 py-3.5 text-sm font-medium text-[#FAF8F4] hover:bg-white/10 transition-colors"
                >
                  Live Price Calculator
                </a>
                <Link
                  href="/login"
                  className="inline-flex items-center gap-1.5 px-3 py-3 font-mono text-xs uppercase tracking-wider text-[#C07A38] hover:text-[#E09B56] transition-colors"
                >
                  Demo Accounts <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              {/* Technical Trust Strip */}
              <div className="grid grid-cols-3 gap-4 border-t border-white/10 pt-6 max-w-lg">
                <div>
                  <span className="block font-display text-2xl font-bold text-white">
                    6
                  </span>
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[#9A958C]">
                    Print Divisions
                  </span>
                </div>
                <div>
                  <span className="block font-display text-2xl font-bold text-white">
                    ±0.1mm
                  </span>
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[#9A958C]">
                    Bleed &amp; TrimBox
                  </span>
                </div>
                <div>
                  <span className="block font-display text-2xl font-bold text-white">
                    v1 → vN
                  </span>
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[#9A958C]">
                    Proof Gate
                  </span>
                </div>
              </div>
            </div>

            {/* Right Visual: Layered Physical Print Specimen Deck */}
            <div className="lg:col-span-5 min-w-0">
              <div className="relative mx-auto max-w-md space-y-3.5">
                {/* Top Specimen: Marathon Bib with Crop Marks */}
                <div className="relative rounded-2xl border border-white/15 bg-[#FAF8F4] p-4 sm:p-5 text-[#111315] shadow-2xl">
                  {/* Printer crop marks */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4DDD1] pb-2.5 mb-3">
                    <span className="font-mono text-[10px] uppercase tracking-widest text-[#245C43] font-bold">
                      PROOF v1 · TYVEK 105GSM
                    </span>
                    <span className="rounded bg-[#111315] px-2 py-0.5 font-mono text-[9px] text-[#FAF8F4]">
                      210 × 150 MM
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-mono text-[10px] uppercase tracking-wider text-[#C07A38]">
                        DIGITAL HEROES TRAIL 50K
                      </div>
                      <div className="font-display text-4xl sm:text-5xl font-bold tracking-tighter leading-none mt-1">
                        1042
                      </div>
                      <div className="mt-2 font-mono text-[11px] sm:text-xs font-semibold text-[#245C43] truncate">
                        ELENA ROSTOVA · ELITE W
                      </div>
                    </div>
                    <div className="shrink-0 rounded-xl border border-dashed border-[#245C43]/50 bg-[#245C43]/10 p-2.5 sm:p-3 text-center">
                      <CheckCircle2 className="mx-auto h-4 w-4 sm:h-5 sm:w-5 text-[#245C43]" />
                      <span className="mt-1 block font-mono text-[9px] font-bold text-[#245C43]">
                        SAFE ZONE
                        <br />
                        LOCKED
                      </span>
                    </div>
                  </div>
                </div>

                {/* Bottom Two Mini Specimens Side by Side */}
                <div className="grid grid-cols-2 gap-3.5">
                  <div className="rounded-xl border border-white/15 bg-[#1B1F23] p-4 shadow-lg">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-mono text-[9px] uppercase tracking-widest text-[#C07A38]">
                        MTB ENDURO
                      </span>
                      <span className="h-1.5 w-4 rounded-full bg-white/30" />
                    </div>
                    <div className="font-display text-2xl font-bold text-white">
                      #217
                    </div>
                    <div className="mt-1 font-mono text-[10px] text-[#A8A39A]">
                      1.2mm PP · Zip Slots
                    </div>
                  </div>

                  <div className="rounded-xl border border-white/15 bg-[#245C43] p-4 text-white shadow-lg">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-mono text-[9px] uppercase tracking-widest text-[#D8E2DC]">
                        CSV MERGE
                      </span>
                      <FileSpreadsheet className="h-3.5 w-3.5 text-[#D8E2DC]" />
                    </div>
                    <div className="font-display text-2xl font-bold">
                      1-Click
                    </div>
                    <div className="mt-1 font-mono text-[10px] text-[#D8E2DC]">
                      Per-Row PDF + PNG ZIP
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* EQUAL-WEIGHT 6-DIVISION PRODUCT HUB (§04, §12) */}
      <section
        id="divisions"
        className="mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 lg:px-8"
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#245C43] font-semibold">
              § 01 · SIX DIVISIONS, ONE PLATFORM
            </span>
            <h2 className="mt-1.5 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#111315]">
              Product{" "}
              <span className="font-serif italic font-normal text-[#245C43]">
                division
              </span>{" "}
              hub.
            </h2>
          </div>
          <p className="max-w-md text-sm text-[#5A5852]">
            Six equal-weight manufacturing lines powered by parameter-driven
            product specs — zero SKU bloat.
          </p>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {catalog.divisions.map((div) => {
            const prod = catalog.products.find((p) => p.division_id === div.id);
            return (
              <Link
                key={div.id}
                href={`/studio/${prod?.slug ?? div.slug}`}
                className="group flex flex-col justify-between rounded-2xl border border-[#DDD5C7] bg-[#FAF8F4] overflow-hidden hover:border-[#111315] hover:-translate-y-1 hover:shadow-xl transition-all duration-200"
              >
                {/* Bespoke Die-Line Specimen Header */}
                <div className="relative h-36 border-b border-[#E7E0D4] bg-press-dots bg-[#F4EFE6] px-4 py-3">
                  <div className="absolute left-3.5 top-3 flex items-center gap-1.5">
                    <span
                      className="rounded px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-widest text-white"
                      style={{ backgroundColor: div.accent_color }}
                    >
                      {div.badge_code}
                    </span>
                  </div>
                  <div className="absolute right-3.5 top-3 font-mono text-[10px] text-[#5A5852]">
                    {prod
                      ? `${prod.min_width_mm}–${prod.max_width_mm}mm`
                      : "Dynamic"}
                  </div>
                  <div className="h-full pt-4 transition-transform duration-300 group-hover:scale-[1.03]">
                    <DivisionArtwork
                      slug={div.slug}
                      accentColor={div.accent_color}
                    />
                  </div>
                </div>

                {/* Card Copy */}
                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div>
                    <h3 className="font-display text-xl font-bold text-[#111315] group-hover:text-[#245C43] transition-colors">
                      {div.name}
                    </h3>
                    <p className="mt-0.5 text-xs font-semibold text-[#C07A38]">
                      {div.tagline}
                    </p>
                    <p className="mt-2 text-xs text-[#5A5852] leading-relaxed">
                      {div.description}
                    </p>
                  </div>

                  <div className="flex items-center justify-between border-t border-[#EAE3D7] pt-3.5 text-xs font-semibold text-[#111315]">
                    <span className="font-mono text-[11px] text-[#5A5852]">
                      {prod?.supports_csv_merge
                        ? "Designer + CSV Merge"
                        : "Precision Die Designer"}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[#245C43] group-hover:translate-x-1 transition-transform">
                      Configure <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* LIVE INSTANT-PRICE CALCULATOR (§05, §12) */}
      <section
        id="calculator"
        className="border-y border-[#DDD5C7] bg-drafting-grid py-16"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-8 max-w-2xl">
            <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#245C43] font-semibold">
              § 02 · TRANSPARENT TRANSACTIONAL PRICING
            </span>
            <h2 className="mt-1.5 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#111315]">
              Instant{" "}
              <span className="font-serif italic font-normal text-[#245C43]">
                live-spec
              </span>{" "}
              calculator.
            </h2>
            <p className="mt-2 text-sm text-[#5A5852]">
              No quote forms, no waiting. Dial in exact millimetre dimensions,
              substrate, finish, and volume tiers with a live proportional
              footprint preview.
            </p>
          </div>

          <InstantCalculator
            divisions={catalog.divisions}
            products={catalog.products}
          />
        </div>
      </section>

      {/* GALLERY OF REAL WORK ORGANISED BY PRODUCT FAMILY (§01, §12) */}
      <section
        id="gallery"
        className="mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 lg:px-8"
      >
        <div className="mb-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#245C43] font-semibold">
              § 03 · PRODUCTION SPECIMENS
            </span>
            <h2 className="mt-1.5 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#111315]">
              Gallery of{" "}
              <span className="font-serif italic font-normal text-[#245C43]">
                real press
              </span>{" "}
              work.
            </h2>
          </div>
          <p className="max-w-md text-sm text-[#5A5852]">
            Filter live manufacturing runs by product family and launch any spec
            straight into the studio.
          </p>
        </div>

        <LiveWorkGallery
          divisions={catalog.divisions}
          products={catalog.products}
          items={catalog.gallery}
        />
      </section>

      {/* WORKFLOW & ARCHITECTURE STRIP */}
      <section className="border-t border-[#DDD5C7] bg-[#FAF8F4] py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-6 md:grid-cols-4">
            <div className="rounded-xl border border-[#E5DDD0] bg-white p-5 space-y-2">
              <Ruler className="h-5 w-5 text-[#245C43]" />
              <h3 className="font-display text-base font-bold">
                Print-Area Constraints
              </h3>
              <p className="text-xs text-[#5A5852] leading-relaxed">
                Layers lock strictly to safe margins with live bleed &amp; trim
                guides so unprintable artwork cannot be submitted.
              </p>
            </div>
            <div className="rounded-xl border border-[#E5DDD0] bg-white p-5 space-y-2">
              <FileSpreadsheet className="h-5 w-5 text-[#C07A38]" />
              <h3 className="font-display text-base font-bold">
                CSV Variable-Data Merge
              </h3>
              <p className="text-xs text-[#5A5852] leading-relaxed">
                Upload athlete or award rosters. Server-side shrink-to-fit &amp;
                tracking rules generate one print-ready file per row.
              </p>
            </div>
            <div className="rounded-xl border border-[#E5DDD0] bg-white p-5 space-y-2">
              <Lock className="h-5 w-5 text-[#245C43]" />
              <h3 className="font-display text-base font-bold">
                Versioned Proof Gate
              </h3>
              <p className="text-xs text-[#5A5852] leading-relaxed">
                Every proof revision (v1, v2…) is audit-logged. Production files
                unlock only after explicit customer approval.
              </p>
            </div>
            <div className="rounded-xl border border-[#E5DDD0] bg-white p-5 space-y-2">
              <div className="flex items-center gap-2 text-[#111315]">
                <Printer className="h-5 w-5 text-[#245C43]" />
                <RotateCcw className="h-4 w-4 text-[#C07A38]" />
              </div>
              <h3 className="font-display text-base font-bold">
                One-Click Reorder &amp; Xero
              </h3>
              <p className="text-xs text-[#5A5852] leading-relaxed">
                Saved designs, VAT PDF invoices, Xero-ready exports, and a
                6-stage production console from Quote to Completed.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
