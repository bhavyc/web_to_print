import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedActor } from "@/lib/supabase/auth";
import { createAdminSupabase } from "@/lib/supabase/server";

const UpdateUserRoleSchema = z.object({
  userId: z.string().uuid(),
  role: z.enum(["customer", "admin"]),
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

  const { data, error } = await adminDb
    .from("profiles")
    .select("id, email, full_name, company_name, role, created_at")
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ users: data ?? [] });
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
  const parsed = UpdateUserRoleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid user role update" }, { status: 400 });
  }

  const { data, error } = await adminDb
    .from("profiles")
    .update({ role: parsed.data.role })
    .eq("id", parsed.data.userId)
    .select("id, email, full_name, role")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ user: data });
}
