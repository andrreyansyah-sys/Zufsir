"use client";

import { useEffect, useMemo, useState } from "react";
import { ShiftClosingCard } from "@/components/ShiftClosingCard";
import {
  buildShiftSummary,
  getLocalDateString,
  type ShiftTransactionItem,
} from "@/lib/shift-report";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

interface TransactionItemRow {
  id: string;
  transaction_id: string;
  product_id: string | null;
  product_name: string;
  quantity: number;
  unit_price: number;
  subtotal: number;
}
type ProductOption = {
  id: string;
  name: string;
};

type ProductSaleRow = {
  id: string;
  product_id: string | null;
  product_name: string;
  quantity: number;
  subtotal: number;
  created_at: string;
};
interface TransactionRow {
  id: string;
  receipt_number: string;
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  status: string;
  payment_method: string | null;
  order_note?: string | null;
  created_at: string;
}

export default function TransactionsPage() {
  const router = useRouter();

  const [businessId, setBusinessId] = useState<string | null>(null);
  const [businessName, setBusinessName] = useState("");
  const [outletName, setOutletName] = useState("");
  const [outletAddress, setOutletAddress] = useState("");
  const [transactions, setTransactions] = useState<TransactionRow[]>([]);
  const [itemsByTx, setItemsByTx] = useState<Record<string, TransactionItemRow[]>>({});
  const [selectedTx, setSelectedTx] = useState<TransactionRow | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [searchTx, setSearchTx] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "completed" | "cancelled">("all");
  const [paymentFilter, setPaymentFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState<string>(""); // format YYYY-MM-DD
const [startTimeFilter, setStartTimeFilter] = useState<string>(""); // opsional: HH:MM
const [endTimeFilter, setEndTimeFilter] = useState<string>(""); // opsional: HH:MM
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
const [products, setProducts] = useState<ProductOption[]>([]);
const [selectedProductId, setSelectedProductId] = useState<string>("all");
const [productSales, setProductSales] = useState<ProductSaleRow[]>([]);
const [historyMode, setHistoryMode] = useState<"daily" | "monthly">("daily");
const [shiftDate, setShiftDate] = useState<string>("");
const [productCostById, setProductCostById] = useState<Record<string, number>>({});
const shiftItems: ShiftTransactionItem[] = Object.values(itemsByTx ?? {})
  .flat()
  .map((row) => ({
    transaction_id: row.transaction_id,
    quantity: Number(row.quantity ?? 0),
    price: Number(row.unit_price ?? 0),
    cost_price: Number(
      (row.product_id && productCostById[row.product_id]) ?? 0
    ),
  }));

const shiftSummary = buildShiftSummary({
  date: shiftDate,
  transactions: transactions.map((tx) => ({
    ...tx,
    total_amount: Number(tx.total ?? 0),
  })),
  items: shiftItems,
});
  async function loadTransactions(bizId: string) {
    const { data: txData, error: txError } = await supabase
      .from("transactions")
      .select(
       "id, receipt_number, subtotal, discount, tax, total, status, payment_method, order_note, created_at"
      )
      .eq("business_id", bizId)
      .order("created_at", { ascending: false });

    if (txError) {
      setErrorMsg("Gagal memuat riwayat transaksi: " + txError.message);
      return;
    }

    const txList = txData ?? [];
    setTransactions(txList);

    if (txList.length === 0) {
      setItemsByTx({});
      return;
    }

    const txIds = txList.map((t) => t.id);
    const { data: itemData, error: itemError } = await supabase
      .from("transaction_items")
      .select(
        "id, transaction_id, product_id, product_name, quantity, unit_price, subtotal"
      )
      .in("transaction_id", txIds);

    if (itemError) {
      setErrorMsg("Gagal memuat rincian item transaksi: " + itemError.message);
      return;
    }

    const grouped: Record<string, TransactionItemRow[]> = {};
    for (const row of itemData ?? []) {
      if (!grouped[row.transaction_id]) {
        grouped[row.transaction_id] = [];
      }
      grouped[row.transaction_id].push(row);
    }
    setItemsByTx(grouped);
   const { data: productRows, error: productError } = await supabase
  .from("products")
  .select("id, name, cost_price")
  .eq("business_id", bizId)
  .order("name", { ascending: true });

if (!productError) {
  setProducts(productRows ?? []);
}

const { data: itemRows } = await supabase
  .from("transaction_items")
  .select(`
    id,
    product_id,
    quantity,
    subtotal,
    transactions!inner (
      created_at,
      business_id,
      status
    )
  `)
  .eq("transactions.business_id", businessId)
  .eq("transactions.status", "completed");
  const costMap: Record<string, number> = {};
for (const p of productRows ?? []) {
  costMap[p.id] = Number((p as any).cost_price ?? (p as any).hpp ?? 0);
}
setProductCostById(costMap);

const productNameMap = new Map((productRows ?? []).map((p) => [p.id, p.name]));

const normalized: ProductSaleRow[] = (itemRows ?? []).map((row: any) => {
  const qty = Number(row.quantity ?? 0);
  const unitPrice = Number(row.unit_price ?? row.price ?? 0);
  const rawSubtotal = row.subtotal;
  const subtotal =
    rawSubtotal !== null && rawSubtotal !== undefined && Number(rawSubtotal) > 0
      ? Number(rawSubtotal)
      : qty * unitPrice;

  return {
    id: row.id,
    product_id: row.product_id,
    product_name:
      productNameMap.get(row.product_id) ??
      row.product_name ??
      "Produk dihapus",
    quantity: qty,
    subtotal,
    created_at: row.transactions?.created_at ?? row.created_at ?? "",
  };
});

setProductSales(normalized);
  }

  useEffect(() => {
    let isMounted = true;

    async function init() {
      setLoading(true);
      setErrorMsg(null);

      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError || !user) {
        router.replace("/login");
        return;
      }

      const { data: business, error: bizError } = await supabase
        .from("businesses")
        .select("id, name")
        .limit(1)
        .maybeSingle();

      if (bizError) {
        if (isMounted) {
          setErrorMsg("Gagal memuat bisnis: " + bizError.message);
          setLoading(false);
        }
        return;
      }

      if (!business) {
        router.replace("/setup");
        return;
      }

      const { data: outlet } = await supabase
        .from("outlets")
        .select("name, address")
        .eq("business_id", business.id)
        .limit(1)
        .maybeSingle();

      if (isMounted) {
        setBusinessId(business.id);
        setBusinessName(business.name);
        setOutletName(outlet?.name ?? business.name);
        setOutletAddress(outlet?.address ?? "");
      }

      await loadTransactions(business.id);

      if (isMounted) {
        setLoading(false);
      }
    }

    init();

    return () => {
      isMounted = false;
    };
  }, [router]);
useEffect(() => {
  setShiftDate((prev) => prev || getLocalDateString());
}, []);
  async function handleCancelTransaction(tx: TransactionRow) {
    if (!businessId || tx.status !== "completed") return;

    setCancellingId(tx.id);
    setErrorMsg(null);
    setSuccessMsg(null);

    // 1. Ubah status transaksi menjadi 'cancelled'
    const { error: updateTxError } = await supabase
      .from("transactions")
      .update({ status: "cancelled" })
      .eq("id", tx.id)
      .eq("business_id", businessId)
      .eq("status", "completed");

    if (updateTxError) {
      setErrorMsg("Gagal membatalkan transaksi: " + updateTxError.message);
      setCancellingId(null);
      return;
    }

    // 2. Kembalikan stok produk berdasarkan item transaksi
    const txItems = itemsByTx[tx.id] ?? [];
    for (const item of txItems) {
      if (!item.product_id) continue;

      const { data: prod } = await supabase
        .from("products")
        .select("stock")
        .eq("id", item.product_id)
        .eq("business_id", businessId)
        .maybeSingle();

      if (prod) {
        const restoredStock = Number(prod.stock || 0) + Number(item.quantity || 0);
        await supabase
          .from("products")
          .update({ stock: restoredStock })
          .eq("id", item.product_id)
          .eq("business_id", businessId);
      }
    }

    setSuccessMsg(
      `Transaksi ${tx.receipt_number} dibatalkan dan stok produk telah dikembalikan.`
    );
    await loadTransactions(businessId);

    if (selectedTx?.id === tx.id) {
      setSelectedTx({ ...tx, status: "cancelled" });
    }

    setCancellingId(null);
  }

  function formatDateTime(isoString: string) {
    return new Date(isoString).toLocaleString("id-ID", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-100 p-8">
        <p className="text-slate-700">Memuat riwayat transaksi...</p>
      </main>
    );
  }

  const selectedItems = selectedTx ? itemsByTx[selectedTx.id] ?? [] : [];
const paymentMethods = Array.from(
    new Set(
      transactions
        .map((tx) => (tx.payment_method || "").trim().toLowerCase())
        .filter(Boolean)
    )
  );

  const filteredTransactions = transactions.filter((tx) => {
    const query = searchTx.trim().toLowerCase();
    const matchesSearch =
      !query ||
      (tx.receipt_number || "").toLowerCase().includes(query) ||
      (tx.payment_method || "").toLowerCase().includes(query);

    const matchesStatus =
      statusFilter === "all" || (tx.status || "").toLowerCase() === statusFilter;

    const txMethod = (tx.payment_method || "").trim().toLowerCase();
    const matchesPayment =
      paymentFilter === "all" || txMethod === paymentFilter;

    return matchesSearch && matchesStatus && matchesPayment;
  });
const filteredSales =
  selectedProductId === "all"
    ? productSales
    : productSales.filter((row) => row.product_id === selectedProductId);

const groupedSummaryMap = new Map<
  string,
  { periodKey: string; label: string; totalQty: number; totalRevenue: number }
>();

for (const row of filteredSales) {
  if (!row.created_at) continue;
  const date = new Date(row.created_at);

  const periodKey =
    historyMode === "daily"
      ? date.toISOString().slice(0, 10)
      : date.toISOString().slice(0, 7);

  const label =
    historyMode === "daily"
      ? date.toLocaleDateString("id-ID", {
          day: "numeric",
          month: "short",
          year: "numeric",
        })
      : date.toLocaleDateString("id-ID", {
          month: "long",
          year: "numeric",
        });

  const current = groupedSummaryMap.get(periodKey) ?? {
    periodKey,
    label,
    totalQty: 0,
    totalRevenue: 0,
  };

  current.totalQty += row.quantity;
  current.totalRevenue += row.subtotal;
  groupedSummaryMap.set(periodKey, current);
}

const groupedSummary = Array.from(groupedSummaryMap.values()).sort((a, b) =>
  b.periodKey.localeCompare(a.periodKey)
);
  return (
    <main className="min-h-screen bg-slate-100 p-8 text-slate-900 print:bg-white print:p-0">
      <div className="mx-auto max-w-6xl space-y-6">
<ShiftClosingCard
  summary={shiftSummary}
  outletName={outletName}
  businessName={businessName}
  onDateChange={setShiftDate}
/>
        {/* Header (disembunyikan saat print struk) */}
        <div className="flex flex-wrap items-center justify-between gap-4 print:hidden">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              Riwayat Transaksi & Struk
            </h1>
            <p className="mt-1 text-sm text-slate-600">{businessName}</p>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/pos"
              className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-600"
            >
              Kasir (POS)
            </Link>
            <Link
              href="/dashboard"
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
            >
              ← Kembali ke Dashboard
            </Link>
          </div>
        </div>
<div className="mt-8 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
  <div className="flex flex-wrap items-center justify-between gap-4">
    <div>
      <h2 className="text-lg font-bold text-slate-900">
        Histori Penjualan per Produk
      </h2>
      <p className="text-sm text-slate-500">
        Rekap jumlah unit terjual per hari atau per bulan.
      </p>
    </div>

    <div className="flex flex-wrap items-center gap-2">
      <select
        value={selectedProductId}
        onChange={(e) => setSelectedProductId(e.target.value)}
        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800"
      >
        <option value="all">Semua Produk</option>
        {products.map((product) => (
          <option key={product.id} value={product.id}>
            {product.name}
          </option>
        ))}
      </select>

      <button
        type="button"
        onClick={() => setHistoryMode("daily")}
        className={`rounded-lg px-3 py-2 text-sm font-medium ${
          historyMode === "daily"
            ? "bg-blue-600 text-white"
            : "bg-slate-100 text-slate-700"
        }`}
      >
        Per Hari
      </button>

      <button
        type="button"
        onClick={() => setHistoryMode("monthly")}
        className={`rounded-lg px-3 py-2 text-sm font-medium ${
          historyMode === "monthly"
            ? "bg-blue-600 text-white"
            : "bg-slate-100 text-slate-700"
        }`}
      >
        Per Bulan
      </button>
    </div>
  </div>

  <div className="mt-5 overflow-x-auto">
    <table className="w-full text-left text-sm">
      <thead>
        <tr className="border-b border-slate-200 text-slate-500">
          <th className="py-2.5 pr-4">
            {historyMode === "daily" ? "Tanggal" : "Bulan"}
          </th>
          <th className="py-2.5 pr-4">Produk</th>
          <th className="py-2.5 pr-4 text-right">Terjual</th>
          <th className="py-2.5 text-right">Subtotal</th>
        </tr>
      </thead>
      <tbody>
        {groupedSummary.length === 0 ? (
          <tr>
            <td colSpan={4} className="py-6 text-center text-slate-500">
              Belum ada data penjualan untuk filter ini.
            </td>
          </tr>
        ) : (
          groupedSummary.map((item) => {
            const selectedName =
              selectedProductId === "all"
                ? "Semua Produk"
                : products.find((p) => p.id === selectedProductId)?.name ??
                  "Produk";

            return (
              <tr key={item.periodKey} className="border-b border-slate-100">
                <td className="py-2.5 pr-4 font-medium text-slate-900">
                  {item.label}
                </td>
                <td className="py-2.5 pr-4 text-slate-600">{selectedName}</td>
                <td className="py-2.5 pr-4 text-right font-semibold text-blue-700">
                  {item.totalQty} pcs
                </td>
                <td className="py-2.5 text-right text-slate-800">
                  Rp {item.totalRevenue.toLocaleString("id-ID")}
                </td>
              </tr>
            );
          })
        )}
      </tbody>
    </table>
  </div>
</div>
        {errorMsg && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 print:hidden">
            {errorMsg}
          </div>
        )}

        {successMsg && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800 print:hidden">
            {successMsg}
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-3">
          {/* Tabel Riwayat Transaksi */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm lg:col-span-2 print:hidden">
            <div className="border-b border-slate-200 px-6 py-4">
              <h2 className="text-lg font-bold text-slate-900">
                Daftar Transaksi ({transactions.length})
              </h2>
            </div>
<div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-1 items-center gap-2">
            <input
              type="text"
              value={searchTx}
              onChange={(e) => setSearchTx(e.target.value)}
              placeholder="Cari no. struk atau metode..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
            {searchTx && (
              <button
                type="button"
                onClick={() => setSearchTx("")}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Reset
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as "all" | "completed" | "cancelled")
              }
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-blue-600 focus:outline-none"
            >
              <option value="all">Semua Status</option>
              <option value="completed">Selesai</option>
              <option value="cancelled">Dibatalkan</option>
            </select>

            <select
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-blue-600 focus:outline-none"
            >
              <option value="all">Semua Metode</option>
              {paymentMethods.map((method) => (
                <option key={method} value={method}>
                  {method.toUpperCase()}
                </option>
              ))}
              </select>
              <input
  type="date"
  value={dateFilter}
  onChange={(e) => setDateFilter(e.target.value)}
  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800"
  aria-label="Filter tanggal transaksi"
/>
<input
  type="time"
  value={startTimeFilter}
  onChange={(e) => setStartTimeFilter(e.target.value)}
  className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-800"
  aria-label="Jam mulai"
/>
<input
  type="time"
  value={endTimeFilter}
  onChange={(e) => setEndTimeFilter(e.target.value)}
  className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-800"
  aria-label="Jam akhir"
/>
{(dateFilter || startTimeFilter || endTimeFilter || searchTx || statusFilter !== "all" || paymentFilter !== "all") && (
  <button
    type="button"
    onClick={() => {
      setDateFilter("");
      setStartTimeFilter("");
      setEndTimeFilter("");
      setSearchTx("");
      setStatusFilter("all");
      setPaymentFilter("all");
    }}
    className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
  >
    Reset
  </button>
)}
          </div>
        </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold text-slate-600 uppercase">
                  <tr>
                    <th className="px-4 py-3">No. Struk</th>
                    <th className="px-4 py-3">Waktu</th>
                    <th className="px-4 py-3">Metode</th>
                    <th className="px-4 py-3">Total</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredTransactions.map((tx) => (
                    <tr
                      key={tx.id}
                      className={`hover:bg-slate-50 ${
                        selectedTx?.id === tx.id ? "bg-blue-50/60" : ""
                      }`}
                    >
                      <td className="px-4 py-3 font-semibold text-slate-900">
                        {tx.receipt_number}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {formatDateTime(tx.created_at)}
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-slate-700 uppercase">
                        {tx.payment_method || "cash"}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-900">
                        Rp {Number(tx.total).toLocaleString("id-ID")}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                            tx.status === "completed"
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-red-100 text-red-700"
                          }`}
                        >
                          {tx.status === "completed" ? "Selesai" : "Dibatalkan"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedTx(tx)}
                            className="rounded border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-900 hover:bg-blue-100"
                          >
                            Struk
                          </button>
                          {tx.status === "completed" && (
                            <button
                              type="button"
                              disabled={cancellingId === tx.id}
                              onClick={() => handleCancelTransaction(tx)}
                              className="rounded border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                            >
                              {cancellingId === tx.id ? "Proses..." : "Batalkan"}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}

                  {transactions.length === 0 && (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-6 py-8 text-center text-slate-500"
                      >
                        Belum ada transaksi tercatat. Silakan buat transaksi di
                        halaman Kasir (POS).
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Panel Pratinjau & Cetak Struk */}
          <div className="h-fit rounded-2xl border border-slate-200 bg-white p-6 shadow-sm print:border-0 print:shadow-none ">
            <div className="mb-4 flex items-center justify-between print:hidden">
              <h2 className="text-lg font-bold text-slate-900">Detail Struk</h2>
              {selectedTx && (
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  Cetak Struk
                </button>
              )}
            </div>

            {!selectedTx ? (
              <p className="text-sm text-slate-500">
                Pilih tombol <span className="font-semibold">Struk</span> pada
                salah satu transaksi untuk melihat rincian dan mencetak struk.
              </p>
            ) : (
              <div className="space-y-4 text-sm">
                <div className="border-b border-dashed border-slate-300 pb-3 text-center">
                  <p className="text-base font-bold text-slate-900 uppercase">
                    {outletName || businessName}
                  </p>
                  {outletAddress && (
                    <p className="text-xs text-slate-600">{outletAddress}</p>
                  )}
                  <p className="text-xs text-slate-600">
                    No. Struk: {selectedTx.receipt_number}
                  </p>
                  <p className="text-xs text-slate-500">
                    {formatDateTime(selectedTx.created_at)}
                  </p>
                  <p className="mt-1 text-xs font-semibold text-slate-700">
                    Status:{" "}
                    {selectedTx.status === "completed" ? "Selesai" : "Dibatalkan"}
                  </p>
                  {selectedTx.order_note && (
                <p className="mt-1 rounded bg-slate-100 px-2 py-1 text-xs font-medium text-slate-900 print:bg-transparent print:px-0 print:py-0">
                  Catatan: {selectedTx.order_note}
                </p>
              )}
                </div>

                <div className="space-y-2 border-b border-dashed border-slate-300 pb-3">
                  {selectedItems.map((item) => (
                    <div key={item.id} className="flex justify-between gap-2">
                      <div>
                        <p className="font-medium text-slate-900">
                          {item.product_name}
                        </p>
                        <p className="text-xs text-slate-500">
                          {item.quantity} × Rp{" "}
                          {Number(item.unit_price).toLocaleString("id-ID")}
                        </p>
                      </div>
                      <p className="font-semibold text-slate-900">
                        Rp {Number(item.subtotal).toLocaleString("id-ID")}
                      </p>
                    </div>
                  ))}
                  {selectedItems.length === 0 && (
                    <p className="text-xs text-slate-500">
                      Rincian item tidak ditemukan.
                    </p>
                  )}
                </div>

                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between text-slate-700">
                    <span>Subtotal</span>
                    <span>
                      Rp {Number(selectedTx.subtotal).toLocaleString("id-ID")}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-700">
                    <span>Diskon</span>
                    <span>
                      - Rp {Number(selectedTx.discount).toLocaleString("id-ID")}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-700">
                    <span>Pajak</span>
                    <span>
                      Rp {Number(selectedTx.tax).toLocaleString("id-ID")}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold text-slate-900">
                    <span>Total</span>
                    <span>
                      Rp {Number(selectedTx.total).toLocaleString("id-ID")}
                    </span>
                  </div>
                  <div className="flex justify-between pt-1 text-slate-600">
                    <span>Metode Bayar</span>
                    <span className="uppercase">
                      {selectedTx.payment_method || "cash"}
                    </span>
                  </div>
                </div>

                <p className="pt-2 text-center text-xs text-slate-500">
                  Terima kasih telah berbelanja!
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}