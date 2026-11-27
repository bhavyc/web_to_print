import { NextResponse, type NextRequest } from "next/server";
import { getCatalogBundle } from "@/lib/catalog/queries";
import { generateProductionPackage } from "@/lib/print-engine/generator";
import { getAuthenticatedActor } from "@/lib/supabase/auth";
import { createAdminSupabase } from "@/lib/supabase/server";
import type {
  CsvMergePayload,
  DesignDocument,
  ProductConfiguration,
} from "@/types/print";

/**
 * Admin-only, Proof-Approval-Gated Production File Download & Xero Export (PRD §07, §08, §11).
 */
export async function GET(
  req: NextRequest,
  ctx: RouteContext<"/api/admin/orders/[id]/production-files">
) {
  const actor = await getAuthenticatedActor();
  if (!actor || actor.role !== "admin") {
    return NextResponse.json(
      { error: "Forbidden: Production files are strictly restricted to administrators." },
      { status: 403 }
    );
  }

  const { id } = await ctx.params;
  const { searchParams } = new URL(req.url);
  const format = searchParams.get("format") || "zip";
  const fileId = searchParams.get("fileId");

  const adminDb = createAdminSupabase();
  if (!adminDb) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  }

  const { data: order } = await adminDb
    .from("orders")
    .select("*, proofs(*), production_files(*)")
    .eq("id", id)
    .single();

  if (!order) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  // Xero invoice export is allowed for any paid/captured order
  if (format === "xero") {
    return new NextResponse(JSON.stringify(order.xero_payload ?? {}, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="${order.order_number}_XeroInvoice.json"`,
      },
    });
  }

  // Strictly enforce Proof Approval Gate (§08)
  const proofs = (order.proofs ?? []) as { id: string; status: string }[];
  const approvedProof = proofs.find((p) => p.status === "approved");
  if (!approvedProof) {
    return NextResponse.json(
      {
        error:
          "Print-ready files are locked until the customer approves a proof revision.",
      },
      { status: 409 }
    );
  }

  const files = (order.production_files ?? []) as {
    id: string;
    file_name: string;
    file_type: string;
    storage_path: string;
  }[];

  // Serve individual file from storage if requested
  if (fileId) {
    const target = files.find((f) => f.id === fileId);
    if (!target) {
      return NextResponse.json({ error: "File not found" }, { status: 404 });
    }
    const { data: blob, error: dlErr } = await adminDb.storage
      .from("production-files")
      .download(target.storage_path);
    if (dlErr || !blob) {
      return NextResponse.json({ error: "Storage download failed" }, { status: 500 });
    }
    const mime =
      target.file_type === "pdf"
        ? "application/pdf"
        : target.file_type === "png"
          ? "image/png"
          : "application/json";
    const buf = Buffer.from(await blob.arrayBuffer());
    return new NextResponse(new Uint8Array(buf), {
      status: 200,
      headers: {
        "Content-Type": mime,
        "Content-Disposition": `attachment; filename="${target.file_name}"`,
      },
    });
  }

  // Serve existing ZIP from Supabase Storage if present
  const zipRecord = files.find((f) => f.file_type === "zip");
  if (zipRecord) {
    const { data: blob } = await adminDb.storage
      .from("production-files")
      .download(zipRecord.storage_path);
    if (blob) {
      const buf = Buffer.from(await blob.arrayBuffer());
      return new NextResponse(new Uint8Array(buf), {
        status: 200,
        headers: {
          "Content-Type": "application/zip",
          "Content-Disposition": `attachment; filename="${zipRecord.file_name}"`,
        },
      });
    }
  }

  // Fallback: generate fresh package on-demand for the approved order
  const catalog = await getCatalogBundle();
  const product = catalog.products.find((p) => p.id === order.product_id);
  if (!product) {
    return NextResponse.json({ error: "Product definition missing" }, { status: 404 });
  }

  const pkg = await generateProductionPackage({
    orderNumber: order.order_number,
    product,
    config: order.configuration as ProductConfiguration,
    design: order.design_json as DesignDocument,
    csvData: (order.csv_data as CsvMergePayload | null) ?? null,
  });

  return new NextResponse(new Uint8Array(pkg.zipBuffer), {
    status: 200,
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${pkg.zipFileName}"`,
    },
  });
}

export async function POST(
  _req: NextRequest,
  ctx: RouteContext<"/api/admin/orders/[id]/production-files">
) {
  const actor = await getAuthenticatedActor();
  if (!actor || actor.role !== "admin") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const { id } = await ctx.params;
  const adminDb = createAdminSupabase();
  if (!adminDb) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  }

  const { data: order } = await adminDb
    .from("orders")
    .select("*, proofs(*)")
    .eq("id", id)
    .single();

  if (!order) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  const proofs = (order.proofs ?? []) as { id: string; status: string }[];
  const approvedProof = proofs.find((p) => p.status === "approved");
  if (!approvedProof) {
    return NextResponse.json(
      { error: "Cannot generate production files before proof approval." },
      { status: 409 }
    );
  }

  const catalog = await getCatalogBundle();
  const product = catalog.products.find((p) => p.id === order.product_id);
  if (!product) {
    return NextResponse.json({ error: "Product not found" }, { status: 404 });
  }

  const pkg = await generateProductionPackage({
    orderNumber: order.order_number,
    product,
    config: order.configuration as ProductConfiguration,
    design: order.design_json as DesignDocument,
    csvData: (order.csv_data as CsvMergePayload | null) ?? null,
  });

  await adminDb.from("production_files").delete().eq("order_id", order.id);

  const zipPath = `${pkg.outputFolder}/${pkg.zipFileName}`;
  await adminDb.storage
    .from("production-files")
    .upload(zipPath, pkg.zipBuffer, { contentType: "application/zip", upsert: true });

  const rows: {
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
      proof_id: approvedProof.id,
      output_folder: pkg.outputFolder,
      file_name: pkg.zipFileName,
      file_type: "zip",
      row_index: null,
      storage_path: zipPath,
      file_size_bytes: pkg.zipBuffer.length,
      dpi: Number(product.dpi || 300),
      bleed_mm: Number(product.bleed_mm),
    },
  ];

  for (const file of pkg.files) {
    const storagePath = `${pkg.outputFolder}/${file.fileName}`;
    await adminDb.storage.from("production-files").upload(storagePath, file.buffer, {
      contentType:
        file.fileType === "pdf"
          ? "application/pdf"
          : file.fileType === "png"
            ? "image/png"
            : "application/json",
      upsert: true,
    });
    rows.push({
      order_id: order.id,
      proof_id: approvedProof.id,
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

  const { data: inserted } = await adminDb
    .from("production_files")
    .insert(rows)
    .select("*");

  return NextResponse.json({ files: inserted ?? [], outputFolder: pkg.outputFolder });
}
