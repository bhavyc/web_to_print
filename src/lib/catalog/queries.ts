import { createClient } from "@supabase/supabase-js";
import { cacheLife, cacheTag } from "next/cache";
import {
  FALLBACK_DIVISIONS,
  FALLBACK_GALLERY,
  FALLBACK_PRODUCTS,
  FALLBACK_TEMPLATES,
} from "@/data/catalog-fallback";
import type {
  Division,
  GalleryItem,
  Product,
  ProductTemplate,
} from "@/types/print";

export interface CatalogBundle {
  divisions: Division[];
  products: Product[];
  templates: ProductTemplate[];
  gallery: GalleryItem[];
  source: "supabase" | "fallback";
}

/**
 * Reads public catalogue tables using a stateless Supabase client (no cookies())
 * so Next.js 16 Cache Components can prerender `/` cleanly and revalidate on Admin edits.
 */
export async function getCatalogBundle(): Promise<CatalogBundle> {
  "use cache";
  cacheLife("minutes");
  cacheTag("catalog");

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    return {
      divisions: FALLBACK_DIVISIONS,
      products: FALLBACK_PRODUCTS,
      templates: FALLBACK_TEMPLATES,
      gallery: FALLBACK_GALLERY,
      source: "fallback",
    };
  }

  try {
    const supabase = createClient(url, anonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const [divRes, prodRes, tplRes, galRes] = await Promise.all([
      supabase
        .from("divisions")
        .select("*")
        .eq("is_active", true)
        .order("sort_order", { ascending: true }),
      supabase.from("products").select("*").eq("is_active", true),
      supabase.from("templates").select("*").eq("is_active", true),
      supabase.from("gallery_items").select("*"),
    ]);

    if (
      divRes.error ||
      prodRes.error ||
      !divRes.data?.length ||
      !prodRes.data?.length
    ) {
      return {
        divisions: FALLBACK_DIVISIONS,
        products: FALLBACK_PRODUCTS,
        templates: FALLBACK_TEMPLATES,
        gallery: FALLBACK_GALLERY,
        source: "fallback",
      };
    }

    return {
      divisions: divRes.data as Division[],
      products: prodRes.data as Product[],
      templates: (tplRes.data ?? FALLBACK_TEMPLATES) as ProductTemplate[],
      gallery: (galRes.data?.length
        ? galRes.data
        : FALLBACK_GALLERY) as GalleryItem[],
      source: "supabase",
    };
  } catch {
    return {
      divisions: FALLBACK_DIVISIONS,
      products: FALLBACK_PRODUCTS,
      templates: FALLBACK_TEMPLATES,
      gallery: FALLBACK_GALLERY,
      source: "fallback",
    };
  }
}

export async function getProductBySlug(slug: string): Promise<{
  product: Product | null;
  division: Division | null;
  templates: ProductTemplate[];
}> {
  const catalog = await getCatalogBundle();
  const product =
    catalog.products.find((p) => p.slug === slug) ??
    catalog.products.find((p) => p.division_id === slug) ??
    null;

  if (!product) {
    const divBySlug = catalog.divisions.find((d) => d.slug === slug);
    if (divBySlug) {
      const divProduct =
        catalog.products.find((p) => p.division_id === divBySlug.id) ?? null;
      return {
        product: divProduct,
        division: divBySlug,
        templates: divProduct
          ? catalog.templates.filter((t) => t.product_id === divProduct.id)
          : [],
      };
    }
    return { product: null, division: null, templates: [] };
  }

  const division =
    catalog.divisions.find((d) => d.id === product.division_id) ?? null;
  const templates = catalog.templates.filter((t) => t.product_id === product.id);
  return { product, division, templates };
}
