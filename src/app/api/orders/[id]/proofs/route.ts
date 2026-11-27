import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getCatalogBundle } from "@/lib/catalog/queries";
import { buildCsvRowPreviewSvg, buildDesignSvg } from "@/lib/designer/svg-builder";
import { dispatchOrderNotification } from "@/lib/notifications/email";
import { generateProductionPackage } from "@/lib/print-engine/generator";
import { getAuthenticatedActor } from "@/lib/supabase/auth";
import { createAdminSupabase } from "@/lib/supabase/server";
import type {
  CsvMergePayload,
  DesignDocument,
  ProductConfiguration,
} from "@/types/print";

const ReviewProofSchema = z.object({
  proofId: z.string().uuid(),
  action: z.enum(["approved", "changes_requested"]),
  comment: z.string().max(1000).optional(),
});

const NewProofSchema = z.object({
  designJson: z.any().optional(),
  comment: z.string().max(1000).optional(),
});

/**
 * Submit a new versioned proof revision (v2, v3...) for an order (PRD §08).
 */
export async function POST(
  req: NextRequest,
  ctx: RouteContext<"/api/orders/[id]/proofs">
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
    .select("*")
    .eq("id", id)
    .single();

  if (!order) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  if (actor.role !== "admin" && order.user_id !== actor.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json();
  const parsed = NewProofSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid proof revision payload" }, { status: 400 });
  }

  const { data: existingProofs } = await adminDb
    .from("proofs")
    .select("id, version_number")
    .eq("order_id", order.id)
    .order("version_number", { ascending: false });

  const nextVersion = (existingProofs?.[0]?.version_number ?? 0) + 1;
  const versionLabel = `v${nextVersion}`;

  // Supersede previous proofs
  await adminDb
    .from("proofs")
    .update({ status: "superseded" })
    .eq("order_id", order.id)
    .in("status", ["pending_review", "changes_requested"]);

  const designDoc = (parsed.data.designJson ?? order.design_json) as DesignDocument;
  const config = order.configuration as ProductConfiguration;
  const csvData = order.csv_data as CsvMergePayload | null;

  const catalog = await getCatalogBundle();
  const product = catalog.products.find((p) => p.id === order.product_id);

  const previewSvg =
    product && order.artwork_mode === "designer"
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
            slugLabel: `PROOF ${versionLabel} · ${config.widthMm}x${config.heightMm}mm`,
          })
      : null;

  if (parsed.data.designJson) {
    await adminDb
      .from("orders")
      .update({ design_json: designDoc, status: "PROOF", updated_at: new Date().toISOString() })
      .eq("id", order.id);
  }

  const { data: newProof, error: proofErr } = await adminDb
    .from("proofs")
    .insert({
      order_id: order.id,
      version_number: nextVersion,
      version_label: versionLabel,
      status: "pending_review",
      preview_svg: previewSvg,
      snapshot_json: {
        configuration: config,
        designJson: designDoc,
      },
      created_by: actor.id,
    })
    .select("*")
    .single();

  if (proofErr || !newProof) {
    return NextResponse.json(
      { error: proofErr?.message || "Failed to create proof revision" },
      { status: 500 }
    );
  }

  await adminDb.from("proof_approval_logs").insert({
    order_id: order.id,
    proof_id: newProof.id,
    version_label: versionLabel,
    action: "submitted",
    actor_id: actor.id,
    actor_email: actor.email,
    actor_role: actor.role,
    comment: parsed.data.comment || `Proof ${versionLabel} issued for review.`,
  });

  const { data: owner } = await adminDb
    .from("profiles")
    .select("email")
    .eq("id", order.user_id)
    .single();

  if (owner?.email) {
    await dispatchOrderNotification({
      orderId: order.id,
      orderNumber: order.order_number,
      recipientEmail: owner.email,
      eventType: "proof_ready",
      subject: `Proof ${versionLabel} Ready for ${order.order_number}`,
      bodyPreview: `Revision ${versionLabel} has been uploaded for your order. Review and approve it in your dashboard to unlock production.`,
    });
  }

  return NextResponse.json({ proof: newProof }, { status: 201 });
}

/**
 * Customer / Admin Proof Approval Gate (PRD §07, §08).
 * Approving a proof immediately generates high-res print files & CSV merge outputs server-side!
 */
export async function PATCH(
  req: NextRequest,
  ctx: RouteContext<"/api/orders/[id]/proofs">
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

  const body = await req.json();
  const parsed = ReviewProofSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid review request" }, { status: 400 });
  }

  const { data: order } = await adminDb
    .from("orders")
    .select("*")
    .eq("id", id)
    .single();

  if (!order) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  if (actor.role !== "admin" && order.user_id !== actor.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { data: proof } = await adminDb
    .from("proofs")
    .select("*")
    .eq("id", parsed.data.proofId)
    .eq("order_id", order.id)
    .single();

  if (!proof) {
    return NextResponse.json({ error: "Proof version not found" }, { status: 404 });
  }

  if (
    parsed.data.action === "changes_requested" &&
    (!parsed.data.comment || parsed.data.comment.trim().length < 3)
  ) {
    return NextResponse.json(
      { error: "Please include revision notes when requesting changes." },
      { status: 400 }
    );
  }

  await adminDb
    .from("proofs")
    .update({ status: parsed.data.action })
    .eq("id", proof.id);

  await adminDb.from("proof_approval_logs").insert({
    order_id: order.id,
    proof_id: proof.id,
    version_label: proof.version_label,
    action: parsed.data.action,
    actor_id: actor.id,
    actor_email: actor.email,
    actor_role: actor.role,
    comment:
      parsed.data.comment ||
      (parsed.data.action === "approved"
        ? `Proof ${proof.version_label} approved for press production.`
        : "Changes requested."),
  });

  const { data: owner } = await adminDb
    .from("profiles")
    .select("email")
    .eq("id", order.user_id)
    .single();

  if (parsed.data.action === "changes_requested") {
    await adminDb
      .from("orders")
      .update({ status: "ARTWORK", updated_at: new Date().toISOString() })
      .eq("id", order.id);

    await adminDb.from("order_status_history").insert({
      order_id: order.id,
      from_status: order.status,
      to_status: "ARTWORK",
      changed_by: actor.id,
      changed_by_email: actor.email,
      note: `Changes requested on Proof ${proof.version_label}: ${parsed.data.comment}`,
    });

    if (owner?.email) {
      await dispatchOrderNotification({
        orderId: order.id,
        orderNumber: order.order_number,
        recipientEmail: owner.email,
        eventType: "changes_requested",
        subject: `Revision Requested on ${order.order_number} (${proof.version_label})`,
        bodyPreview: `Change request logged on Proof ${proof.version_label}: "${parsed.data.comment}". Production files remain locked until a revised proof is approved.`,
      });
    }

    return NextResponse.json({ status: "changes_requested", proofId: proof.id });
  }

  // APPROVED: Unlock & Generate Server-Side Production Files (PRD §07, §08)
  const catalog = await getCatalogBundle();
  const product = catalog.products.find((p) => p.id === order.product_id);

  let generatedCount = 0;
  if (product) {
    let uploadedArtwork: { fileName: string; buffer: Buffer } | null = null;
    if (order.artwork_mode === "upload" && order.uploaded_file_path) {
      const { data: blob } = await adminDb.storage
        .from("customer-uploads")
        .download(order.uploaded_file_path);
      if (blob) {
        uploadedArtwork = {
          fileName: order.uploaded_file_name || "customer_artwork.pdf",
          buffer: Buffer.from(await blob.arrayBuffer()),
        };
      }
    }

    const pkg = await generateProductionPackage({
      orderNumber: order.order_number,
      product,
      config: order.configuration as ProductConfiguration,
      design: order.design_json as DesignDocument,
      csvData: (order.csv_data as CsvMergePayload | null) ?? null,
      uploadedArtwork,
    });

    // Store zip & individual files in private 'production-files' bucket
    const zipStoragePath = `${pkg.outputFolder}/${pkg.zipFileName}`;
    await adminDb.storage
      .from("production-files")
      .upload(zipStoragePath, pkg.zipBuffer, {
        contentType: "application/zip",
        upsert: true,
      });

    const recordsToInsert: {
      order_id: string;
      proof_id: string;
      output_folder: string;
      file_name: string;
      file_type: "pdf" | "png" | "zip" | "manifest";
      row_index: number | null;
      storage_path: string;
      file_size_bytes: number;
      dpi: number;
      bleed_mm: number;
    }[] = [
      {
        order_id: order.id,
        proof_id: proof.id,
        output_folder: pkg.outputFolder,
        file_name: pkg.zipFileName,
        file_type: "zip",
        row_index: null,
        storage_path: zipStoragePath,
        file_size_bytes: pkg.zipBuffer.length,
        dpi: Number(product.dpi || 300),
        bleed_mm: Number(product.bleed_mm),
      },
    ];

    for (const file of pkg.files) {
      const storagePath = `${pkg.outputFolder}/${file.fileName}`;
      const mime =
        file.fileType === "pdf"
          ? "application/pdf"
          : file.fileType === "png"
            ? "image/png"
            : "application/json";

      await adminDb.storage
        .from("production-files")
        .upload(storagePath, file.buffer, {
          contentType: mime,
          upsert: true,
        });

      recordsToInsert.push({
        order_id: order.id,
        proof_id: proof.id,
        output_folder: pkg.outputFolder,
        file_name: file.fileName,
        file_type: file.fileType,
        row_index: file.rowIndex,
        storage_path: storagePath,
        file_size_bytes: file.buffer.length,
        dpi: file.dpi,
        bleed_mm: file.bleedMm,
      });
    }

    await adminDb.from("production_files").insert(recordsToInsert);
    generatedCount = recordsToInsert.length;
  }

  await adminDb
    .from("orders")
    .update({ status: "PRODUCTION", updated_at: new Date().toISOString() })
    .eq("id", order.id);

  await adminDb.from("order_status_history").insert({
    order_id: order.id,
    from_status: order.status,
    to_status: "PRODUCTION",
    changed_by: actor.id,
    changed_by_email: actor.email,
    note: `Proof ${proof.version_label} approved. ${generatedCount} print-ready files generated & unlocked for press.`,
  });

  if (owner?.email) {
    await dispatchOrderNotification({
      orderId: order.id,
      orderNumber: order.order_number,
      recipientEmail: owner.email,
      eventType: "proof_approved",
      subject: `Proof ${proof.version_label} Approved — ${order.order_number} Sent to Production`,
      bodyPreview: `Proof ${proof.version_label} has been approved by ${actor.email}. Your order has entered the PRODUCTION queue.`,
    });
  }

  return NextResponse.json({
    status: "approved",
    proofId: proof.id,
    generatedCount,
  });
}
