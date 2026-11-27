import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCatalogBundle } from "@/lib/catalog/queries";
import { evaluatePrintReadiness } from "@/lib/designer/constraints";
import { buildDesignSvg } from "@/lib/designer/svg-builder";
import { normalizeConfiguration } from "@/lib/pricing/engine";
import { getAuthenticatedActor } from "@/lib/supabase/auth";
import { createServerSupabase } from "@/lib/supabase/server";
import type { DesignDocument } from "@/types/print";

const SaveDesignSchema = z.object({
  id: z.string().uuid().optional(),
  productId: z.string().uuid(),
  templateId: z.string().uuid().nullable().optional(),
  title: z.string().min(2).max(120),
  configuration: z.object({
    widthMm: z.number(),
    heightMm: z.number(),
    orientation: z.enum(["landscape", "portrait"]),
    materialId: z.string(),
    finishId: z.string(),
    quantity: z.number().int().min(1),
  }),
  designJson: z.any(),
  artworkMode: z.enum(["designer", "upload"]).default("designer"),
  uploadedFilePath: z.string().nullable().optional(),
  uploadedFileName: z.string().nullable().optional(),
});

export async function GET() {
  const actor = await getAuthenticatedActor();
  if (!actor) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const supabase = await createServerSupabase();
  if (!supabase) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  }

  const { data, error } = await supabase
    .from("saved_designs")
    .select("*, products(name, slug, division_id)")
    .eq("user_id", actor.id)
    .order("updated_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ designs: data ?? [] });
}

export async function POST(req: Request) {
  const actor = await getAuthenticatedActor();
  if (!actor) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const supabase = await createServerSupabase();
  if (!supabase) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  }

  const body = await req.json();
  const parsed = SaveDesignSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid saved design payload", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const catalog = await getCatalogBundle();
  const product = catalog.products.find((p) => p.id === parsed.data.productId);
  if (!product) {
    return NextResponse.json({ error: "Product not found" }, { status: 404 });
  }

  const config = normalizeConfiguration(product, parsed.data.configuration);
  const designDoc = parsed.data.designJson as DesignDocument;
  const readiness = evaluatePrintReadiness({
    product,
    config,
    design: designDoc,
    artworkMode: parsed.data.artworkMode,
    uploadedFileName: parsed.data.uploadedFileName,
  });

  const previewSvg =
    parsed.data.artworkMode === "designer"
      ? buildDesignSvg({
          product,
          config,
          design: designDoc,
          includeBleedAndMarks: false,
          showGuides: false,
        })
      : null;

  const payload = {
    user_id: actor.id,
    product_id: product.id,
    template_id: parsed.data.templateId ?? null,
    title: parsed.data.title,
    configuration: config,
    design_json: designDoc,
    artwork_mode: parsed.data.artworkMode,
    uploaded_file_path: parsed.data.uploadedFilePath ?? null,
    uploaded_file_name: parsed.data.uploadedFileName ?? null,
    print_readiness_score: readiness.score,
    preview_svg: previewSvg,
    updated_at: new Date().toISOString(),
  };

  if (parsed.data.id) {
    const { data, error } = await supabase
      .from("saved_designs")
      .update(payload)
      .eq("id", parsed.data.id)
      .eq("user_id", actor.id)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    revalidatePath("/dashboard");
    return NextResponse.json({ design: data, readiness });
  }

  const { data, error } = await supabase
    .from("saved_designs")
    .insert(payload)
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  revalidatePath("/dashboard");
  return NextResponse.json({ design: data, readiness }, { status: 201 });
}
