"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

interface DashboardInfo {
  businessName: string;
  outletName: string;
  plan: string;
  status: string;
  trialEndsAt: string | null;
  remainingDays: number | null;
}

export default function DashboardPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [info, setInfo] = useState<DashboardInfo | null>(null);
  const [totalProducts, setTotalProducts] = useState<number>(0);
  const [totalSales, setTotalSales] = useState<number>(0);
  const [totalTransactions, setTotalTransactions] = useState<number>(0);
  const [completedTransactions, setCompletedTransactions] = useState<
{ id: string; total: number; created_at: string }[]
  >([]);
  const [profitItems, setProfitItems] = useState<
    { transaction_id: string; quantity: number; unit_price: number; cost_price: number }[]
  >([]);
  const [dateFilter, setDateFilter] = useState<"today" | "7days" | "month" | "all">("all");
const [selectedPlan, setSelectedPlan] = useState<{
    id: string;
    label: string;
    months: number;
    price: number;
  } | null>(null);
  const [showQrisModal, setShowQrisModal] = useState(false);
  const [activatingPlan, setActivatingPlan] = useState(false);
  const [businessId, setBusinessId] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  useEffect(() => {
    let isMounted = true;

    async function loadDashboardData() {
      setLoading(true);
      setErrorMsg(null);

      // 1. Cek user yang sedang login
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();


      if (userError || !user) {
        router.replace("/login");
        return;
      }

      // 2. Ambil data bisnis milik user (sesuai RLS)
      const { data: business, error: bizError } = await supabase
        .from("businesses")
        .select("id, name")
        .limit(1)
        .maybeSingle();

      if (bizError) {
        if (isMounted) {
          setErrorMsg("Gagal memuat data bisnis: " + bizError.message);
          setLoading(false);
        }
        return;
      }

      // Jika user belum mendaftarkan bisnis, arahkan ke /setup
      if (!business) {
        router.replace("/setup");
        return;
      }
// Ambil jumlah produk milik bisnis
      const { count: productCount, error: prodCountError } = await supabase
  .from("products")
  .select("id", { count: "exact", head: true })
  .eq("business_id", business.id);

if (!prodCountError && isMounted) {
  setTotalProducts(productCount ?? 0);
}
      // 3. Ambil data outlet pertama milik bisnis
      const { data: outlet } = await supabase
        .from("outlets")
        .select("name")
        .eq("business_id", business.id)
        .limit(1)
        .maybeSingle();

      // 4. Ambil data langganan / trial milik bisnis
      const { data: subscription } = await supabase
        .from("subscriptions")
        .select("plan, status, trial_ends_at")
        .eq("business_id", business.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
const { data: completedTx, error: txError } = await supabase
        .from("transactions")
        .select("id, total, created_at")
        .eq("business_id", business.id)
        .eq("status", "completed");

      if (!txError && isMounted) {
        const list = completedTx ?? [];
        setCompletedTransactions(list);

        const txIds = list.map((t) => t.id);
        if (txIds.length > 0) {
          const [{ data: itemsData }, { data: prodCostData }] = await Promise.all([
            supabase
              .from("transaction_items")
              .select("transaction_id, product_id, quantity, unit_price")
              .in("transaction_id", txIds),
            supabase
              .from("products")
              .select("id, cost_price")
              .eq("business_id", business.id),
          ]);

          const costMap = new Map<string, number>();
          (prodCostData ?? []).forEach((p: { id: string; cost_price: number | null }) => {
            costMap.set(p.id, Number(p.cost_price ?? 0));
          });

          const mappedItems = (itemsData ?? []).map(
            (item: {
              transaction_id: string;
              product_id: string | null;
              quantity: number | null;
              unit_price: number | null;
            }) => ({
              transaction_id: item.transaction_id,
              quantity: Number(item.quantity ?? 0),
              unit_price: Number(item.unit_price ?? 0),
              cost_price: item.product_id ? (costMap.get(item.product_id) ?? 0) : 0,
            })
          );
          setProfitItems(mappedItems);
        } else {
          setProfitItems([]);
        }
      }
      // Hitung sisa hari trial
      let remainingDays: number | null = null;
      if (subscription?.trial_ends_at) {
        const diffMs =
          new Date(subscription.trial_ends_at).getTime() - Date.now();
        remainingDays = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
      }

      if (isMounted) {
        setInfo({
          businessName: business.name,
          outletName: outlet?.name ?? "Belum ada outlet",
          plan: subscription?.plan ?? "-",
          status: subscription?.status ?? "-",
          trialEndsAt: subscription?.trial_ends_at ?? null,
          remainingDays,
        });
        setLoading(false);
      }
    }

    loadDashboardData();

    return () => {
      isMounted = false;
    };
  }, [router, refreshKey]);
const filteredTransactions = completedTransactions.filter((tx) => {
    if (dateFilter === "all") return true;

    const txDate = new Date(tx.created_at);
    const now = new Date();

    if (dateFilter === "today") {
      return (
        txDate.getDate() === now.getDate() &&
        txDate.getMonth() === now.getMonth() &&
        txDate.getFullYear() === now.getFullYear()
      );
    }

    if (dateFilter === "7days") {
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(now.getDate() - 7);
      return txDate >= sevenDaysAgo;
    }

    if (dateFilter === "month") {
      return (
        txDate.getMonth() === now.getMonth() &&
        txDate.getFullYear() === now.getFullYear()
      );
    }

    return true;
  });

  const filteredTotalSales = filteredTransactions.reduce(
    (sum, row) => sum + Number(row.total || 0),
    0
  );
  const filteredTotalTransactions = filteredTransactions.length;
  const filteredTxIds = new Set(filteredTransactions.map((t) => t.id));
  const filteredTotalProfit = profitItems
    .filter((item) => filteredTxIds.has(item.transaction_id))
    .reduce(
      (sum, item) => sum + (item.unit_price - item.cost_price) * item.quantity,
      0
    );
  async function handleLogout() {
    await supabase.auth.signOut();
    router.push("/login");
  }
async function handleConfirmQrisPayment() {
    if (!selectedPlan) return;
    setActivatingPlan(true);
    setErrorMsg(null);
    try {
      let targetBusinessId = businessId;

      if (!targetBusinessId) {
        const { data: biz, error: bizErr } = await supabase
          .from("businesses")
          .select("id")
          .limit(1)
          .maybeSingle();

        if (bizErr || !biz?.id) {
          setShowQrisModal(false);
          setErrorMsg(
            "ID bisnis tidak ditemukan. Silakan refresh halaman lalu coba lagi."
          );
          return;
        }
        targetBusinessId = biz.id;
        setBusinessId(biz.id);
      }

      const { error: subError } = await supabase
        .from("subscriptions")
        .update({
          status: "pending_verification",
          pending_plan: selectedPlan.id,
          pending_months: selectedPlan.months,
          pending_amount: selectedPlan.price,
          payment_submitted_at: new Date().toISOString(),
        })
        .eq("business_id", targetBusinessId);

      if (subError) {
        setShowQrisModal(false);
        setErrorMsg("Gagal mengirim konfirmasi QRIS: " + subError.message);
      } else {
        setShowQrisModal(false);
        setSelectedPlan(null);
        setRefreshKey((prev) => prev + 1);
      }
    } finally {
      setActivatingPlan(false);
    }
  }
  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-100 p-8">
        <p className="text-slate-600">Memuat data dashboard...</p>
      </main>
    );
  }
const isSubscriptionExpired = Boolean(
    info?.trialEndsAt && new Date(info.trialEndsAt).getTime() <= Date.now()
  );
  return (
    <main className="min-h-screen bg-slate-100 p-8">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-slate-900">ZUFSIR POS</h1>
            <p className="mt-1 text-slate-600">
              {info?.businessName} —{" "}
              <span className="font-medium text-slate-800">
                {info?.outletName}
              </span>
            </p>
          </div>

<div className="flex items-center gap-3">
  <Link
    href="/pos"
    className="rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-600"
  >
    Kasir (POS)
  </Link>
  <Link
    href="/products"
    className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50"
  >
    Produk
  </Link>

  <Link
    href="/transactions"
  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
  >
    Riwayat
  </Link>
  <Link
    href="/settings"
    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
  >
    Pengaturan
  </Link>

  <button
    type="button"
    onClick={handleLogout}
    className="rounded-lg bg-blue-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-800"
  >
    Keluar
  </button>
</div>

        </div>

        {errorMsg && (
          <div className="mt-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {errorMsg}
          </div>
        )}

        {/* Kartu Status Langganan & Masa Trial */}
        <div className="mt-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                Status Langganan
              </p>
              <div className="mt-1 flex items-center gap-3">
                <span className="text-xl font-bold text-slate-900 capitalize">
  {info?.status === "active"
    ? "PAID"
    : info?.plan === "trial"
      ? "Trial"
      : info?.plan}
</span>
                <span className="rounded-full bg-emerald-100 px-3 py-0.5 text-xs font-semibold text-emerald-800 capitalize">
                  {info?.status === "pending_verification" ? "Menunggu Verifikasi Admin" : info?.status}
                </span>
              </div>
            </div>

            <div className="text-left sm:text-right">
              <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                {info?.status === "active" ? "Sisa Masa Aktif" : "Sisa Masa Trial"}
              </p>
              <p className="mt-1 text-xl font-bold text-blue-900">
                {typeof info?.remainingDays === "number"
                  ? `${info?.remainingDays} Hari`
                  : "-"}
              </p>
              {info?.trialEndsAt && (
                <p className="text-xs text-slate-500">
                  Berakhir:{" "}
                  {new Date(info.trialEndsAt).toLocaleDateString("id-ID", {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })}
                </p>
              )}
            </div>
          </div>
        </div>
        {info?.status === "pending_verification" && (
  <div className="mt-6 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
    <p className="font-semibold">Menunggu Verifikasi Admin</p>
    <p className="mt-1">
      Konfirmasi pembayaran QRIS Anda sudah tercatat. Masa aktif kasir akan diperpanjang otomatis setelah admin menyetujui pembayaran di Supabase.
    </p>
  </div>
)}
{isSubscriptionExpired && (
        <div className="mt-6 rounded-xl border border-amber-300 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <span className="inline-block rounded-full bg-red-100 px-3 py-0.5 text-xs font-semibold text-red-700">
                Masa Trial / Langganan Berakhir
              </span>
              <h2 className="mt-2 text-lg font-bold text-slate-900">
                Pilih Paket Pemakaian Kasir
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Akses halaman Kasir (POS) dikunci sementara. Pilih durasi paket dan lakukan pembayaran via QRIS untuk mengaktifkan kembali.
              </p>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
            {[
              { id: "1m", label: "Paket 1 Bulan", months: 1, price: 50000, desc: "Akses penuh POS & laporan" },
              { id: "3m", label: "Paket 3 Bulan", months: 3, price: 135000, desc: "Hemat untuk operasional triwulan" },
              { id: "12m", label: "Paket 12 Bulan", months: 12, price: 500000, desc: "Paling hemat untuk 1 tahun penuh" },
            ].map((pkg) => (
              <div
                key={pkg.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50 p-4 text-slate-900"
              >
                <div>
                  <p className="text-base font-bold text-slate-900">{pkg.label}</p>
                  <p className="mt-1 text-xs text-slate-600">{pkg.desc}</p>
                  <p className="mt-3 text-xl font-extrabold text-blue-900">
                    {new Intl.NumberFormat("id-ID", {
                      style: "currency",
                      currency: "IDR",
                      maximumFractionDigits: 0,
                    }).format(pkg.price)}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setSelectedPlan({
                      id: pkg.id,
                      label: pkg.label,
                      months: pkg.months,
                      price: pkg.price,
                    });
                    setShowQrisModal(true);
                  }}
                  className="mt-4 w-full rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
                >
                  Bayar via QRIS
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {showQrisModal && selectedPlan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 text-slate-900 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">Pembayaran QRIS</h3>
            <p className="mt-1 text-sm text-slate-600">
              {selectedPlan.label} ({selectedPlan.months} bulan) —{" "}
              <span className="font-semibold text-slate-900">
                {new Intl.NumberFormat("id-ID", {
                  style: "currency",
                  currency: "IDR",
                  maximumFractionDigits: 0,
                }).format(selectedPlan.price)}
              </span>
            </p>

            <div className="mt-4 flex flex-col items-center rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4">
              {/* Ganti src="/qris-zufsir.png" dengan file gambar QRIS Anda di folder public/ */}
              <img
                src="/qris-zufsir.png"
                alt="Kode QRIS Pembayaran"
                className="h-52 w-52 rounded-lg object-contain bg-white p-2"
              />
              <p className="mt-2 text-center text-xs text-slate-600">
                Scan QRIS menggunakan aplikasi m-Banking atau e-Wallet sesuai nominal di atas.
              </p>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={activatingPlan}
                onClick={() => {
                  setShowQrisModal(false);
                  setSelectedPlan(null);
                }}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Tutup
              </button>
              <button
                type="button"
                disabled={activatingPlan}
                onClick={handleConfirmQrisPayment}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {activatingPlan ? "Mengaktifkan..." : "Saya Sudah Bayar QRIS"}
              </button>
            </div>
          </div>
        </div>
      )}
<div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-semibold text-slate-700">
            Ringkasan Penjualan & Transaksi
          </p>
          <div className="flex flex-wrap gap-2">
            {(
              [
                { key: "today", label: "Hari Ini" },
                { key: "7days", label: "7 Hari Terakhir" },
                { key: "month", label: "Bulan Ini" },
                { key: "all", label: "Semua" },
              ] as const
            ).map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setDateFilter(item.key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  dateFilter === item.key
                    ? "bg-blue-900 text-white"
                    : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
        {/* Ringkasan Angka Kasir (Placeholder Tahap Berikutnya) */}
        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl bg-white p-6 shadow-sm">
            <h2 className="font-semibold text-slate-700">Total Penjualan</h2>
           <p className="mt-3 text-2xl font-bold text-slate-900">
  Rp {(filteredTotalSales ?? 0).toLocaleString("id-ID")}
</p>
          </div>

          <div className="rounded-xl bg-white p-6 shadow-sm">
            <h2 className="font-semibold text-slate-700">Total Transaksi</h2>
            <p className="mt-3 text-2xl font-bold text-slate-900">
  {(filteredTotalTransactions ?? 0).toLocaleString("id-ID")}
</p>
          </div>
<div className="rounded-xl bg-white p-6 shadow-sm">
              <h2 className="font-semibold text-slate-700">Total Keuntungan</h2>
              <p className="mt-3 text-2xl font-bold text-emerald-700">
                Rp {(filteredTotalProfit ?? 0).toLocaleString("id-ID")}
              </p>
            </div>
          <div className="rounded-xl bg-white p-6 shadow-sm">
            <h2 className="font-semibold text-slate-700">Total Produk</h2>
            <p className="mt-3 text-2xl font-bold text-slate-900">
  {(totalProducts ?? 0).toLocaleString("id-ID")}
</p>
          </div>
        </div>
      </div>
    </main>
  );
}