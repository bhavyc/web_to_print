import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { AdminConsole } from "@/components/admin/AdminConsole";
import { getCatalogBundle } from "@/lib/catalog/queries";
import { getAuthenticatedActor } from "@/lib/supabase/auth";

async function AdminLoader() {
  await connection();
  const actor = await getAuthenticatedActor();
  if (!actor) {
    redirect("/login?next=/admin");
  }
  if (actor.role !== "admin") {
    redirect("/dashboard");
  }

  const catalog = await getCatalogBundle();
  return <AdminConsole divisions={catalog.divisions} adminEmail={actor.email} />;
}

export default function AdminPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 font-mono text-xs text-[#5B5A55]">
          Loading Production Console...
        </div>
      }
    >
      <AdminLoader />
    </Suspense>
  );
}
