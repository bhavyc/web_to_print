import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ArrowUpRight } from "lucide-react";
import { getAuthenticatedActor } from "@/lib/supabase/auth";
import { MobileNavDrawer } from "./MobileNavDrawer";
import { SignOutButton } from "./SignOutButton";

async function HeaderAuthControls() {
  await connection();
  const actor = await getAuthenticatedActor();

  return (
    <div className="flex items-center gap-2">
      {!actor ? (
        <>
          <Link
            href="/login"
            className="hidden sm:inline-flex rounded-lg px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider text-[#111315] hover:bg-[#EAE3D7] transition-colors"
          >
            Sign In
          </Link>
          <Link
            href="/studio/tyvek-race-bibs"
            className="inline-flex items-center gap-1 rounded-lg bg-[#245C43] px-3 py-1.5 sm:px-4 sm:py-2 text-xs font-semibold text-[#FAF8F4] hover:bg-[#1B4733] transition-colors shadow-xs whitespace-nowrap"
          >
            <span>Open Studio</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </>
      ) : (
        <>
          <Link
            href="/dashboard"
            className="rounded-lg border border-[#D8D0C2] bg-white px-2.5 py-1.5 sm:px-3 text-xs font-semibold text-[#111315] hover:border-[#245C43] transition-colors whitespace-nowrap"
          >
            Dashboard
          </Link>
          {actor.role === "admin" && (
            <Link
              href="/admin"
              className="hidden sm:inline-flex rounded-lg bg-[#111315] px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider text-[#FAF8F4] hover:bg-[#245C43] transition-colors whitespace-nowrap"
            >
              Console
            </Link>
          )}
          <SignOutButton email={actor.email} />
        </>
      )}

      <MobileNavDrawer
        isAuthenticated={Boolean(actor)}
        isAdmin={actor?.role === "admin"}
      />
    </div>
  );
}

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-[#DDD5C7] bg-[#FAF8F4]/95 backdrop-blur-lg">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3.5 py-2.5 sm:px-6 sm:py-3 lg:px-8">
        <div className="flex items-center gap-6 lg:gap-8 min-w-0">
          <Link href="/" className="group flex items-center gap-2.5 min-w-0">
            <span className="relative flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-lg bg-[#111315] font-mono text-xs font-bold text-[#FAF8F4] group-hover:bg-[#245C43] transition-colors">
              DH
              <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-[#C07A38] ring-2 ring-[#FAF8F4]" />
            </span>
            <div className="leading-tight truncate">
              <span className="block font-display text-sm font-bold tracking-tight text-[#111315] truncate">
                Digital Heroes
              </span>
              <span className="block font-mono text-[9px] sm:text-[10px] uppercase tracking-[0.18em] text-[#5A5852] truncate">
                Press · 6 Divisions
              </span>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-5 lg:gap-6 text-xs font-medium text-[#5A5852]">
            <Link
              href="/#divisions"
              className="hover:text-[#111315] transition-colors whitespace-nowrap"
            >
              Print Divisions
            </Link>
            <Link
              href="/#calculator"
              className="hover:text-[#111315] transition-colors whitespace-nowrap"
            >
              Price Calculator
            </Link>
            <Link
              href="/#gallery"
              className="hover:text-[#111315] transition-colors whitespace-nowrap"
            >
              Live Specimens
            </Link>
            <Link
              href="/studio/custom-vinyl-labels"
              className="hover:text-[#111315] transition-colors whitespace-nowrap"
            >
              Print Studio
            </Link>
          </nav>
        </div>

        <Suspense
          fallback={
            <div className="h-8 w-28 animate-pulse rounded-lg bg-[#E6DFD2]" />
          }
        >
          <HeaderAuthControls />
        </Suspense>
      </div>
    </header>
  );
}
