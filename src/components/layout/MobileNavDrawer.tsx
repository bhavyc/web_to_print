"use client";

import Link from "next/link";
import { useState } from "react";
import { Menu, X } from "lucide-react";

export function MobileNavDrawer({
  isAuthenticated,
  isAdmin,
}: {
  isAuthenticated: boolean;
  isAdmin: boolean;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="md:hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={open ? "Close menu" : "Open menu"}
        aria-expanded={open}
        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#D8D0C2] bg-white text-[#111315] cursor-pointer"
      >
        {open ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
      </button>

      {open && (
        <div className="fixed inset-x-0 top-[61px] z-50 border-b border-[#DDD5C7] bg-[#FAF8F4] px-4 py-4 shadow-xl">
          <nav className="flex flex-col space-y-1 text-sm font-medium text-[#111315]">
            <Link
              href="/#divisions"
              onClick={() => setOpen(false)}
              className="rounded-lg px-3 py-2.5 hover:bg-[#EFE9DD]"
            >
              6 Print Divisions
            </Link>
            <Link
              href="/#calculator"
              onClick={() => setOpen(false)}
              className="rounded-lg px-3 py-2.5 hover:bg-[#EFE9DD]"
            >
              Instant Price Calculator
            </Link>
            <Link
              href="/#gallery"
              onClick={() => setOpen(false)}
              className="rounded-lg px-3 py-2.5 hover:bg-[#EFE9DD]"
            >
              Live Work Specimens
            </Link>
            <Link
              href="/studio/tyvek-race-bibs"
              onClick={() => setOpen(false)}
              className="rounded-lg px-3 py-2.5 hover:bg-[#EFE9DD]"
            >
              Web-to-Print Studio
            </Link>

            <div className="my-2 border-t border-[#E4DDD1] pt-2 flex flex-col gap-2">
              {isAuthenticated ? (
                <>
                  <Link
                    href="/dashboard"
                    onClick={() => setOpen(false)}
                    className="rounded-xl border border-[#D8D0C2] bg-white px-4 py-2.5 text-center text-xs font-semibold"
                  >
                    Customer Dashboard
                  </Link>
                  {isAdmin && (
                    <Link
                      href="/admin"
                      onClick={() => setOpen(false)}
                      className="rounded-xl bg-[#111315] px-4 py-2.5 text-center font-mono text-xs uppercase tracking-wider text-white"
                    >
                      Production Console
                    </Link>
                  )}
                </>
              ) : (
                <Link
                  href="/login"
                  onClick={() => setOpen(false)}
                  className="rounded-xl bg-[#245C43] px-4 py-2.5 text-center text-xs font-semibold text-white"
                >
                  Sign In / Demo Accounts
                </Link>
              )}
            </div>
          </nav>
        </div>
      )}
    </div>
  );
}
