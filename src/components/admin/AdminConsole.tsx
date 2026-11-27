"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Archive,
  BarChart3,
  CheckCircle2,
  Download,
  FileArchive,
  FileCode2,
  FileSpreadsheet,
  Lock,
  Mail,
  RefreshCw,
  Search,
  Settings2,
  Unlock,
  Users,
} from "lucide-react";
import { formatGBP } from "@/lib/pricing/engine";
import {
  PIPELINE_STAGES,
  type Division,
  type PipelineStatus,
  type Product,
  type ProductTemplate,
} from "@/types/print";

interface AdminOrderRow {
  id: string;
  order_number: string;
  division_slug: string;
  product_name: string;
  status: PipelineStatus;
  quantity: number;
  row_count: number;
  subtotal_ex_vat: number;
  vat_amount: number;
  total_inc_vat: number;
  is_archived: boolean;
  created_at: string;
  configuration: { widthMm: number; heightMm: number };
  profiles?: { full_name: string; email: string; company_name: string } | null;
  proofs?: { id: string; version_number: number; version_label: string; status: string }[];
  production_files?: {
    id: string;
    output_folder: string;
    file_name: string;
    file_type: string;
    file_size_bytes: number;
    dpi: number;
  }[];
  proof_approval_logs?: {
    id: string;
    version_label: string;
    action: string;
    actor_email: string;
    comment: string;
    created_at: string;
  }[];
}

interface AnalyticsData {
  summary: {
    totalOrders: number;
    totalRevenueIncVat: number;
    totalRevenueExVat: number;
    totalUnits: number;
    unlockedCount: number;
    totalUsers: number;
  };
  byDivision: {
    division: string;
    orders: number;
    units: number;
    revenueIncVat: number;
  }[];
  byStage: Record<string, number>;
  recentEmails: {
    id: string;
    recipient_email: string;
    event_type: string;
    subject: string;
    delivery_status: string;
    created_at: string;
  }[];
}

interface AdminUserRow {
  id: string;
  email: string;
  full_name: string;
  company_name: string;
  role: "customer" | "admin";
  created_at: string;
}

export function AdminConsole({
  divisions,
  adminEmail,
}: {
  divisions: Division[];
  adminEmail: string;
}) {
  const [tab, setTab] = useState<"pipeline" | "analytics" | "catalog" | "users">(
    "pipeline"
  );
  const [orders, setOrders] = useState<AdminOrderRow[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [templates, setTemplates] = useState<ProductTemplate[]>([]);
  const [users, setUsers] = useState<AdminUserRow[]>([]);

  const [statusFilter, setStatusFilter] = useState("ALL");
  const [divisionFilter, setDivisionFilter] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [showArchived, setShowArchived] = useState(false);

  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  const loadOrders = useCallback(async () => {
    const qs = new URLSearchParams({
      status: statusFilter,
      division: divisionFilter,
      q: searchQuery,
      archived: String(showArchived),
    });
    const res = await fetch(`/api/admin/orders?${qs.toString()}`);
    if (res.ok) {
      const data = await res.json();
      setOrders(data.orders ?? []);
    }
    setLoading(false);
  }, [statusFilter, divisionFilter, searchQuery, showArchived]);

  const loadCatalogAndUsers = useCallback(async () => {
    const [catRes, usrRes] = await Promise.all([
      fetch("/api/admin/catalog"),
      fetch("/api/admin/users"),
    ]);
    if (catRes.ok) {
      const d = await catRes.json();
      setProducts(d.products ?? []);
      setTemplates(d.templates ?? []);
    }
    if (usrRes.ok) {
      const u = await usrRes.json();
      setUsers(u.users ?? []);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const qs = new URLSearchParams({
      status: statusFilter,
      division: divisionFilter,
      q: searchQuery,
      archived: String(showArchived),
    });
    fetch(`/api/admin/orders?${qs.toString()}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;
        if (data) setOrders(data.orders ?? []);
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [statusFilter, divisionFilter, searchQuery, showArchived]);

  useEffect(() => {
    let cancelled = false;
    if (tab === "analytics") {
      fetch("/api/admin/analytics")
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!cancelled && data) setAnalytics(data);
        });
    }
    if (tab === "catalog" || tab === "users") {
      Promise.all([fetch("/api/admin/catalog"), fetch("/api/admin/users")]).then(
        async ([catRes, usrRes]) => {
          if (cancelled) return;
          if (catRes.ok) {
            const d = await catRes.json();
            setProducts(d.products ?? []);
            setTemplates(d.templates ?? []);
          }
          if (usrRes.ok) {
            const u = await usrRes.json();
            setUsers(u.users ?? []);
          }
        }
      );
    }
    return () => {
      cancelled = true;
    };
  }, [tab]);

  async function advanceOrderStage(orderId: string, nextStatus: PipelineStatus) {
    setBusyId(orderId);
    setNotice(null);
    const res = await fetch("/api/admin/orders", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderId, status: nextStatus }),
    });
    const data = await res.json();
    if (!res.ok) {
      setNotice({ type: "err", text: data.error || "Stage transition blocked" });
    } else {
      setNotice({
        type: "ok",
        text: `Order ${data.order.order_number} advanced to ${nextStatus}. Notification logged.`,
      });
      await loadOrders();
    }
    setBusyId(null);
  }

  async function toggleArchive(orderId: string, archive: boolean) {
    setBusyId(orderId);
    const res = await fetch("/api/admin/orders", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderId, isArchived: archive }),
    });
    if (res.ok) {
      setNotice({
        type: "ok",
        text: archive ? "Order moved to Archive." : "Order restored from Archive.",
      });
      await loadOrders();
    }
    setBusyId(null);
  }

  async function issueRevisedProof(orderId: string) {
    setBusyId(orderId);
    setNotice(null);
    const res = await fetch(`/api/orders/${orderId}/proofs`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        comment: "Revised artwork proof issued by pre-press operator.",
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setNotice({ type: "err", text: data.error || "Failed to issue proof" });
    } else {
      setNotice({
        type: "ok",
        text: `Issued Proof ${data.proof.version_label} and notified customer.`,
      });
      await loadOrders();
    }
    setBusyId(null);
  }

  async function regenerateProductionFiles(orderId: string) {
    setBusyId(orderId);
    setNotice(null);
    const res = await fetch(`/api/admin/orders/${orderId}/production-files`, {
      method: "POST",
    });
    const data = await res.json();
    if (!res.ok) {
      setNotice({ type: "err", text: data.error || "Regeneration failed" });
    } else {
      setNotice({
        type: "ok",
        text: `Generated ${data.files?.length ?? 0} production files in ${data.outputFolder}.`,
      });
      await loadOrders();
    }
    setBusyId(null);
  }

  async function updateProductPricing(p: Product) {
    setBusyId(p.id);
    const res = await fetch("/api/admin/catalog", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        target: "product",
        id: p.id,
        base_setup_fee: Number(p.base_setup_fee),
        rate_per_sq_cm: Number(p.rate_per_sq_cm),
        bleed_mm: Number(p.bleed_mm),
        safe_margin_mm: Number(p.safe_margin_mm),
        is_active: p.is_active,
      }),
    });
    if (res.ok) {
      setNotice({ type: "ok", text: `Updated parametric rules for ${p.name}.` });
    }
    setBusyId(null);
  }

  async function updateTemplateConfig(tpl: ProductTemplate) {
    setBusyId(tpl.id);
    const res = await fetch("/api/admin/catalog", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        target: "template",
        id: tpl.id,
        name: tpl.name,
        background_color: tpl.background_color,
        accent_color: tpl.accent_color,
        is_active: tpl.is_active,
      }),
    });
    if (res.ok) {
      setNotice({ type: "ok", text: `Updated template "${tpl.name}".` });
    }
    setBusyId(null);
  }

  async function updateUserRole(userId: string, role: "customer" | "admin") {
    setBusyId(userId);
    const res = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, role }),
    });
    if (res.ok) {
      setNotice({ type: "ok", text: `Updated user role to ${role}.` });
      await loadCatalogAndUsers();
    }
    setBusyId(null);
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      {/* Console Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 rounded-2xl bg-[#111315] p-6 text-[#FAF8F5]">
        <div>
          <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#B97A3D]">
            INTERNAL PRODUCTION CONSOLE · ADMIN ONLY
          </span>
          <h1 className="mt-1 font-[family-name:var(--font-display)] text-2xl font-bold">
            One Queue, Quote to Done.
          </h1>
          <p className="text-xs text-[#A8A39A]">
            Operator: {adminEmail} · Server-side RIP files unlock strictly after
            proof approval.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { id: "pipeline", label: "Production Pipeline", icon: FileSpreadsheet },
            { id: "analytics", label: "Reports & Analytics", icon: BarChart3 },
            { id: "catalog", label: "Products & Specs", icon: Settings2 },
            { id: "users", label: "Users & Roles", icon: Users },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as typeof tab)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  tab === item.id
                    ? "bg-[#2D6A4F] text-white"
                    : "bg-white/10 text-[#D4CFC7] hover:bg-white/20"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {notice && (
        <div
          className={`flex items-center justify-between rounded-xl border px-4 py-3 text-xs font-medium ${
            notice.type === "ok"
              ? "border-[#2D6A4F]/30 bg-[#2D6A4F]/10 text-[#214E3A]"
              : "border-red-300 bg-red-50 text-red-800"
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="font-mono underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* TAB 1: SEARCHABLE JOB PIPELINE */}
      {tab === "pipeline" && (
        <div className="space-y-5">
          {/* Search & Filters */}
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#DDD6CA] bg-[#FAF8F5] p-4">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#5B5A55]" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search order #, customer email, or product..."
                className="w-full rounded-lg border border-[#DDD6CA] bg-white pl-9 pr-3 py-2 text-xs"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-[#DDD6CA] bg-white px-3 py-2 font-mono text-xs"
            >
              <option value="ALL">All Stages</option>
              {PIPELINE_STAGES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>

            <select
              value={divisionFilter}
              onChange={(e) => setDivisionFilter(e.target.value)}
              className="rounded-lg border border-[#DDD6CA] bg-white px-3 py-2 font-mono text-xs"
            >
              <option value="ALL">All 6 Divisions</option>
              {divisions.map((d) => (
                <option key={d.slug} value={d.slug}>
                  {d.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setShowArchived((s) => !s)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 font-mono text-xs cursor-pointer ${
                showArchived
                  ? "bg-[#111315] text-white"
                  : "border border-[#DDD6CA] bg-white text-[#5B5A55]"
              }`}
            >
              <Archive className="h-3.5 w-3.5" />
              {showArchived ? "Viewing Archive" : "Active Queue"}
            </button>
          </div>

          {loading ? (
            <div className="rounded-2xl border border-[#DDD6CA] bg-[#FAF8F5] p-8 text-center font-mono text-xs text-[#5B5A55]">
              Loading production jobs...
            </div>
          ) : orders.length === 0 ? (
            <div className="rounded-2xl border border-[#DDD6CA] bg-[#FAF8F5] p-10 text-center text-xs text-[#5B5A55]">
              No jobs match the current filter.
            </div>
          ) : (
            <div className="space-y-4">
              {orders.map((order) => {
                const proofs = [...(order.proofs ?? [])].sort(
                  (a, b) => b.version_number - a.version_number
                );
                const latestProof = proofs[0];
                const isUnlocked = proofs.some((p) => p.status === "approved");
                const zipFile = order.production_files?.find(
                  (f) => f.file_type === "zip"
                );
                const singleFiles =
                  order.production_files?.filter((f) => f.file_type !== "zip") ??
                  [];

                return (
                  <article
                    key={order.id}
                    className="rounded-2xl border border-[#DDD6CA] bg-[#FAF8F5] p-5 space-y-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-bold text-[#111315]">
                            {order.order_number}
                          </span>
                          <span className="rounded bg-[#111315] px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                            {order.status}
                          </span>
                          {isUnlocked ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#2D6A4F]/15 px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#2D6A4F]">
                              <Unlock className="h-3 w-3" />
                              READY FOR PRODUCTION ({latestProof?.version_label} APPROVED)
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 font-mono text-[10px] font-bold text-amber-800">
                              <Lock className="h-3 w-3" />
                              FILES LOCKED ({latestProof?.status ?? "pending"})
                            </span>
                          )}
                        </div>
                        <h3 className="font-[family-name:var(--font-display)] text-lg font-bold">
                          {order.product_name} · {order.quantity} units (
                          {order.configuration.widthMm}×
                          {order.configuration.heightMm}mm)
                        </h3>
                        <p className="font-mono text-[11px] text-[#5B5A55]">
                          Customer: {order.profiles?.full_name} (
                          {order.profiles?.email}) ·{" "}
                          {order.row_count > 1
                            ? `${order.row_count} CSV rows`
                            : "Single artwork"}{" "}
                          · Total {formatGBP(Number(order.total_inc_vat))}
                        </p>
                      </div>

                      {/* Advance Pipeline Controls */}
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={order.status}
                          disabled={busyId === order.id}
                          onChange={(e) =>
                            advanceOrderStage(
                              order.id,
                              e.target.value as PipelineStatus
                            )
                          }
                          className="rounded-lg border border-[#DDD6CA] bg-white px-2.5 py-1.5 font-mono text-xs font-semibold"
                        >
                          {PIPELINE_STAGES.map((st) => (
                            <option key={st} value={st}>
                              Stage: {st}
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          onClick={() =>
                            toggleArchive(order.id, !order.is_archived)
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-[#DDD6CA] bg-white px-2.5 py-1.5 text-xs hover:border-[#111315] cursor-pointer"
                        >
                          <Archive className="h-3.5 w-3.5" />
                          {order.is_archived ? "Restore" : "Archive"}
                        </button>
                      </div>
                    </div>

                    {/* Proof & Approval Notes Strip */}
                    {order.proof_approval_logs && order.proof_approval_logs.length > 0 && (
                      <div className="rounded-lg border border-[#EAE4D9] bg-white px-3.5 py-2 font-mono text-[11px] text-[#5B5A55]">
                        <span className="font-semibold text-[#111315]">
                          Latest Proof Log [{order.proof_approval_logs[order.proof_approval_logs.length - 1].version_label} ·{" "}
                          {order.proof_approval_logs[order.proof_approval_logs.length - 1].action}]:
                        </span>{" "}
                        {order.proof_approval_logs[order.proof_approval_logs.length - 1].comment}
                      </div>
                    )}

                    {/* Production Files & Xero Export Strip */}
                    <div className="rounded-xl border border-[#DDD6CA] bg-[#F3EFE8]/70 p-3.5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                        <span className="font-mono text-[11px] font-semibold uppercase text-[#111315] break-all">
                          {zipFile
                            ? `Output Folder: ${zipFile.output_folder}`
                            : "Production File Gate"}
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                          <a
                            href={`/api/admin/orders/${order.id}/production-files?format=xero`}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#DDD6CA] bg-white px-2.5 py-1.5 font-mono text-[11px] hover:border-[#111315]"
                          >
                            <FileCode2 className="h-3.5 w-3.5 text-[#2D6A4F]" />
                            Xero JSON
                          </a>

                          {latestProof?.status === "changes_requested" && (
                            <button
                              type="button"
                              disabled={busyId === order.id}
                              onClick={() => issueRevisedProof(order.id)}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#B97A3D] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                            >
                              Issue Proof v{(latestProof.version_number ?? 1) + 1}
                            </button>
                          )}

                          {isUnlocked && (
                            <>
                              <button
                                type="button"
                                disabled={busyId === order.id}
                                onClick={() => regenerateProductionFiles(order.id)}
                                className="inline-flex items-center gap-1 rounded-lg border border-[#DDD6CA] bg-white px-2.5 py-1.5 text-xs hover:border-[#111315] cursor-pointer"
                              >
                                <RefreshCw className="h-3.5 w-3.5" />
                                Rebuild RIP
                              </button>
                              <a
                                href={`/api/admin/orders/${order.id}/production-files?format=zip`}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[#2D6A4F] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#214E3A]"
                              >
                                <FileArchive className="h-3.5 w-3.5" />
                                Download Production ZIP
                              </a>
                            </>
                          )}
                        </div>
                      </div>

                      {isUnlocked && singleFiles.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {singleFiles.slice(0, 12).map((f) => (
                            <a
                              key={f.id}
                              href={`/api/admin/orders/${order.id}/production-files?fileId=${f.id}`}
                              className="inline-flex items-center gap-1 rounded border border-[#DDD6CA] bg-white px-2 py-1 font-mono text-[10px] text-[#111315] hover:border-[#2D6A4F]"
                            >
                              <Download className="h-3 w-3 text-[#2D6A4F]" />
                              {f.file_name}
                            </a>
                          ))}
                          {singleFiles.length > 12 && (
                            <span className="font-mono text-[10px] text-[#5B5A55] self-center">
                              +{singleFiles.length - 12} more files in ZIP
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: REPORTS & ANALYTICS (§11) */}
      {tab === "analytics" && analytics && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-[#DDD6CA] bg-[#FAF8F5] p-5">
              <span className="font-mono text-[10px] uppercase text-[#5B5A55]">
                Total Orders
              </span>
              <div className="mt-1 font-[family-name:var(--font-display)] text-3xl font-bold">
                {analytics.summary.totalOrders}
              </div>
              <span className="font-mono text-[11px] text-[#2D6A4F]">
                {analytics.summary.unlockedCount} proof-unlocked
              </span>
            </div>
            <div className="rounded-2xl border border-[#DDD6CA] bg-[#FAF8F5] p-5">
              <span className="font-mono text-[10px] uppercase text-[#5B5A55]">
                Revenue (Inc. VAT)
              </span>
              <div className="mt-1 font-[family-name:var(--font-display)] text-3xl font-bold">
                {formatGBP(analytics.summary.totalRevenueIncVat)}
              </div>
              <span className="font-mono text-[11px] text-[#5B5A55]">
                Ex VAT: {formatGBP(analytics.summary.totalRevenueExVat)}
              </span>
            </div>
            <div className="rounded-2xl border border-[#DDD6CA] bg-[#FAF8F5] p-5">
              <span className="font-mono text-[10px] uppercase text-[#5B5A55]">
                Units Manufactured
              </span>
              <div className="mt-1 font-[family-name:var(--font-display)] text-3xl font-bold">
                {analytics.summary.totalUnits.toLocaleString()}
              </div>
              <span className="font-mono text-[11px] text-[#5B5A55]">
                Across 6 divisions
              </span>
            </div>
            <div className="rounded-2xl border border-[#DDD6CA] bg-[#FAF8F5] p-5">
              <span className="font-mono text-[10px] uppercase text-[#5B5A55]">
                Registered Accounts
              </span>
              <div className="mt-1 font-[family-name:var(--font-display)] text-3xl font-bold">
                {analytics.summary.totalUsers}
              </div>
              <span className="font-mono text-[11px] text-[#2D6A4F]">
                Customers &amp; Operators
              </span>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-[#DDD6CA] bg-[#FAF8F5] p-5 space-y-4">
              <h2 className="font-[family-name:var(--font-display)] text-base font-bold">
                Product-Family Throughput
              </h2>
              {analytics.byDivision.length === 0 ? (
                <p className="text-xs text-[#5B5A55]">No order data yet.</p>
              ) : (
                <div className="space-y-3">
                  {analytics.byDivision.map((d) => (
                    <div key={d.division} className="space-y-1">
                      <div className="flex justify-between font-mono text-xs">
                        <span className="font-semibold">{d.division}</span>
                        <span>
                          {d.orders} orders · {d.units} units ·{" "}
                          {formatGBP(d.revenueIncVat)}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[#E8E2D7] overflow-hidden">
                        <div
                          className="h-full bg-[#2D6A4F]"
                          style={{
                            width: `${Math.min(
                              100,
                              (d.orders / Math.max(1, analytics.summary.totalOrders)) *
                                100
                            )}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-[#DDD6CA] bg-[#FAF8F5] p-5 space-y-4">
              <h2 className="flex items-center gap-2 font-[family-name:var(--font-display)] text-base font-bold">
                <Mail className="h-4 w-4 text-[#2D6A4F]" />
                Email Notification Log
              </h2>
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {analytics.recentEmails.length === 0 ? (
                  <p className="text-xs text-[#5B5A55]">
                    No notifications dispatched yet.
                  </p>
                ) : (
                  analytics.recentEmails.map((em) => (
                    <div
                      key={em.id}
                      className="rounded-lg border border-[#DDD6CA] bg-white p-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between font-mono text-[10px]">
                        <span className="font-bold text-[#2D6A4F]">
                          {em.event_type}
                        </span>
                        <span className="text-[#5B5A55]">
                          {em.delivery_status}
                        </span>
                      </div>
                      <div className="mt-0.5 font-semibold">{em.subject}</div>
                      <div className="font-mono text-[10px] text-[#5B5A55]">
                        To: {em.recipient_email}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: PARAMETER-DRIVEN PRODUCT & TEMPLATE MANAGEMENT (§03, §04) */}
      {tab === "catalog" && (
        <div className="space-y-8">
          <div className="grid gap-4 md:grid-cols-2">
            {products.map((p) => (
              <div
                key={p.id}
                className="rounded-2xl border border-[#DDD6CA] bg-[#FAF8F5] p-5 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-[family-name:var(--font-display)] text-base font-bold">
                    {p.name}
                  </h3>
                  <span className="font-mono text-[10px] text-[#5B5A55]">
                    {p.slug}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block font-mono text-[10px] text-[#5B5A55]">
                      Setup Fee (£)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      value={p.base_setup_fee}
                      onChange={(e) =>
                        setProducts((prev) =>
                          prev.map((x) =>
                            x.id === p.id
                              ? { ...x, base_setup_fee: Number(e.target.value) }
                              : x
                          )
                        )
                      }
                      className="w-full rounded border border-[#DDD6CA] bg-white px-2.5 py-1.5 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-mono text-[10px] text-[#5B5A55]">
                      Rate / cm² (£)
                    </label>
                    <input
                      type="number"
                      step="0.0005"
                      value={p.rate_per_sq_cm}
                      onChange={(e) =>
                        setProducts((prev) =>
                          prev.map((x) =>
                            x.id === p.id
                              ? { ...x, rate_per_sq_cm: Number(e.target.value) }
                              : x
                          )
                        )
                      }
                      className="w-full rounded border border-[#DDD6CA] bg-white px-2.5 py-1.5 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-mono text-[10px] text-[#5B5A55]">
                      Bleed (mm)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      value={p.bleed_mm}
                      onChange={(e) =>
                        setProducts((prev) =>
                          prev.map((x) =>
                            x.id === p.id
                              ? { ...x, bleed_mm: Number(e.target.value) }
                              : x
                          )
                        )
                      }
                      className="w-full rounded border border-[#DDD6CA] bg-white px-2.5 py-1.5 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-mono text-[10px] text-[#5B5A55]">
                      Safe Margin (mm)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      value={p.safe_margin_mm}
                      onChange={(e) =>
                        setProducts((prev) =>
                          prev.map((x) =>
                            x.id === p.id
                              ? { ...x, safe_margin_mm: Number(e.target.value) }
                              : x
                          )
                        )
                      }
                      className="w-full rounded border border-[#DDD6CA] bg-white px-2.5 py-1.5 font-mono"
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between pt-1">
                  <label className="inline-flex items-center gap-2 text-xs text-[#5B5A55] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={p.is_active}
                      onChange={(e) =>
                        setProducts((prev) =>
                          prev.map((x) =>
                            x.id === p.id
                              ? { ...x, is_active: e.target.checked }
                              : x
                          )
                        )
                      }
                    />
                    Active in storefront
                  </label>
                  <button
                    type="button"
                    disabled={busyId === p.id}
                    onClick={() => updateProductPricing(p)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#111315] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2D6A4F] cursor-pointer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Save Parametric Rules
                  </button>
                </div>
              </div>
            ))}
          </div>

          {templates.length > 0 && (
            <div className="space-y-3">
              <h2 className="font-[family-name:var(--font-display)] text-lg font-bold">
                Division Templates ({templates.length})
              </h2>
              <div className="grid gap-4 md:grid-cols-3">
                {templates.map((tpl) => (
                  <div
                    key={tpl.id}
                    className="rounded-2xl border border-[#DDD6CA] bg-[#FAF8F5] p-4 space-y-3 text-xs"
                  >
                    <div>
                      <label className="block font-mono text-[10px] text-[#5B5A55] mb-1">
                        Template Name ({tpl.category})
                      </label>
                      <input
                        value={tpl.name}
                        onChange={(e) =>
                          setTemplates((prev) =>
                            prev.map((x) =>
                              x.id === tpl.id ? { ...x, name: e.target.value } : x
                            )
                          )
                        }
                        className="w-full rounded border border-[#DDD6CA] bg-white px-2.5 py-1.5 font-semibold"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block font-mono text-[10px] text-[#5B5A55] mb-1">
                          Substrate BG
                        </label>
                        <input
                          type="color"
                          value={tpl.background_color}
                          onChange={(e) =>
                            setTemplates((prev) =>
                              prev.map((x) =>
                                x.id === tpl.id
                                  ? { ...x, background_color: e.target.value }
                                  : x
                              )
                            )
                          }
                          className="h-7 w-full rounded border border-[#DDD6CA] bg-white p-0.5 cursor-pointer"
                        />
                      </div>
                      <div>
                        <label className="block font-mono text-[10px] text-[#5B5A55] mb-1">
                          Accent Bar
                        </label>
                        <input
                          type="color"
                          value={tpl.accent_color}
                          onChange={(e) =>
                            setTemplates((prev) =>
                              prev.map((x) =>
                                x.id === tpl.id
                                  ? { ...x, accent_color: e.target.value }
                                  : x
                              )
                            )
                          }
                          className="h-7 w-full rounded border border-[#DDD6CA] bg-white p-0.5 cursor-pointer"
                        />
                      </div>
                    </div>
                    <div className="flex items-center justify-between">
                      <label className="inline-flex items-center gap-1.5 text-[#5B5A55] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={tpl.is_active}
                          onChange={(e) =>
                            setTemplates((prev) =>
                              prev.map((x) =>
                                x.id === tpl.id
                                  ? { ...x, is_active: e.target.checked }
                                  : x
                              )
                            )
                          }
                        />
                        Active
                      </label>
                      <button
                        type="button"
                        disabled={busyId === tpl.id}
                        onClick={() => updateTemplateConfig(tpl)}
                        className="rounded-lg bg-[#2D6A4F] px-3 py-1.5 font-semibold text-white hover:bg-[#214E3A] cursor-pointer"
                      >
                        Save Template
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: USER MANAGEMENT (§03) */}
      {tab === "users" && (
        <div className="rounded-2xl border border-[#DDD6CA] bg-[#FAF8F5] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] text-left text-xs">
            <thead className="border-b border-[#DDD6CA] bg-[#F3EFE8] font-mono text-[10px] uppercase text-[#5B5A55]">
              <tr>
                <th className="p-3.5">User</th>
                <th className="p-3.5">Company</th>
                <th className="p-3.5">Role</th>
                <th className="p-3.5">Joined</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAE4D9]">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="p-3.5">
                    <div className="font-semibold text-[#111315]">
                      {u.full_name || "—"}
                    </div>
                    <div className="font-mono text-[11px] text-[#5B5A55]">
                      {u.email}
                    </div>
                  </td>
                  <td className="p-3.5 text-[#5B5A55]">
                    {u.company_name || "—"}
                  </td>
                  <td className="p-3.5">
                    <select
                      value={u.role}
                      disabled={busyId === u.id}
                      onChange={(e) =>
                        updateUserRole(
                          u.id,
                          e.target.value as "customer" | "admin"
                        )
                      }
                      className="rounded border border-[#DDD6CA] bg-white px-2 py-1 font-mono text-xs"
                    >
                      <option value="customer">customer</option>
                      <option value="admin">admin</option>
                    </select>
                  </td>
                  <td className="p-3.5 font-mono text-[11px] text-[#5B5A55]">
                    {new Date(u.created_at).toLocaleDateString("en-GB")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </div>
      )}
    </div>
  );
}
