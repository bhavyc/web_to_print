import { revalidatePath } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import { getCatalogBundle } from "@/lib/catalog/queries";
import { buildCsvRowPreviewSvg, buildDesignSvg } from "@/lib/designer/svg-builder";
import { dispatchOrderNotification } from "@/lib/notifications/email";
import {
  buildXeroInvoicePayload,
  calculatePrice,
  normalizeConfiguration,
} from "@/lib/pricing/engine";
import { getAuthenticatedActor } from "@/lib/supabase/auth";
import {
  createAdminSupabase,
  createServerSupabase,
} from "@/lib/supabase/server";
import type {
  CsvMergePayload,
  DesignDocument,
  ProductConfiguration,
} from "@/types/print";

export async function POST(
  _req: NextRequest,
  ctx: RouteContext<"/api/orders/[id]/reorder">
) {
  const actor = await getAuthenticatedActor();
  if (!actor) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const { id } = await ctx.params;
  const supabase = await createServerSupabase();
  const adminDb = createAdminSupabase();
  if (!supabase || !adminDb) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  }

  const { data: sourceOrder, error } = await supabase
    .from("orders")
    .select("*")
    .eq("id", id)
    .eq("user_id", actor.id)
    .single();

  if (error || !sourceOrder) {
    return NextResponse.json({ error: "Source order not found" }, { status: 404 });
  }

  const catalog = await getCatalogBundle();
  const product = catalog.products.find((p) => p.id === sourceOrder.product_id);
  if (!product) {
    return NextResponse.json({ error: "Product no longer available" }, { status: 404 });
  }

  const config = normalizeConfiguration(
    product,
    sourceOrder.configuration as ProductConfiguration
  );
  const pricing = calculatePrice(product, config);
  const designDoc = sourceOrder.design_json as DesignDocument;
  const csvData = sourceOrder.csv_data as CsvMergePayload | null;

  const proofSvg =
    sourceOrder.artwork_mode === "designer"
      ? csvData?.rows?.length
        ? buildCsvRowPreviewSvg({
            product,
            config,
            design: designDoc,
            csvData,
            rowIndex: 0,
            showGuides: true,
          })
        : buildDesignSvg({
            product,
            config,
            design: designDoc,
            includeBleedAndMarks: true,
            showGuides: true,
            slugLabel: `REORDER PROOF v1 · ${config.widthMm}x${config.heightMm}mm`,
          })
      : null;

  const paymentReference = `REORD-${Date.now().toString(36).toUpperCase()}`;

  const { data: newOrder, error: insertErr } = await adminDb
    .from("orders")
    .insert({
      user_id: actor.id,
      product_id: product.id,
      saved_design_id: sourceOrder.saved_design_id,
      division_slug: sourceOrder.division_slug,
      product_name: product.name,
      status: "PROOF",
      configuration: config,
      design_json: designDoc,
      artwork_mode: sourceOrder.artwork_mode,
      uploaded_file_path: sourceOrder.uploaded_file_path,
      uploaded_file_name: sourceOrder.uploaded_file_name,
      csv_data: csvData,
      row_count: sourceOrder.row_count ?? 1,
      quantity: config.quantity,
      unit_price_ex_vat: pricing.unitPriceExVat,
      discount_pct: pricing.discountPct,
      subtotal_ex_vat: pricing.subtotalExVat,
      vat_rate: pricing.vatRate,
      vat_amount: pricing.vatAmount,
      total_inc_vat: pricing.totalIncVat,
      currency: "GBP",
      payment_status: "paid",
      payment_provider: "demo_card",
      payment_reference: paymentReference,
      shipping_address: sourceOrder.shipping_address ?? {},
      customer_notes: `One-click reorder from ${sourceOrder.order_number}`,
    })
    .select("*")
    .single();

  if (insertErr || !newOrder) {
    return NextResponse.json(
      { error: insertErr?.message || "Reorder failed" },
      { status: 500 }
    );
  }

  const xeroPayload = buildXeroInvoicePayload({
    orderNumber: newOrder.order_number,
    customerEmail: actor.email,
    customerName: actor.fullName,
    product,
    config,
    pricing,
  });

  await adminDb
    .from("orders")
    .update({ xero_payload: xeroPayload })
    .eq("id", newOrder.id);

  const { data: proof } = await adminDb
    .from("proofs")
    .insert({
      order_id: newOrder.id,
      version_number: 1,
      version_label: "v1",
      status: "pending_review",
      preview_svg: proofSvg,
      snapshot_json: {
        reorderedFrom: sourceOrder.order_number,
        configuration: config,
        designJson: designDoc,
      },
      created_by: actor.id,
    })
    .select("*")
    .single();

  if (proof) {
    await adminDb.from("proof_approval_logs").insert({
      order_id: newOrder.id,
      proof_id: proof.id,
      version_label: "v1",
      action: "submitted",
      actor_id: actor.id,
      actor_email: actor.email,
      actor_role: actor.role,
      comment: `One-click reorder cloned from ${sourceOrder.order_number}.`,
    });
  }

  await dispatchOrderNotification({
    orderId: newOrder.id,
    orderNumber: newOrder.order_number,
    recipientEmail: actor.email,
    eventType: "order_confirmed",
    subject: `Reorder ${newOrder.order_number} Placed (Ref ${sourceOrder.order_number})`,
    bodyPreview: `Your one-click reorder of ${config.quantity}x ${product.name} is confirmed. Review Proof v1 to release it to press.`,
  });

  revalidatePath("/dashboard");
  revalidatePath("/admin");

  return NextResponse.json({ order: newOrder, proof }, { status: 201 });
}
