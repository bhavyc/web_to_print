import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedActor } from "@/lib/supabase/auth";
import { createServerSupabase } from "@/lib/supabase/server";

const ProfileUpdateSchema = z.object({
  full_name: z.string().min(1).max(120),
  company_name: z.string().max(120).optional(),
  phone: z.string().max(40).optional(),
  shipping_address: z
    .object({
      line1: z.string().optional(),
      city: z.string().optional(),
      postcode: z.string().optional(),
      country: z.string().optional(),
    })
    .optional(),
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

  const { data } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", actor.id)
    .single();

  return NextResponse.json({ profile: data });
}

export async function PATCH(req: Request) {
  const actor = await getAuthenticatedActor();
  if (!actor) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const supabase = await createServerSupabase();
  if (!supabase) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  }

  const body = await req.json();
  const parsed = ProfileUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid profile details" }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("profiles")
    .update({
      full_name: parsed.data.full_name,
      company_name: parsed.data.company_name ?? "",
      phone: parsed.data.phone ?? "",
      shipping_address: parsed.data.shipping_address ?? {},
    })
    .eq("id", actor.id)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ profile: data });
}
