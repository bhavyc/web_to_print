import { Suspense } from "react";
import { AuthForm } from "@/components/auth/AuthForm";

async function LoginContent({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const sp = await searchParams;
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
