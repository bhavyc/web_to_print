"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AlertCircle, KeyRound, Shield, UserCheck } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

export function AuthForm({ nextPath }: { nextPath?: string }) {
  const router = useRouter();
  const [mode, setMode] = useState<"signin" | "register">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [loading, setLoading] = useState(false);
  const [bootstrapping, setBootstrapping] = useState(false);
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  const supabaseReady = isSupabaseConfigured();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!supabaseReady) {
      setMessage({
        type: "err",
        text: "Supabase keys are not configured in environment variables yet.",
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
        } else if (data.session) {
          router.push(nextPath || "/dashboard");
          router.refresh();
        } else {
          setMessage({
            type: "ok",
            text: "Account registered! Check your email to confirm, or use the Demo Bootstrap buttons below.",
          });
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (error) {
          setMessage({ type: "err", text: error.message });
        } else {
          router.push(nextPath || "/dashboard");
          router.refresh();
        }
      }
    } catch {
      setMessage({ type: "err", text: "Authentication error occurred." });
    } finally {
      setLoading(false);
    }
  }

  async function handleDemoLogin(role: "customer" | "admin") {
    if (!supabaseReady) {
      setMessage({
        type: "err",
        text: "Configure NEXT_PUBLIC_SUPABASE_URL & keys first to use live authentication.",
      });
      return;
    }
    setBootstrapping(true);
    setMessage(null);
    try {
      // Ensure demo users & catalog exist in the new Supabase project
      const bootRes = await fetch("/api/auth/demo-bootstrap", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seedCatalog: true, createDemoUsers: true }),
      });
      if (!bootRes.ok) {
        const errData = await bootRes.json().catch(() => ({}));
        setMessage({
          type: "err",
          text: errData.error || "Unable to initialize demo account.",
        });
        return;
      }

      const demoEmail =
        role === "admin"
          ? "admin@digitalheroes.co.in"
          : "customer@digitalheroes.co.in";
      const demoPassword =
        role === "admin" ? "DemoAdmin2026!" : "DemoCustomer2026!";

      const supabase = createClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: demoEmail,
        password: demoPassword,
      });

      if (error) {
        setMessage({ type: "err", text: error.message });
        return;
      }

      router.push(role === "admin" ? "/admin" : nextPath || "/dashboard");
      router.refresh();
    } catch {
      setMessage({ type: "err", text: "Failed to sign into demo account." });
    } finally {
      setBootstrapping(false);
    }
  }

  return (
    <div className="mx-auto max-w-md space-y-6">
      <div className="rounded-2xl border border-[#DDD6CA] bg-[#FAF8F5] p-6 sm:p-8 shadow-sm space-y-6">
        <div>
          <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#2D6A4F]">
            SECURE ROLE-SEPARATED ACCESS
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

      {/* Evaluator Quick-Access Panel (§15 Test Credentials) */}
      <div className="rounded-2xl border border-[#DDD6CA] bg-[#111315] p-5 text-[#FAF8F5] space-y-3">
        <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] text-[#B97A3D]">
          <KeyRound className="h-3.5 w-3.5" />
          Evaluation Demo Accounts (1-Click Sign In)
        </div>
        <p className="text-xs text-[#A8A39A]">
          Seeds the 6 divisions & provisions verified Customer and Admin test
          accounts in your connected Supabase project.
        </p>
        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            disabled={bootstrapping}
            onClick={() => handleDemoLogin("customer")}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#2D6A4F] px-3 py-2.5 text-xs font-semibold text-white hover:bg-[#388060] cursor-pointer"
          >
            <UserCheck className="h-3.5 w-3.5" />
            Demo Customer
          </button>
          <button
            type="button"
            disabled={bootstrapping}
            onClick={() => handleDemoLogin("admin")}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 py-2.5 text-xs font-semibold text-white hover:bg-white/20 cursor-pointer"
          >
            <Shield className="h-3.5 w-3.5" />
            Demo Admin
          </button>
        </div>
        <div className="font-mono text-[10px] text-[#8E8980] space-y-0.5 pt-1">
          <div>Customer: customer@digitalheroes.co.in / DemoCustomer2026!</div>
          <div>Admin: admin@digitalheroes.co.in / DemoAdmin2026!</div>
        </div>
      </div>
    </div>
  );
}
