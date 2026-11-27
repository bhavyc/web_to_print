"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AlertCircle } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

export function AuthForm({ nextPath }: { nextPath?: string }) {
  const router = useRouter();
  const [mode, setMode] = useState<"signin" | "register">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  const supabaseReady = isSupabaseConfigured();

  async function resolveRedirectPath(userId: string) {
    if (nextPath) return nextPath;
    try {
      const supabase = createClient();
      const { data } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", userId)
        .single();
      return data?.role === "admin" ? "/admin" : "/dashboard";
    } catch {
      return "/dashboard";
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!supabaseReady) {
      setMessage({
        type: "err",
        text: "Authentication service is not configured yet.",
      });
      return;
    }

    setLoading(true);
    setMessage(null);
    const supabase = createClient();

    try {
      if (mode === "register") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { full_name: fullName || email.split("@")[0] },
          },
        });
        if (error) {
          setMessage({ type: "err", text: error.message });
        } else if (data.session && data.user) {
          const dest = await resolveRedirectPath(data.user.id);
          router.push(dest);
          router.refresh();
        } else {
          setMessage({
            type: "ok",
            text: "Account created! Please verify your email address to sign in.",
          });
        }
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (error) {
          setMessage({ type: "err", text: error.message });
        } else if (data.user) {
          const dest = await resolveRedirectPath(data.user.id);
          router.push(dest);
          router.refresh();
        }
      }
    } catch {
      setMessage({ type: "err", text: "Authentication error occurred." });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-md">
      <div className="rounded-2xl border border-[#DDD6CA] bg-[#FAF8F5] p-6 sm:p-8 shadow-sm space-y-6">
        <div>
          <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#2D6A4F]">
            ACCOUNT ACCESS
          </span>
          <h1 className="mt-1 font-[family-name:var(--font-display)] text-2xl font-bold text-[#111315]">
            {mode === "signin" ? "Sign in to Digital Heroes" : "Create Customer Account"}
          </h1>
          <p className="mt-1 text-xs text-[#5B5A55]">
            Access saved print specs, versioned proofs, VAT invoices, and
            one-click reorders.
          </p>
        </div>

        <div className="grid grid-cols-2 rounded-lg border border-[#DDD6CA] bg-[#F3EFE8] p-1">
          <button
            type="button"
            onClick={() => setMode("signin")}
            className={`rounded-md py-1.5 text-xs font-semibold cursor-pointer ${
              mode === "signin" ? "bg-[#111315] text-white" : "text-[#5B5A55]"
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => setMode("register")}
            className={`rounded-md py-1.5 text-xs font-semibold cursor-pointer ${
              mode === "register" ? "bg-[#111315] text-white" : "text-[#5B5A55]"
            }`}
          >
            Register
          </button>
        </div>

        {message && (
          <div
            className={`flex items-start gap-2 rounded-xl border p-3 text-xs ${
              message.type === "err"
                ? "border-red-300 bg-red-50 text-red-800"
                : "border-[#2D6A4F]/30 bg-[#2D6A4F]/10 text-[#214E3A]"
            }`}
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{message.text}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === "register" && (
            <div>
              <label className="block font-mono text-[10px] uppercase tracking-wider text-[#5B5A55] mb-1">
                Full Name
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Elena Rostova"
                className="w-full rounded-lg border border-[#DDD6CA] bg-white px-3 py-2.5 text-sm"
              />
            </div>
          )}

          <div>
            <label className="block font-mono text-[10px] uppercase tracking-wider text-[#5B5A55] mb-1">
              Email Address
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="buyer@company.co.uk"
              className="w-full rounded-lg border border-[#DDD6CA] bg-white px-3 py-2.5 text-sm"
            />
          </div>

          <div>
            <label className="block font-mono text-[10px] uppercase tracking-wider text-[#5B5A55] mb-1">
              Password
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-lg border border-[#DDD6CA] bg-white px-3 py-2.5 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-[#2D6A4F] py-3 text-sm font-semibold text-white hover:bg-[#214E3A] transition-colors cursor-pointer"
          >
            {loading
              ? "Authenticating..."
              : mode === "signin"
                ? "Sign In"
                : "Create Account"}
          </button>
        </form>
      </div>
    </div>
  );
}
