import { NextResponse } from "next/server";
import { getAuthenticatedActor } from "@/lib/supabase/auth";
import { createAdminSupabase } from "@/lib/supabase/server";

const ALLOWED_EXTENSIONS = new Set(["pdf", "svg", "ai", "png"]);
const MAX_BYTES = 12 * 1024 * 1024; // 12 MB

export async function POST(req: Request) {
  const actor = await getAuthenticatedActor();
  if (!actor) {
    return NextResponse.json(
      { error: "Please sign in to upload finished artwork." },
      { status: 401 }
    );
  }

  const formData = await req.formData();
  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No artwork file provided." }, { status: 400 });
  }

  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return NextResponse.json(
      { error: "Unsupported format. Allowed print artwork formats: PDF, SVG, AI, PNG." },
      { status: 400 }
    );
  }

  if (file.size > MAX_BYTES) {
    return NextResponse.json(
      { error: "File exceeds 12MB upload limit." },
      { status: 400 }
    );
  }

  const adminDb = createAdminSupabase();
  if (!adminDb) {
    return NextResponse.json({ error: "Storage unavailable" }, { status: 503 });
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const storagePath = `${actor.id}/${Date.now()}_${safeName}`;
  const buffer = Buffer.from(await file.arrayBuffer());

  const { error } = await adminDb.storage
    .from("customer-uploads")
    .upload(storagePath, buffer, {
      contentType: file.type || "application/octet-stream",
      upsert: false,
    });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json(
    {
      path: storagePath,
      fileName: file.name,
      sizeBytes: file.size,
      format: ext.toUpperCase(),
    },
    { status: 201 }
  );
}
