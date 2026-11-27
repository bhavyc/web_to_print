import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import {
  CustomerDashboard,
  type CustomerProfile,
  type DashboardDesign,
  type DashboardOrder,
} from "@/components/dashboard/CustomerDashboard";
import { getAuthenticatedActor } from "@/lib/supabase/auth";
import { createServerSupabase } from "@/lib/supabase/server";

async function DashboardLoader({
  searchParams,
}: {
  searchParams: Promise<{ newOrder?: string; session_id?: string }>;
}) {
  await connection();
  const actor = await getAuthenticatedActor();
  if (!actor) {
    redirect("/login?next=/dashboard");
  }

  const sp = await searchParams;
  const supabase = await createServerSupabase();
  if (!supabase) {
    redirect("/login");
  }

  const [profileRes, ordersRes, designsRes] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", actor.id).single(),
    supabase
      .from("orders")
      .select(
        `
        id, order_number, product_id, division_slug, product_name, status,
        configuration, artwork_mode, uploaded_file_name, row_count, quantity,
        subtotal_ex_vat, vat_amount, total_inc_vat, discount_pct,
        payment_status, created_at,
        proofs (id, version_number, version_label, status, preview_svg, created_at),
        proof_approval_logs (id, version_label, action, actor_email, actor_role, comment, created_at)
      `
      )
      .eq("user_id", actor.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("saved_designs")
      .select("*, products(name, slug)")
      .eq("user_id", actor.id)
      .order("updated_at", { ascending: false }),
  ]);

  const profile: CustomerProfile = (profileRes.data as CustomerProfile) ?? {
    id: actor.id,
    email: actor.email,
    full_name: actor.fullName,
    company_name: actor.companyName,
    phone: "",
    role: actor.role,
    shipping_address: {},
  };

  const orders = (ordersRes.data ?? []) as DashboardOrder[];
  const designs = (designsRes.data ?? []) as DashboardDesign[];
  const dashboardKey = `${actor.id}:${orders.map((o) => `${o.id}-${o.status}-${o.proofs?.length ?? 0}`).join(",")}:${designs.length}:${sp.newOrder ?? ""}`;

  return (
    <CustomerDashboard
      key={dashboardKey}
      profile={profile}
      orders={orders}
      designs={designs}
      highlightOrder={sp.newOrder}
    />
  );
}

export default function DashboardPage(props: PageProps<"/dashboard">) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 font-mono text-xs text-[#5B5A55]">
          Loading Customer Dashboard...
        </div>
      }
    >
      <DashboardLoader searchParams={props.searchParams} />
    </Suspense>
  );
}
