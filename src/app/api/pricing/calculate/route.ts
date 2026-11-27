import { NextResponse } from "next/server";
import { z } from "zod";
import { getCatalogBundle } from "@/lib/catalog/queries";
import { calculatePrice, normalizeConfiguration } from "@/lib/pricing/engine";

const RequestSchema = z.object({
  productId: z.string().min(1),
  widthMm: z.number().optional(),
  heightMm: z.number().optional(),
  orientation: z.enum(["landscape", "portrait"]).optional(),
  materialId: z.string().optional(),
  finishId: z.string().optional(),
  quantity: z.number().int().min(1).max(100000),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = RequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid pricing parameters", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const catalog = await getCatalogBundle();
    const product = catalog.products.find(
      (p) => p.id === parsed.data.productId || p.slug === parsed.data.productId
    );
    if (!product) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    const normalized = normalizeConfiguration(product, parsed.data);
    const pricing = calculatePrice(product, normalized);

    return NextResponse.json({
      product: { id: product.id, slug: product.slug, name: product.name },
      configuration: normalized,
      pricing,
    });
  } catch {
    return NextResponse.json({ error: "Failed to calculate price" }, { status: 500 });
  }
}
