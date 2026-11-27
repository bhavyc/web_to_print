"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Bookmark,
  CheckCircle2,
  Clock,
  FileCheck2,
  FileText,
  History,
  MessageSquareWarning,
  Package,
  RefreshCw,
  ShieldCheck,
  User,
} from "lucide-react";
import { formatGBP } from "@/lib/pricing/engine";
import { PIPELINE_STAGES, type PipelineStatus } from "@/types/print";

export interface DashboardProof {
  id: string;
  version_number: number;
  version_label: string;
  status: string;
  preview_svg: string | null;
  created_at: string;
}

export interface DashboardApprovalLog {
  id: string;
  version_label: string;
  action: string;
  actor_email: string;
  actor_role: string;
  comment: string;
  created_at: string;
}

export interface DashboardOrder {
  id: string;
  order_number: string;
  product_id: string;
  division_slug: string;
  product_name: string;
  status: PipelineStatus;
  configuration: {
    widthMm: number;
    heightMm: number;
    orientation: string;
    materialId: string;
    finishId: string;
    quantity: number;
  };
  artwork_mode: string;
  uploaded_file_name: string | null;
  row_count: number;
  quantity: number;
  subtotal_ex_vat: number;
  vat_amount: number;
  total_inc_vat: number;
  discount_pct: number;
  payment_status: string;
  created_at: string;
  proofs: DashboardProof[];
  proof_approval_logs: DashboardApprovalLog[];
}

export interface DashboardDesign {
  id: string;
  product_id: string;
  title: string;
  configuration: {
    widthMm: number;
    heightMm: number;
    quantity: number;
    materialId: string;
    finishId: string;
  };
  artwork_mode: string;
  print_readiness_score: number;
  preview_svg: string | null;
  updated_at: string;
  products?: { name: string; slug: string } | null;
}

export interface CustomerProfile {
  id: string;
  email: string;
  full_name: string;
  company_name: string;
  phone: string;
  role: string;
  shipping_address: {
    line1?: string;
    city?: string;
    postcode?: string;
    country?: string;
  };
}

export function CustomerDashboard({
  profile,
  orders: initialOrders,
  designs,
  highlightOrder,
}: {
  profile: CustomerProfile;
  orders: DashboardOrder[];
  designs: DashboardDesign[];
  highlightOrder?: string;
}) {
  const router = useRouter();
  const [orders, setOrders] = useState<DashboardOrder[]>(initialOrders);
  const [activeTab, setActiveTab] = useState<
    "orders" | "proofs" | "designs" | "account"
  >(highlightOrder ? "proofs" : "orders");
  const [commentByProof, setCommentByProof] = useState<Record<string, string>>(
    {}
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: "ok" | "err"; text: string } | null>(
    highlightOrder
      ? {
          type: "ok",
          text: `Order ${highlightOrder} confirmed! Review Proof v1 below to unlock production.`,
        }
      : null
  );

  // Account form state
  const [fullName, setFullName] = useState(profile.full_name || "");
  const [companyName, setCompanyName] = useState(profile.company_name || "");
  const [phone, setPhone] = useState(profile.phone || "");
  const [addrLine1, setAddrLine1] = useState(profile.shipping_address?.line1 || "");
  const [addrCity, setAddrCity] = useState(profile.shipping_address?.city || "");
  const [addrPostcode, setAddrPostcode] = useState(
    profile.shipping_address?.postcode || ""
  );

  const activeProofOrders = orders.filter((o) =>
    o.proofs?.some((p) => p.status === "pending_review" || p.status === "changes_requested")
  );

  // Only fetch orders client-side if a newly placed order isn't in the SSR payload yet
  useEffect(() => {
    if (!highlightOrder) return;
    if (initialOrders.some((o) => o.order_number === highlightOrder)) return;
    let cancelled = false;
    fetch("/api/orders", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.orders) {
          setOrders(data.orders as DashboardOrder[]);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [highlightOrder, initialOrders]);

  async function refreshOrders() {
    const res = await fetch("/api/orders", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setOrders(data.orders ?? []);
    }
  }

  async function handleProofAction(
    orderId: string,
    proofId: string,
    action: "approved" | "changes_requested"
  ) {
    setBusyId(proofId);
    setBanner(null);
    try {
      const res = await fetch(`/api/orders/${orderId}/proofs`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          proofId,
          action,
          comment: commentByProof[proofId] ?? "",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({ type: "err", text: data.error || "Proof update failed" });
      } else {
        setBanner({
          type: "ok",
          text:
            action === "approved"
              ? `Proof approved! ${data.generatedCount ?? ""} high-res print files generated and order released to PRODUCTION.`
              : "Change request logged. Production remains locked until a revised proof is approved.",
        });
        await refreshOrders();
        router.refresh();
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleReorder(orderId: string) {
    setBusyId(orderId);
    setBanner(null);
    try {
      const res = await fetch(`/api/orders/${orderId}/reorder`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({ type: "err", text: data.error || "Reorder failed" });
      } else {
        setBanner({
          type: "ok",
          text: `One-click reorder ${data.order.order_number} placed! Proof v1 is ready for sign-off.`,
        });
        await refreshOrders();
        setActiveTab("proofs");
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setBusyId("profile");
    setBanner(null);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: fullName,
          company_name: companyName,
          phone,
          shipping_address: {
            line1: addrLine1,
            city: addrCity,
            postcode: addrPostcode,
            country: "United Kingdom",
          },
        }),
      });
      if (res.ok) {
        setBanner({ type: "ok", text: "Account profile & dispatch defaults saved." });
      } else {
        setBanner({ type: "err", text: "Unable to save profile." });
      }
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      {/* Header & Account Summary */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 rounded-2xl border border-[#DDD6CA] bg-[#FAF8F5] p-6">
        <div>
          <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#2D6A4F]">
            CUSTOMER PORTAL
          </span>
          <h1 className="mt-1 font-[family-name:var(--font-display)] text-2xl font-bold text-[#111315]">
            Welcome, {profile.full_name || profile.email}
          </h1>
          <p className="text-xs text-[#5B5A55]">
            {profile.company_name ? `${profile.company_name} · ` : ""}
            {profile.email} · {orders.length} orders · {designs.length} saved
            designs
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/studio/custom-vinyl-labels"
            className="rounded-xl bg-[#2D6A4F] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#214E3A] transition-colors"
          >
            + New Print Job
          </Link>
        </div>
      </div>

      {banner && (
        <div
          className={`flex items-center justify-between rounded-xl border px-4 py-3 text-xs font-medium ${
            banner.type === "ok"
              ? "border-[#2D6A4F]/30 bg-[#2D6A4F]/10 text-[#214E3A]"
              : "border-red-300 bg-red-50 text-red-800"
          }`}
        >
          <span>{banner.text}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="font-mono underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Module Navigation Tabs (All 6 §10 modules cleanly accessible) */}
      <div className="flex flex-wrap gap-2 border-b border-[#DDD6CA] pb-3">
        {[
          { id: "orders", label: `Order History (${orders.length})`, icon: Package },
          {
            id: "proofs",
            label: `Active Proofs (${activeProofOrders.length})`,
            icon: FileCheck2,
          },
          {
            id: "designs",
            label: `Saved Designs (${designs.length})`,
            icon: Bookmark,
          },
          { id: "account", label: "Account & Profile", icon: User },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === tab.id
                  ? "bg-[#111315] text-white"
                  : "border border-[#DDD6CA] bg-[#FAF8F5] text-[#5B5A55] hover:text-[#111315]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* MODULE 1 & 5 & 6: ORDER HISTORY + ONE-CLICK REORDER + INVOICES */}
      {activeTab === "orders" && (
        <div className="space-y-4">
          {orders.length === 0 ? (
            <div className="rounded-2xl border border-[#DDD6CA] bg-[#FAF8F5] p-10 text-center space-y-3">
              <Package className="mx-auto h-8 w-8 text-[#5B5A55]" />
              <p className="text-sm font-semibold">No orders yet</p>
              <p className="text-xs text-[#5B5A55]">
                Configure any product in the studio to place your first
                transactional order.
              </p>
              <Link
                href="/studio/tyvek-race-bibs"
                className="inline-block rounded-xl bg-[#2D6A4F] px-5 py-2.5 text-xs font-semibold text-white"
              >
                Open Print Studio
              </Link>
            </div>
          ) : (
            orders.map((order) => {
              const sortedProofs = [...(order.proofs ?? [])].sort(
                (a, b) => b.version_number - a.version_number
              );
              const latestProof = sortedProofs[0];
              const stageIdx = PIPELINE_STAGES.indexOf(order.status);

              return (
                <article
                  key={order.id}
                  className="rounded-2xl border border-[#DDD6CA] bg-[#FAF8F5] p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono text-sm font-bold text-[#111315]">
                          {order.order_number}
                        </span>
                        <span className="rounded-full bg-[#2D6A4F]/15 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase text-[#2D6A4F]">
                          {order.status}
                        </span>
                        {latestProof && (
                          <span className="rounded-full border border-[#DDD6CA] px-2.5 py-0.5 font-mono text-[10px] text-[#5B5A55]">
                            Proof {latestProof.version_label}:{" "}
                            {latestProof.status.replace("_", " ")}
                          </span>
                        )}
                      </div>
                      <h3 className="mt-1 font-[family-name:var(--font-display)] text-lg font-bold">
                        {order.product_name}
                      </h3>
                      <p className="font-mono text-[11px] text-[#5B5A55]">
                        {order.quantity} units · {order.configuration.widthMm}×
                        {order.configuration.heightMm}mm ·{" "}
                        {order.row_count > 1
                          ? `${order.row_count} CSV rows merged`
                          : "Standard artwork"}{" "}
                        · Placed{" "}
                        {new Date(order.created_at).toLocaleDateString("en-GB")}
                      </p>
                    </div>

                    <div className="text-right">
                      <div className="font-[family-name:var(--font-display)] text-xl font-bold">
                        {formatGBP(Number(order.total_inc_vat))}
                      </div>
                      <div className="font-mono text-[10px] text-[#5B5A55]">
                        VAT inc. · {order.payment_status.toUpperCase()}
                      </div>
                    </div>
                  </div>

                  {/* Pipeline Progress Bar (3 cols on phone, 6 cols on desktop) */}
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 pt-1">
                    {PIPELINE_STAGES.map((st, idx) => (
                      <div key={st} className="space-y-1">
                        <div
                          className={`h-1.5 rounded-full ${
                            idx <= stageIdx ? "bg-[#2D6A4F]" : "bg-[#E4DDD1]"
                          }`}
                        />
                        <span className="block font-mono text-[9px] text-center text-[#5B5A55] truncate">
                          {st}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Customer Actions: View Proof, Download VAT Invoice, One-Click Reorder */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EAE4D9] pt-3">
                    <span className="font-mono text-[10px] text-[#5B5A55]">
                      Payment: {order.payment_status.toUpperCase()} · Invoice ready
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      {latestProof?.status === "pending_review" && (
                        <button
                          type="button"
                          onClick={() => setActiveTab("proofs")}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#B97A3D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#9C642E] cursor-pointer"
                        >
                          <Clock className="h-3.5 w-3.5" />
                          Review Proof {latestProof.version_label}
                        </button>
                      )}
                      <a
                        href={`/api/orders/${order.id}/invoice`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD6CA] bg-white px-3 py-1.5 text-xs font-medium text-[#111315] hover:border-[#111315]"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        Invoice PDF
                      </a>
                      <button
                        type="button"
                        disabled={busyId === order.id}
                        onClick={() => handleReorder(order.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#111315] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#2D6A4F] transition-colors cursor-pointer"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        {busyId === order.id ? "Reordering..." : "One-Click Reorder"}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
      )}

      {/* MODULE 4: VERSIONED PROOFS & APPROVAL GATE (§08) */}
      {activeTab === "proofs" && (
        <div className="space-y-5">
          {orders.map((order) => {
            const proofs = [...(order.proofs ?? [])].sort(
              (a, b) => b.version_number - a.version_number
            );
            const activeProof = proofs[0];
            if (!activeProof) return null;

            return (
              <div
                key={order.id}
                className="rounded-2xl border border-[#DDD6CA] bg-[#FAF8F5] p-4 sm:p-5 grid gap-5 sm:gap-6 lg:grid-cols-12"
              >
                <div className="lg:col-span-5 min-w-0 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-[#111315]">
                      {order.order_number} · Proof {activeProof.version_label}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase ${
                        activeProof.status === "approved"
                          ? "bg-[#2D6A4F]/15 text-[#2D6A4F]"
                          : activeProof.status === "changes_requested"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-[#B97A3D]/15 text-[#8C5A28]"
                      }`}
                    >
                      {activeProof.status.replace("_", " ")}
                    </span>
                  </div>

                  {activeProof.preview_svg ? (
                    <div
                      className="overflow-hidden rounded-xl border border-[#DDD6CA] bg-white p-3 [&>svg]:w-full [&>svg]:h-auto"
                      dangerouslySetInnerHTML={{ __html: activeProof.preview_svg }}
                    />
                  ) : (
                    <div className="rounded-xl border border-dashed border-[#DDD6CA] bg-[#F3EFE8] p-8 text-center text-xs text-[#5B5A55]">
                      Uploaded Artwork: {order.uploaded_file_name || "Press PDF/SVG"}
                    </div>
                  )}

                  {/* Version History Chips */}
                  <div className="flex flex-wrap gap-1.5">
                    {proofs.map((p) => (
                      <span
                        key={p.id}
                        className="rounded border border-[#DDD6CA] bg-white px-2 py-0.5 font-mono text-[10px] text-[#5B5A55]"
                      >
                        {p.version_label}: {p.status}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="lg:col-span-7 min-w-0 flex flex-col justify-between space-y-4">
                  <div className="space-y-3">
                    <h3 className="font-[family-name:var(--font-display)] text-lg font-bold">
                      {order.product_name} ({order.quantity} units)
                    </h3>
                    <p className="text-xs text-[#5B5A55]">
                      {order.configuration.widthMm}×{order.configuration.heightMm}mm ·{" "}
                      Approving unlocks server-side 300 DPI print-ready files for
                      press production.
                    </p>

                    {activeProof.status === "pending_review" && (
                      <div className="space-y-3 rounded-xl border border-[#DDD6CA] bg-[#F3EFE8]/60 p-4">
                        <textarea
                          rows={2}
                          value={commentByProof[activeProof.id] ?? ""}
                          onChange={(e) =>
                            setCommentByProof((prev) => ({
                              ...prev,
                              [activeProof.id]: e.target.value,
                            }))
                          }
                          placeholder="Optional sign-off note (or required revision instructions if requesting changes)..."
                          className="w-full rounded-lg border border-[#DDD6CA] bg-white px-3 py-2 text-xs"
                        />
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={busyId === activeProof.id}
                            onClick={() =>
                              handleProofAction(order.id, activeProof.id, "approved")
                            }
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2D6A4F] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#214E3A] cursor-pointer"
                          >
                            <CheckCircle2 className="h-4 w-4" />
                            {busyId === activeProof.id
                              ? "Generating Print Files..."
                              : `Approve Proof ${activeProof.version_label}`}
                          </button>
                          <button
                            type="button"
                            disabled={busyId === activeProof.id}
                            onClick={() =>
                              handleProofAction(
                                order.id,
                                activeProof.id,
                                "changes_requested"
                              )
                            }
                            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
                          >
                            <MessageSquareWarning className="h-4 w-4" />
                            Request Changes
                          </button>
                        </div>
                      </div>
                    )}

                    {activeProof.status === "changes_requested" && (
                      <div className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                        Changes requested — awaiting revised proof revision (v
                        {activeProof.version_number + 1}) from production team.
                      </div>
                    )}

                    {activeProof.status === "approved" && (
                      <div className="flex items-center gap-2 rounded-xl border border-[#2D6A4F]/30 bg-[#2D6A4F]/10 p-3 text-xs text-[#214E3A]">
                        <ShieldCheck className="h-4 w-4 shrink-0" />
                        Approved! Server-side print files unlocked for press team.
                      </div>
                    )}
                  </div>

                  {/* Approval Audit Log (§08) */}
                  <div className="border-t border-[#EAE4D9] pt-3 space-y-1.5">
                    <span className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-[#5B5A55]">
                      <History className="h-3 w-3" /> Approval Audit Trail
                    </span>
                    <ul className="space-y-1 max-h-28 overflow-y-auto">
                      {(order.proof_approval_logs ?? []).map((log) => (
                        <li
                          key={log.id}
                          className="font-mono text-[11px] text-[#5B5A55]"
                        >
                          <span className="font-semibold text-[#111315]">
                            [{log.version_label} · {log.action}]
                          </span>{" "}
                          by {log.actor_email} — {log.comment}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* MODULE 3: SAVED DESIGNS & READINESS SCORE (§10) */}
      {activeTab === "designs" && (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {designs.length === 0 ? (
            <div className="sm:col-span-2 lg:col-span-3 rounded-2xl border border-[#DDD6CA] bg-[#FAF8F5] p-10 text-center text-xs text-[#5B5A55]">
              No saved designs yet. Use &ldquo;Save Design to Account&rdquo; in
              the Studio to reuse artwork specs anytime.
            </div>
          ) : (
            designs.map((d) => (
              <div
                key={d.id}
                className="flex flex-col justify-between rounded-2xl border border-[#DDD6CA] bg-[#FAF8F5] overflow-hidden"
              >
                <div className="p-4 border-b border-[#DDD6CA] bg-white">
                  {d.preview_svg ? (
                    <div
                      className="h-36 flex items-center justify-center [&>svg]:max-h-full [&>svg]:w-auto"
                      dangerouslySetInnerHTML={{ __html: d.preview_svg }}
                    />
                  ) : (
                    <div className="h-36 flex items-center justify-center font-mono text-xs text-[#5B5A55]">
                      Uploaded Artwork ({d.artwork_mode})
                    </div>
                  )}
                </div>
                <div className="p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] uppercase text-[#2D6A4F]">
                      Readiness Score: {d.print_readiness_score}/100
                    </span>
                    <span className="font-mono text-[10px] text-[#5B5A55]">
                      {d.configuration.widthMm}×{d.configuration.heightMm}mm
                    </span>
                  </div>
                  <h3 className="font-[family-name:var(--font-display)] text-base font-bold">
                    {d.title}
                  </h3>
                  <Link
                    href={`/studio/${d.products?.slug ?? "custom-vinyl-labels"}?w=${d.configuration.widthMm}&h=${d.configuration.heightMm}&q=${d.configuration.quantity}&m=${d.configuration.materialId}&f=${d.configuration.finishId}&designId=${d.id}`}
                    className="block w-full rounded-lg bg-[#111315] py-2 text-center text-xs font-semibold text-white hover:bg-[#2D6A4F]"
                  >
                    Open in Studio
                  </Link>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* MODULE 1: ACCOUNT & PROFILE STATUS (§10) */}
      {activeTab === "account" && (
        <form
          onSubmit={handleSaveProfile}
          className="max-w-2xl rounded-2xl border border-[#DDD6CA] bg-[#FAF8F5] p-6 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-[#DDD6CA] pb-3">
            <div>
              <h2 className="font-[family-name:var(--font-display)] text-lg font-bold">
                Account & Profile Settings
              </h2>
              <p className="font-mono text-[11px] text-[#5B5A55]">
                Role: {profile.role.toUpperCase()} · Verified Session
              </p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block font-mono text-[10px] uppercase text-[#5B5A55] mb-1">
                Full Name
              </label>
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-lg border border-[#DDD6CA] bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block font-mono text-[10px] uppercase text-[#5B5A55] mb-1">
                Company / Club
              </label>
              <input
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="w-full rounded-lg border border-[#DDD6CA] bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block font-mono text-[10px] uppercase text-[#5B5A55] mb-1">
                Phone
              </label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-lg border border-[#DDD6CA] bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block font-mono text-[10px] uppercase text-[#5B5A55] mb-1">
                Default Dispatch Line 1
              </label>
              <input
                value={addrLine1}
                onChange={(e) => setAddrLine1(e.target.value)}
                className="w-full rounded-lg border border-[#DDD6CA] bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block font-mono text-[10px] uppercase text-[#5B5A55] mb-1">
                City
              </label>
              <input
                value={addrCity}
                onChange={(e) => setAddrCity(e.target.value)}
                className="w-full rounded-lg border border-[#DDD6CA] bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block font-mono text-[10px] uppercase text-[#5B5A55] mb-1">
                Postcode
              </label>
              <input
                value={addrPostcode}
                onChange={(e) => setAddrPostcode(e.target.value)}
                className="w-full rounded-lg border border-[#DDD6CA] bg-white px-3 py-2 text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={busyId === "profile"}
            className="rounded-xl bg-[#2D6A4F] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#214E3A] cursor-pointer"
          >
            {busyId === "profile" ? "Saving..." : "Save Account Settings"}
          </button>
        </form>
      )}
    </div>
  );
}
