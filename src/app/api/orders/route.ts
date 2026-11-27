import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import Stripe from "stripe";
import { z } from "zod";
import { getCatalogBundle } from "@/lib/catalog/queries";
import { buildDesignSvg, buildCsvRowPreviewSvg } from "@/lib/designer/svg-builder";
import { evaluatePrintReadiness } from "@/lib/designer/constraints";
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
import type { CsvMergePayload, DesignDocument } from "@/types/print";

const CreateOrderSchema = z.object({
  productId: z.string().uuid(),
  designTitle: z.string().min(1).max(120).optional(),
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
  csvData: z
    .object({
      headers: z.array(z.string()),
      rows: z.array(z.record(z.string(), z.string())),
      columnMapping: z.record(z.string(), z.string()),
    })
    .nullable()
    .optional(),
  shippingAddress: z
    .object({
      line1: z.string().min(2),
      city: z.string().min(2),
      postcode: z.string().min(2),
      country: z.string().default("United Kingdom"),
    })
    .optional(),
  customerNotes: z.string().max(1000).optional(),
  paymentMode: z.enum(["stripe", "demo_card"]).default("demo_card"),
  saveDesign: z.boolean().default(true),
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

  // Strictly scoped to actor.id and NEVER exposes production_files (§10)
  const { data: orders, error } = await supabase
    .from("orders")
    .select(
      `
      id, order_number, product_id, division_slug, product_name, status,
      configuration, artwork_mode, uploaded_file_name, row_count, quantity,
      unit_price_ex_vat, discount_pct, subtotal_ex_vat, vat_rate, vat_amount,
      total_inc_vat, currency, payment_status, payment_provider, payment_reference,
      created_at, updated_at,
      proofs (id, version_number, version_label, status, preview_svg, created_at),
      proof_approval_logs (id, version_label, action, actor_email, actor_role, comment, created_at)
    `
    )
    .eq("user_id", actor.id)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ orders: orders ?? [] });
}

export async function POST(req: Request) {
  const actor = await getAuthenticatedActor();
  if (!actor) {
    return NextResponse.json(
      { error: "Please sign in or register before placing an order" },
      { status: 401 }
    );
  }

  const supabase = await createServerSupabase();
  const adminDb = createAdminSupabase();
  if (!supabase || !adminDb) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  }

  const body = await req.json();
  const parsed = CreateOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid order request", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const catalog = await getCatalogBundle();
  const product = catalog.products.find((p) => p.id === parsed.data.productId);
  if (!product) {
    return NextResponse.json({ error: "Product not found" }, { status: 404 });
  }
  const division = catalog.divisions.find((d) => d.id === product.division_id);

  const config = normalizeConfiguration(product, parsed.data.configuration);
  const pricing = calculatePrice(product, config);
  const designDoc = parsed.data.designJson as DesignDocument;
  const csvData = parsed.data.csvData as CsvMergePayload | null | undefined;
  const rowCount = csvData?.rows?.length ? csvData.rows.length : 1;

  const readiness = evaluatePrintReadiness({
    product,
    config,
    design: designDoc,
    artworkMode: parsed.data.artworkMode,
    uploadedFileName: parsed.data.uploadedFileName,
  });

  // Generate clean proof preview SVG (first CSV row if CSV merge is used)
  const proofSvg =
    parsed.data.artworkMode === "designer"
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
            slugLabel: `PROOF v1 · ${config.widthMm}x${config.heightMm}mm`,
          })
      : null;

  // Optionally store as reusable saved design (§06, §09)
  let savedDesignId: string | null = null;
  if (parsed.data.saveDesign) {
    const { data: savedDesign } = await supabase
      .from("saved_designs")
      .insert({
        user_id: actor.id,
        product_id: product.id,
        template_id: designDoc?.templateId ?? null,
        title:
          parsed.data.designTitle ||
          `${product.name} (${config.widthMm}×${config.heightMm}mm)`,
        configuration: config,
        design_json: designDoc,
        artwork_mode: parsed.data.artworkMode,
        uploaded_file_path: parsed.data.uploadedFilePath ?? null,
        uploaded_file_name: parsed.data.uploadedFileName ?? null,
        print_readiness_score: readiness.score,
        preview_svg: proofSvg,
      })
      .select("id")
      .single();
    savedDesignId = savedDesign?.id ?? null;
  }

  const stripeKey = process.env.STRIPE_SECRET_KEY;
  const useRealStripe = parsed.data.paymentMode === "stripe" && Boolean(stripeKey);

  const provisionalOrderNum = `DH-2026-${Math.floor(1000 + Math.random() * 9000)}`;
  const xeroPayload = buildXeroInvoicePayload({
    orderNumber: provisionalOrderNum,
    customerEmail: actor.email,
    customerName: actor.fullName,
    product,
    config,
    pricing,
  });

  const paymentReference = useRealStripe
    ? "stripe_pending"
    : `CARD-${Date.now().toString(36).toUpperCase()}`;

  const { data: order, error: orderErr } = await adminDb
    .from("orders")
    .insert({
      user_id: actor.id,
      product_id: product.id,
      saved_design_id: savedDesignId,
      division_slug: division?.slug ?? "custom",
      product_name: product.name,
      status: "PROOF",
      configuration: config,
      design_json: designDoc,
      artwork_mode: parsed.data.artworkMode,
      uploaded_file_path: parsed.data.uploadedFilePath ?? null,
      uploaded_file_name: parsed.data.uploadedFileName ?? null,
      csv_data: csvData ?? null,
      row_count: rowCount,
      quantity: config.quantity,
      unit_price_ex_vat: pricing.unitPriceExVat,
      discount_pct: pricing.discountPct,
      subtotal_ex_vat: pricing.subtotalExVat,
      vat_rate: pricing.vatRate,
      vat_amount: pricing.vatAmount,
      total_inc_vat: pricing.totalIncVat,
      currency: "GBP",
      payment_status: useRealStripe ? "pending" : "paid",
      payment_provider: useRealStripe ? "stripe" : "demo_card",
      payment_reference: paymentReference,
      shipping_address: parsed.data.shippingAddress ?? {},
      xero_payload: xeroPayload,
      customer_notes: parsed.data.customerNotes ?? "",
    })
    .select("*")
    .single();

  if (orderErr || !order) {
    return NextResponse.json(
      { error: orderErr?.message || "Failed to create order" },
      { status: 500 }
    );
  }

  // Sync final assigned order_number into Xero invoice payload
  const finalXero = { ...xeroPayload, InvoiceNumber: order.order_number };
  await adminDb
    .from("orders")
    .update({ xero_payload: finalXero })
    .eq("id", order.id);

  // Create Versioned Proof v1 (§08)
  const { data: proof } = await adminDb
    .from("proofs")
    .insert({
      order_id: order.id,
      version_number: 1,
      version_label: "v1",
      status: "pending_review",
      preview_svg: proofSvg,
      snapshot_json: {
        configuration: config,
        designJson: designDoc,
        csvRowCount: rowCount,
        uploadedFileName: parsed.data.uploadedFileName ?? null,
      },
      created_by: actor.id,
    })
    .select("*")
    .single();

  if (proof) {
    await adminDb.from("proof_approval_logs").insert({
      order_id: order.id,
      proof_id: proof.id,
      version_label: "v1",
      action: "submitted",
      actor_id: actor.id,
      actor_email: actor.email,
      actor_role: actor.role,
      comment: `Initial artwork submitted (${readiness.score}% preflight score).`,
    });
  }

  await adminDb.from("order_status_history").insert({
    order_id: order.id,
    from_status: "ORDER",
    to_status: "PROOF",
    changed_by: actor.id,
    changed_by_email: actor.email,
    note: "Order captured and Proof v1 generated for customer approval.",
  });

  // Dispatch Email Notification (§13)
  await dispatchOrderNotification({
    orderId: order.id,
    orderNumber: order.order_number,
    recipientEmail: actor.email,
    eventType: "proof_ready",
    subject: `Order ${order.order_number} Confirmed — Proof v1 Ready for Review`,
    bodyPreview: `Your order for ${config.quantity}x ${product.name} (${config.widthMm}×${config.heightMm}mm) is confirmed. Please review and approve Proof v1 in your dashboard to unlock production.`,
  });

  // If Stripe Checkout is requested & configured, create live Checkout Session
  if (useRealStripe && stripeKey) {
    const stripe = new Stripe(stripeKey);
    const appUrl =
      process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      customer_email: actor.email,
      line_items: [
        {
          price_data: {
            currency: "gbp",
            unit_amount: Math.round(pricing.totalIncVat * 100),
            product_data: {
              name: `${product.name} (${order.order_number})`,
              description: `${config.quantity} units · ${config.widthMm}×${config.heightMm}mm · VAT inclusive`,
            },
          },
          quantity: 1,
        },
      ],
      metadata: { orderId: order.id, orderNumber: order.order_number },
      success_url: `${appUrl}/dashboard?checkout=success&order=${order.order_number}&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${appUrl}/dashboard?checkout=cancelled&order=${order.order_number}`,
    });

    return NextResponse.json(
      {
        order,
        proof,
        stripeCheckoutUrl: session.url,
      },
      { status: 201 }
    );
  }

  revalidatePath("/dashboard");
  revalidatePath("/admin");

  return NextResponse.json({ order, proof }, { status: 201 });
}
