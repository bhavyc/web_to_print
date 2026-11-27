"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import type { Division, GalleryItem, Product } from "@/types/print";

export function LiveWorkGallery({
  divisions,
  products,
  items,
}: {
  divisions: Division[];
  products: Product[];
  items: GalleryItem[];
}) {
  const [activeDivisionId, setActiveDivisionId] = useState<string>("ALL");

  const filtered = useMemo(() => {
    if (activeDivisionId === "ALL") return items;
    return items.filter((i) => i.division_id === activeDivisionId);
  }, [items, activeDivisionId]);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar sm:flex-wrap sm:overflow-visible sm:pb-0">
        <button
          type="button"
          onClick={() => setActiveDivisionId("ALL")}
          className={`shrink-0 rounded-full px-4 py-1.5 font-mono text-[11px] uppercase tracking-wider transition-all cursor-pointer ${
            activeDivisionId === "ALL"
              ? "bg-[#111315] text-[#FAF8F4] shadow-xs"
              : "border border-[#D8D0C2] bg-[#FAF8F4] text-[#5A5852] hover:border-[#111315]"
          }`}
        >
          All 6 Divisions
        </button>
        {divisions.map((div) => (
          <button
            key={div.id}
            type="button"
            onClick={() => setActiveDivisionId(div.id)}
            className={`shrink-0 rounded-full px-4 py-1.5 font-mono text-[11px] uppercase tracking-wider transition-all cursor-pointer ${
              activeDivisionId === div.id
                ? "bg-[#245C43] text-white shadow-xs"
                : "border border-[#D8D0C2] bg-[#FAF8F4] text-[#5A5852] hover:border-[#245C43]"
            }`}
          >
            {div.name}
          </button>
        ))}
      </div>

      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((item) => {
          const div = divisions.find((d) => d.id === item.division_id);
          const prod = products.find((p) => p.id === item.product_id);
          return (
            <article
              key={item.id}
              className="group flex flex-col justify-between rounded-2xl border border-[#DDD5C7] bg-[#FAF8F4] overflow-hidden hover:border-[#111315] hover:shadow-xl transition-all duration-200"
            >
              {/* Tactile Print Studio Table Stage */}
              <div className="relative bg-press-dots bg-[#EAE3D7] p-5 border-b border-[#DDD5C7]">
                {/* Physical Specimen Sheet with Crop Marks & Depth */}
                <div
                  className="relative flex h-40 flex-col justify-between rounded-lg p-4 shadow-md ring-1 ring-black/10 transition-transform duration-300 group-hover:-translate-y-0.5"
                  style={{
                    backgroundColor: item.preview_config.bg,
                    color: item.preview_config.fg,
                  }}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className="rounded px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-widest text-white"
                      style={{ backgroundColor: item.preview_config.accent }}
                    >
                      {div?.badge_code ?? "SPEC"}
                    </span>
                    <span className="font-mono text-[10px] opacity-75">
                      {item.dimensions_mm}
                    </span>
                  </div>

                  <div className="my-auto">
                    <div className="font-display text-3xl font-bold tracking-tight leading-none">
                      {item.preview_config.code}
                    </div>
                    <div className="mt-1.5 font-mono text-[10px] uppercase tracking-[0.18em] opacity-80">
                      {item.preview_config.headline}
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-current/15 pt-2 font-mono text-[9px] opacity-70">
                    <span>{item.client_label}</span>
                    <span>300 DPI · BLEED OK</span>
                  </div>
                </div>
              </div>

              <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                <div>
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[#245C43] font-semibold">
                    {div?.name}
                  </span>
                  <h3 className="mt-1 font-display text-base font-bold text-[#111315]">
                    {item.title}
                  </h3>
                  <p className="mt-1 text-xs text-[#5A5852]">
                    {item.specs_summary}
                  </p>
                </div>

                <div className="flex items-center justify-between border-t border-[#EAE3D7] pt-3">
                  <span className="font-mono text-[11px] text-[#5A5852]">
                    {item.material_name}
                  </span>
                  {prod && (
                    <Link
                      href={`/studio/${prod.slug}`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#245C43] group-hover:underline"
                    >
                      Load Spec
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
