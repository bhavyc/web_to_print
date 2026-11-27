import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { PrintStudio } from "@/components/studio/PrintStudio";
import { getCatalogBundle, getProductBySlug } from "@/lib/catalog/queries";
import { getAuthenticatedActor } from "@/lib/supabase/auth";
import { createServerSupabase } from "@/lib/supabase/server";
import type { DesignDocument, Orientation } from "@/types/print";

async function StudioLoader({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  await connection();
  const { slug } = await params;
  const sp = await searchParams;

  const [{ product }, catalog, actor] = await Promise.all([
    getProductBySlug(slug),
    getCatalogBundle(),
    getAuthenticatedActor(),
  ]);

  if (!product) {
    notFound();
  }

  const parseNum = (v: string | string[] | undefined) => {
    const n = Number(Array.isArray(v) ? v[0] : v);
    return Number.isFinite(n) && n > 0 ? n : undefined;
  };
  const parseStr = (v: string | string[] | undefined) =>
    Array.isArray(v) ? v[0] : v;

  const designId = parseStr(sp.designId);
  let initialDesign: DesignDocument | null = null;
  let initialDesignTitle: string | null = null;

  if (designId && actor) {
    const supabase = await createServerSupabase();
    if (supabase) {
      const { data: saved } = await supabase
        .from("saved_designs")
        .select("title, design_json")
        .eq("id", designId)
        .eq("user_id", actor.id)
        .single();
      if (saved?.design_json) {
        initialDesign = saved.design_json as DesignDocument;
        initialDesignTitle = saved.title;
      }
    }
  }

  const orientationVal = parseStr(sp.o);
  const initialQuery = {
    w: parseNum(sp.w),
    h: parseNum(sp.h),
    o:
      orientationVal === "portrait" || orientationVal === "landscape"
        ? (orientationVal as Orientation)
        : undefined,
    m: parseStr(sp.m),
    f: parseStr(sp.f),
    q: parseNum(sp.q),
  };

  return (
    <PrintStudio
      key={`${product.id}-${designId ?? "fresh"}`}
      divisions={catalog.divisions}
      products={catalog.products}
      templates={catalog.templates}
      initialProduct={product}
      initialQuery={initialQuery}
      initialDesign={initialDesign}
      initialDesignTitle={initialDesignTitle}
      isAuthenticated={Boolean(actor)}
      userEmail={actor?.email ?? null}
      stripeEnabled={Boolean(process.env.STRIPE_SECRET_KEY)}
    />
  );
}

export default function StudioPage(props: PageProps<"/studio/[slug]">) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 font-mono text-xs text-[#5B5A55]">
          Loading Parametric Studio & Print Engine...
        </div>
      }
    >
      <StudioLoader params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}
