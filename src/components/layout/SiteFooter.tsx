import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="border-t border-[#DDD6CA] bg-[#111315] text-[#FAF8F5]">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-8 md:grid-cols-4">
          <div className="md:col-span-2">
            <div className="flex items-center gap-2.5 mb-3">
              <span className="flex h-7 w-7 items-center justify-center rounded bg-[#2D6A4F] font-mono text-xs font-bold text-white">
                DH
              </span>
              <span className="font-[family-name:var(--font-display)] text-base font-bold">
                Digital Heroes Press
              </span>
            </div>
            <p className="max-w-md text-sm text-[#A8A39A] leading-relaxed">
              Subscription-free transactional web-to-print platform. Six print
              divisions, parameter-driven sizing, live proof approvals, and
              automated 300 DPI print-ready output.
            </p>
          </div>

          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#B97A3D] mb-3">
              Print Divisions
            </p>
            <ul className="space-y-1.5 text-xs text-[#D4CFC7]">
              <li>
                <Link href="/studio/custom-vinyl-labels" className="hover:text-white">
                  Labels & Stickers
                </Link>
              </li>
              <li>
                <Link href="/studio/tyvek-race-bibs" className="hover:text-white">
                  Race & Event Numbers
                </Link>
              </li>
              <li>
                <Link href="/studio/mtb-enduro-plate" className="hover:text-white">
                  MTB Boards
                </Link>
              </li>
              <li>
                <Link href="/studio/precision-industrial-stamp" className="hover:text-white">
                  Stamps
                </Link>
              </li>
              <li>
                <Link href="/studio/architectural-award-trophy" className="hover:text-white">
                  Trophies
                </Link>
              </li>
              <li>
                <Link href="/studio/bespoke-laser-cut-panel" className="hover:text-white">
                  Laser-Cut Work
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#B97A3D] mb-3">
              Platform Access
            </p>
            <ul className="space-y-1.5 text-xs text-[#D4CFC7]">
              <li>
                <Link href="/login" className="hover:text-white">
                  Customer & Admin Login
                </Link>
              </li>
              <li>
                <Link href="/dashboard" className="hover:text-white">
                  Customer Dashboard
                </Link>
              </li>
              <li>
                <Link href="/admin" className="hover:text-white">
                  Production Pipeline
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-t border-white/10 pt-6 font-mono text-[11px] text-[#8E8980]">
          <span>© 2026 DIGITAL HEROES PRESS · CUSTOM WEB-TO-PRINT PLATFORM</span>
          <span>BOUTIQUE-INDUSTRIAL · SERVER-SIDE 300 DPI RIP · XERO-READY</span>
        </div>
      </div>
    </footer>
  );
}
