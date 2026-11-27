"use client";

import { useRouter } from "next/navigation";
import { startTransition } from "react";
import { LogOut } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

export function SignOutButton({ email }: { email: string }) {
  const router = useRouter();

  async function handleSignOut() {
    if (isSupabaseConfigured()) {
      const supabase = createClient();
      await supabase.auth.signOut();
    }
    startTransition(() => {
      router.replace("/login");
      router.refresh();
    });
  }

  return (
    <button
      type="button"
      onClick={handleSignOut}
      title={`Signed in as ${email} — Sign out`}
      className="inline-flex items-center gap-1.5 rounded-md border border-[#DDD6CA] px-2.5 py-1.5 text-xs text-[#5B5A55] hover:border-[#111315] hover:text-[#111315] transition-colors cursor-pointer"
    >
      <LogOut className="h-3.5 w-3.5" />
      <span className="hidden sm:inline">Sign Out</span>
    </button>
  );
}
