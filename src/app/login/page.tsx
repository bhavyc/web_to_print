import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { AuthForm } from "@/components/auth/AuthForm";
import { getAuthenticatedActor } from "@/lib/supabase/auth";

async function LoginContent({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  await connection();
  const [sp, actor] = await Promise.all([
    searchParams,
    getAuthenticatedActor(),
  ]);

  if (actor) {
    redirect(sp.next || (actor.role === "admin" ? "/admin" : "/dashboard"));
  }

  return <AuthForm nextPath={sp.next} />;
}

export default function LoginPage(props: PageProps<"/login">) {
  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <Suspense fallback={<div className="text-center font-mono text-xs">Loading auth...</div>}>
        <LoginContent searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}
