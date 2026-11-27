import { NextResponse } from "next/server";
import { getAuthenticatedActor } from "@/lib/supabase/auth";
import { createAdminSupabase } from "@/lib/supabase/server";

export async function GET() {
  const actor = await getAuthenticatedActor();
  if (!actor || actor.role !== "admin") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const adminDb = createAdminSupabase();
  if (!adminDb) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  }

  const [ordersRes, emailsRes, usersRes] = await Promise.all([
    adminDb.from("orders").select("id, division_slug, product_name, status, quantity, subtotal_ex_vat, vat_amount, total_inc_vat, created_at, proofs(status)"),
    adminDb.from("email_notifications").select("*").order("created_at", { ascending: false }).limit(25),
    adminDb.from("profiles").select("id, role"),
  ]);

  const orders = ordersRes.data ?? [];
  const totalOrders = orders.length;
  const totalRevenueIncVat = orders.reduce(
    (sum, o) => sum + Number(o.total_inc_vat ?? 0),
    0
  );
  const totalRevenueExVat = orders.reduce(
    (sum, o) => sum + Number(o.subtotal_ex_vat ?? 0),
    0
  );
  const totalUnits = orders.reduce((sum, o) => sum + Number(o.quantity ?? 0), 0);
  const unlockedCount = orders.filter((o) =>
    (o.proofs as { status: string }[] | undefined)?.some((p) => p.status === "approved")
  ).length;

  const byDivision: Record<
    string,
    { division: string; orders: number; units: number; revenueIncVat: number }
  > = {};
  const byStage: Record<string, number> = {
    QUOTE: 0,
    ORDER: 0,
    ARTWORK: 0,
    PROOF: 0,
    PRODUCTION: 0,
    COMPLETED: 0,
  };

  for (const o of orders) {
    byStage[o.status] = (byStage[o.status] ?? 0) + 1;
    if (!byDivision[o.division_slug]) {
      byDivision[o.division_slug] = {
        division: o.division_slug,
        orders: 0,
        units: 0,
        revenueIncVat: 0,
      };
    }
    byDivision[o.division_slug].orders += 1;
    byDivision[o.division_slug].units += Number(o.quantity ?? 0);
    byDivision[o.division_slug].revenueIncVat += Number(o.total_inc_vat ?? 0);
  }

  return NextResponse.json({
    summary: {
      totalOrders,
      totalRevenueIncVat: Number(totalRevenueIncVat.toFixed(2)),
      totalRevenueExVat: Number(totalRevenueExVat.toFixed(2)),
      totalUnits,
      unlockedCount,
      totalUsers: usersRes.data?.length ?? 0,
    },
    byDivision: Object.values(byDivision),
    byStage,
    recentEmails: emailsRes.data ?? [],
  });
}
