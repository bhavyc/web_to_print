import { NextResponse } from "next/server";
import { getCatalogBundle } from "@/lib/catalog/queries";

export async function GET() {
  const catalog = await getCatalogBundle();
  return NextResponse.json(catalog);
}
