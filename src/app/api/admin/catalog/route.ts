import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedActor } from "@/lib/supabase/auth";
import { createAdminSupabase } from "@/lib/supabase/server";

const UpdateProductSchema = z.object({
  target: z.literal("product").optional(),
  id: z.string().uuid(),
  base_setup_fee: z.number().min(0).optional(),
  rate_per_sq_cm: z.number().min(0).optional(),
  min_width_mm: z.number().int().min(5).optional(),
  max_width_mm: z.number().int().max(3000).optional(),
  min_height_mm: z.number().int().min(5).optional(),
  max_height_mm: z.number().int().max(3000).optional(),
  bleed_mm: z.number().min(0).max(20).optional(),
  safe_margin_mm: z.number().min(1).max(30).optional(),
  is_active: z.boolean().optional(),
});

const UpdateTemplateSchema = z.object({
  target: z.literal("template"),
  id: z.string().uuid(),
  name: z.string().min(2).max(120).optional(),
  background_color: z.string().min(4).max(20).optional(),
  accent_color: z.string().min(4).max(20).optional(),
  is_active: z.boolean().optional(),
});

export async function GET() {
  const actor = await getAuthenticatedActor();
  if (!actor || actor.role !== "admin") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const adminDb = createAdminSupabase();
  if (!adminDb) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  }

  const [divisions, products, templates] = await Promise.all([
    adminDb.from("divisions").select("*").order("sort_order"),
    adminDb.from("products").select("*").order("name"),
    adminDb.from("templates").select("*").order("name"),
  ]);

  return NextResponse.json({
    divisions: divisions.data ?? [],
    products: products.data ?? [],
    templates: templates.data ?? [],
  });
}

export async function PATCH(req: Request) {
  const actor = await getAuthenticatedActor();
  if (!actor || actor.role !== "admin") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const adminDb = createAdminSupabase();
  if (!adminDb) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  }

  const body = await req.json();

  if (body?.target === "template") {
    const tplParsed = UpdateTemplateSchema.safeParse(body);
    if (!tplParsed.success) {
      return NextResponse.json({ error: "Invalid template update" }, { status: 400 });
    }
    const { id, target: _t, ...fields } = tplParsed.data;
    void _t;
    const { data, error } = await adminDb
      .from("templates")
      .update(fields)
      .eq("id", id)
      .select("*")
      .single();
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    revalidateTag("catalog", "max");
    return NextResponse.json({ template: data });
  }

  const parsed = UpdateProductSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid product configuration" }, { status: 400 });
  }

  const { id, target: _p, ...fields } = parsed.data;
  void _p;
  const { data, error } = await adminDb
    .from("products")
    .update({ ...fields, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  revalidateTag("catalog", "max");
  return NextResponse.json({ product: data });
}
