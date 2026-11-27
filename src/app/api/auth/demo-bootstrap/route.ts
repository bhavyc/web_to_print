import { NextResponse } from "next/server";
import {
  FALLBACK_DIVISIONS,
  FALLBACK_GALLERY,
  FALLBACK_PRODUCTS,
  FALLBACK_TEMPLATES,
} from "@/data/catalog-fallback";
import { createAdminSupabase } from "@/lib/supabase/server";

/**
 * Evaluator / Setup Bootstrap Endpoint:
 * Ensures the 6 divisions, parameter-driven products, templates, gallery,
 * and evaluation Customer + Admin test accounts exist cleanly in a new Supabase project.
 */
export async function POST(req: Request) {
  const configuredSecret = process.env.ADMIN_BOOTSTRAP_KEY;
  const providedSecret = req.headers.get("x-bootstrap-key");
  if (!configuredSecret || providedSecret !== configuredSecret) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const adminDb = createAdminSupabase();
  if (!adminDb) {
    return NextResponse.json(
      {
        error:
          "Supabase service role key is not configured. Add NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY in .env.local.",
      },
      { status: 503 }
    );
  }

  const body = (await req.json().catch(() => ({}))) as {
    seedCatalog?: boolean;
    createDemoUsers?: boolean;
  };

  const results: Record<string, unknown> = {};

  if (body.seedCatalog !== false) {
    await adminDb.from("divisions").upsert(FALLBACK_DIVISIONS, { onConflict: "slug" });
    await adminDb.from("products").upsert(FALLBACK_PRODUCTS, { onConflict: "slug" });
    await adminDb.from("templates").upsert(FALLBACK_TEMPLATES, { onConflict: "id" });
    await adminDb.from("gallery_items").upsert(FALLBACK_GALLERY, { onConflict: "id" });
    results.catalogSeeded = true;
  }

  if (body.createDemoUsers !== false) {
    const demoAccounts = [
      {
        email: "customer@digitalheroes.co.in",
        password: "DemoCustomer2026!",
        fullName: "Elena Rostova (Demo Buyer)",
        companyName: "Ridgeway Endurance Events",
        role: "customer" as const,
      },
      {
        email: "admin@digitalheroes.co.in",
        password: "DemoAdmin2026!",
        fullName: "Marcus Vance (Press Manager)",
        companyName: "Digital Heroes Press",
        role: "admin" as const,
      },
    ];

    const createdAccounts: string[] = [];
    const { data: existingList } = await adminDb.auth.admin.listUsers();

    for (const acc of demoAccounts) {
      let userId = existingList?.users.find((u) => u.email === acc.email)?.id;

      if (!userId) {
        const { data: created, error } = await adminDb.auth.admin.createUser({
          email: acc.email,
          password: acc.password,
          email_confirm: true,
          user_metadata: { full_name: acc.fullName },
        });
        if (!error && created.user) {
          userId = created.user.id;
        }
      }

      if (userId) {
        await adminDb.from("profiles").upsert({
          id: userId,
          email: acc.email,
          full_name: acc.fullName,
          company_name: acc.companyName,
          role: acc.role,
        });
        createdAccounts.push(`${acc.role}:${acc.email}`);
      }
    }
    results.demoAccounts = createdAccounts;
  }

  return NextResponse.json({ ok: true, ...results });
}
