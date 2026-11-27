import { NextResponse, type NextRequest } from "next/server";
import { getCatalogBundle } from "@/lib/catalog/queries";
import { generateInvoicePdf } from "@/lib/print-engine/generator";
import { getAuthenticatedActor } from "@/lib/supabase/auth";
import { createAdminSupabase } from "@/lib/supabase/server";
import type { ProductConfiguration } from "@/types/print";

export async function GET(
  _req: NextRequest,
  ctx: RouteContext<"/api/orders/[id]/invoice">
) {
  const actor = await getAuthenticatedActor();
  if (!actor) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const { id } = await ctx.params;
  const adminDb = createAdminSupabase();
  if (!adminDb) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  }

  const { data: order } = await adminDb
    .from("orders")
    .select("*, profiles(full_name, email)")
    .eq("id", id)
    .single();

  if (!order) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  if (actor.role !== "admin" && order.user_id !== actor.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const catalog = await getCatalogBundle();
  const product = catalog.products.find((p) => p.id === order.product_id);
  const config = order.configuration as ProductConfiguration;
  const materialName =
    product?.materials.find((m) => m.id === config.materialId)?.name ??
    config.materialId;
  const finishName =
    product?.finishes.find((f) => f.id === config.finishId)?.name ??
    config.finishId;

  const ownerProfile = order.profiles as {
    full_name?: string;
    email?: string;
  } | null;

  const pdfBuffer = await generateInvoicePdf({
    orderNumber: order.order_number,
    createdAt: order.created_at,
    customerName: ownerProfile?.full_name || actor.fullName,
    customerEmail: ownerProfile?.email || actor.email,
    productName: order.product_name,
    config,
    materialName,
    finishName,
    subtotalExVat: Number(order.subtotal_ex_vat),
    vatRate: Number(order.vat_rate),
    vatAmount: Number(order.vat_amount),
    totalIncVat: Number(order.total_inc_vat),
    discountPct: Number(order.discount_pct),
    paymentStatus: order.payment_status,
    paymentReference: order.payment_reference ?? "CARD",
  });

  return new NextResponse(new Uint8Array(pdfBuffer), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${order.order_number}_Invoice.pdf"`,
    },
  });
}
