import { createServerSupabase } from "./server";
import type { UserRole } from "@/types/print";

export interface AuthenticatedActor {
  id: string;
  email: string;
  fullName: string;
  companyName: string;
  role: Exclude<UserRole, "visitor">;
}

/**
 * Resolves the verified current user and their role from `profiles`.
 * Never trusts client-supplied role claims.
 */
export async function getAuthenticatedActor(): Promise<AuthenticatedActor | null> {
  const supabase = await createServerSupabase();
  if (!supabase) return null;

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, email, full_name, company_name, role")
    .eq("id", user.id)
    .single();

  return {
    id: user.id,
    email: profile?.email ?? user.email ?? "",
    fullName:
      profile?.full_name ??
      (user.user_metadata?.full_name as string | undefined) ??
      user.email?.split("@")[0] ??
      "User",
    companyName: profile?.company_name ?? "",
    role: profile?.role === "admin" ? "admin" : "customer",
  };
}
