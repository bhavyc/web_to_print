import { NextResponse } from "next/server";
import { z } from "zod";
import { dispatchOrderNotification } from "@/lib/notifications/email";
import { getAuthenticatedActor } from "@/lib/supabase/auth";
import { createAdminSupabase } from "@/lib/supabase/server";
import { PIPELINE_STAGES } from "@/types/print";

const UpdateOrderSchema = z.object({
  orderId: z.string().uuid(),
  status: z.enum(["QUOTE", "ORDER", "ARTWORK", "PROOF", "PRODUCTION", "COMPLETED"]).optional(),
  isArchived: z.boolean().optional(),
  note: z.string().max(500).optional(),
});

export async function GET(req: Request) {
  const actor = await getAuthenticatedActor();
  if (!actor || actor.role !== "admin") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const adminDb = createAdminSupabase();
  if (!adminDb) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  }

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status");
  const division = searchParams.get("division");
  const queryText = searchParams.get("q")?.trim().toLowerCase();
  const archived = searchParams.get("archived") === "true";

  let query = adminDb
    .from("orders")
    .select(
      `
      *,
      profiles:user_id (id, full_name, email, company_name),
      proofs (id, version_number, version_label, status, preview_svg, created_at),
      proof_approval_logs (id, version_label, action, actor_email, actor_role, comment, created_at),
      production_files (id, output_folder, file_name, file_type, row_index, file_size_bytes, dpi, bleed_mm, created_at),
      order_status_history (id, from_status, to_status, changed_by_email, note, created_at)
    `
    )
    .eq("is_archived", archived)
    .order("created_at", { ascending: false });

  if (status && status !== "ALL") {
    query = query.eq("status", status);
  }
  if (division && division !== "ALL") {
    query = query.eq("division_slug", division);
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  let filtered = data ?? [];
  if (queryText) {
    filtered = filtered.filter((o) => {
      const prof = o.profiles as { full_name?: string; email?: string } | null;
      const hay = `${o.order_number} ${o.product_name} ${o.division_slug} ${prof?.full_name ?? ""} ${prof?.email ?? ""}`.toLowerCase();
      return hay.includes(queryText);
    });
  }

  return NextResponse.json({ orders: filtered, stages: PIPELINE_STAGES });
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
  const parsed = UpdateOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid update payload" }, { status: 400 });
  }

  const { data: order } = await adminDb
    .from("orders")
    .select("*, proofs(status), profiles:user_id(email)")
    .eq("id", parsed.data.orderId)
    .single();

  if (!order) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  // Enforce approval gate before entering PRODUCTION or COMPLETED
  if (
    (parsed.data.status === "PRODUCTION" || parsed.data.status === "COMPLETED") &&
    !(order.proofs as { status: string }[] | undefined)?.some(
      (p) => p.status === "approved"
    )
  ) {
    return NextResponse.json(
      {
        error:
          "Approval gate active: an approved proof is required before advancing to PRODUCTION or COMPLETED.",
      },
      { status: 409 }
    );
  }

  const updates: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };
  if (parsed.data.status) updates.status = parsed.data.status;
  if (parsed.data.isArchived !== undefined) {
    updates.is_archived = parsed.data.isArchived;
  }

  const { data: updated, error } = await adminDb
    .from("orders")
    .update(updates)
    .eq("id", order.id)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (parsed.data.status && parsed.data.status !== order.status) {
    await adminDb.from("order_status_history").insert({
      order_id: order.id,
      from_status: order.status,
      to_status: parsed.data.status,
      changed_by: actor.id,
      changed_by_email: actor.email,
      note:
        parsed.data.note ||
        `Pipeline advanced from ${order.status} to ${parsed.data.status}.`,
    });

    const ownerEmail = (order.profiles as { email?: string } | null)?.email;
    if (ownerEmail) {
      await dispatchOrderNotification({
        orderId: order.id,
        orderNumber: order.order_number,
        recipientEmail: ownerEmail,
        eventType:
          parsed.data.status === "COMPLETED"
            ? "order_completed"
            : "status_updated",
        subject: `Order ${order.order_number} Update: ${parsed.data.status}`,
        bodyPreview: `Your order status has moved to ${parsed.data.status}. ${parsed.data.note ?? ""}`,
      });
    }
  }

  return NextResponse.json({ order: updated });
}
