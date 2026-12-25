"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

interface Product {
id: string;
  name: string;
  sku?: string | null;
  price: number;
  stock: number;
  is_active: boolean;
  category_id?: string | null;
  image_url?: string | null;
}

interface CartItem {
  product: Product;
  quantity: number;
}

export default function PosPage() {
  const router = useRouter();

  const [userId, setUserId] = useState<string | null>(null);
  const [businessId, setBusinessId] = useState<string | null>(null);
  const [businessName, setBusinessName] = useState("");
  const [outletId, setOutletId] = useState<string | null>(null);
  const [outletName, setOutletName] = useState("");
  const [products, setProducts] = useState<Product[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);

  const [discount, setDiscount] = useState("0");
  const [taxPercent, setTaxPercent] = useState("0");
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [cashReceived, setCashReceived] = useState("");
  const [orderNote, setOrderNote] = useState("");
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [trialExpired, setTrialExpired] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("all");
  const [categories, setCategories] = useState<{ id: string; name: string }[]>([]);

  async function loadPosData(bizId: string) {
    const { data: subscription } = await supabase
      .from("subscriptions")
      .select("plan, status, trial_ends_at")
      .eq("business_id", bizId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    const isExpired =
      !subscription?.trial_ends_at ||
      new Date(subscription.trial_ends_at).getTime() <= Date.now();

    if (isExpired) {
      setTrialExpired(true);
      setErrorMsg("Masa berlaku trial / langganan telah berakhir. Silakan perpanjang paket di Dashboard.");
      return;
    }

    setTrialExpired(false);
    const [{ data: outlet }, { data: prodData, error: prodErr }] =
      await Promise.all([
        supabase
          .from("outlets")
          .select("id, name")
          .eq("business_id", bizId)
          .limit(1)
          .maybeSingle(),
        supabase
          .from("products")
          .select("id, name, sku, price, stock, is_active, category_id, image_url")
          .eq("business_id", bizId)
          .eq("is_active", true)
          .order("name", { ascending: true }),
      ]);

    if (prodErr) {
      setErrorMsg("Gagal memuat produk: " + prodErr.message);
      return;
    }

const { data: categoryList, error: catError } = await supabase
        .from("categories")
        .select("id, name")
        .eq("business_id", bizId)
        .order("name", { ascending: true });

      if (!catError) {
        setCategories(categoryList ?? []);
      }

    setOutletId(outlet?.id ?? null);
    setOutletName(outlet?.name ?? "Outlet Utama");
    setProducts(prodData ?? []);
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

      if (isMounted) {
        setUserId(user.id);
        setBusinessId(business.id);
        setBusinessName(business.name);
      }

      await loadPosData(business.id);

      if (isMounted) {
        setLoading(false);
      }
    }

    init();

    return () => {
      isMounted = false;
    };
  }, [router]);

  function addToCart(product: Product) {
    setErrorMsg(null);
    setSuccessMsg(null);

    if (Number(product.stock) <= 0) {
      setErrorMsg(`Stok "${product.name}" habis.`);
      return;
    }

    setCart((prev) => {
      const existing = prev.find((item) => item.product.id === product.id);
      if (existing) {
        if (existing.quantity >= Number(product.stock)) {
          setErrorMsg(`Jumlah melebihi stok "${product.name}" (${product.stock}).`);
          return prev;
        }
        return prev.map((item) =>
          item.product.id === product.id
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
  }

  function updateQty(productId: string, delta: number) {
    setErrorMsg(null);
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.product.id !== productId) return item;
          const nextQty = item.quantity + delta;
          if (nextQty > Number(item.product.stock)) {
            setErrorMsg(`Stok maksimal "${item.product.name}" adalah ${item.product.stock}.`);
            return item;
          }
          return { ...item, quantity: nextQty };
        })
        .filter((item) => item.quantity > 0)
    );
  }

  const subtotal = useMemo(() => {
    return cart.reduce(
      (sum, item) => sum + Number(item.product.price) * item.quantity,
      0
    );
  }, [cart]);

  const discountAmount = useMemo(() => {
    const raw = Number(discount || 0);
    if (Number.isNaN(raw) || raw < 0) return 0;
    return Math.min(raw, subtotal);
  }, [discount, subtotal]);

  const taxableAmount = Math.max(0, subtotal - discountAmount);

  const taxAmount = useMemo(() => {
    const pct = Number(taxPercent || 0);
    if (Number.isNaN(pct) || pct < 0) return 0;
    return Math.round((taxableAmount * pct) / 100);
  }, [taxableAmount, taxPercent]);

  const grandTotal = taxableAmount + taxAmount;

  const cashAmount = Number(cashReceived || 0);
  const changeAmount =
    paymentMethod === "cash" ? Math.max(0, cashAmount - grandTotal) : 0;

  async function handleCheckout(e: React.FormEvent) {
    e.preventDefault();
    if (!businessId) return;

    if (cart.length === 0) {
      setErrorMsg("Keranjang pesanan masih kosong.");
      return;
    }

    if (!outletId) {
      setErrorMsg("Outlet belum tersedia. Silakan cek pengaturan bisnis.");
      return;
    }

    if (paymentMethod === "cash" && cashAmount < grandTotal) {
      setErrorMsg("Uang tunai yang diterima kurang dari total pembayaran.");
      return;
    }

    setProcessing(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    const receiptNumber = `ZFS-${Date.now()}`;

    const { data: txData, error: txError } = await supabase
      .from("transactions")
      .insert({
        business_id: businessId,
        outlet_id: outletId,
        receipt_number: receiptNumber,
        subtotal,
        discount: discountAmount,
        order_note: orderNote.trim() || null,
        tax: taxAmount,
        total: grandTotal,
        status: "completed",
        payment_method: paymentMethod,
        created_by: userId,
      })
      .select("id, receipt_number")
      .single();

    if (txError || !txData) {
      setErrorMsg("Gagal menyimpan transaksi: " + (txError?.message ?? ""));
      setProcessing(false);
      return;
    }

    const itemsPayload = cart.map((item) => ({
      business_id: businessId,
      transaction_id: txData.id,
      product_id: item.product.id,
      product_name: item.product.name,
      quantity: item.quantity,
      unit_price: Number(item.product.price),
      subtotal: Number(item.product.price) * item.quantity,
    }));

    const { error: itemsError } = await supabase
      .from("transaction_items")
      .insert(itemsPayload);

    if (itemsError) {
      setErrorMsg("Gagal menyimpan item transaksi: " + itemsError.message);
      setProcessing(false);
      return;
    }

    // Kurangi stok produk sesuai jumlah terjual
    for (const item of cart) {
      const nextStock = Math.max(0, Number(item.product.stock) - item.quantity);
      await supabase
        .from("products")
        .update({ stock: nextStock })
        .eq("id", item.product.id);
    }

    setSuccessMsg(
      `Transaksi ${txData.receipt_number} berhasil! Total Rp ${grandTotal.toLocaleString("id-ID")}`
    );
    setCart([]);
    setDiscount("0");
    setCashReceived("");
    await loadPosData(businessId);
    setProcessing(false);
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-100 p-8">
        <p className="text-slate-700">Memuat halaman kasir...</p>
      </main>
    );
  }

  const filteredProducts = products.filter((product) => {
    const matchesCategory =
      selectedCategoryId === "all"
        ? true
        : selectedCategoryId === "uncategorized"
        ? !product.category_id
        : product.category_id === selectedCategoryId;

    const query = searchQuery.trim().toLowerCase();
    if (!query) return matchesCategory;

    const matchesName = product.name.toLowerCase().includes(query);
    const matchesSku = (product.sku ?? "").toLowerCase().includes(query);

    return matchesCategory && (matchesName || matchesSku);
  });
  if (trialExpired) {
    return (
      <main className="min-h-screen bg-slate-50 p-6 flex items-center justify-center">
        <div className="max-w-md rounded-xl border border-red-200 bg-white p-6 text-center shadow-sm">
          <h1 className="text-lg font-bold text-slate-900">Akses Kasir (POS) Terkunci</h1>
          <p className="mt-2 text-sm text-slate-600">
            Masa berlaku trial atau paket langganan bisnis Anda sudah berakhir. Silakan pilih paket langganan dan lakukan pembayaran QRIS di Dashboard.
          </p>
          <Link
            href="/dashboard"
            className="mt-4 inline-block rounded-lg bg-blue-900 px-4 py-2 text-sm font-semibold text-white"
          >
            Ke Dashboard &amp; Perpanjang Paket
          </Link>
        </div>
      </main>
    );
  }
  return (
    <main className="min-h-screen bg-slate-100 p-6 text-slate-900">
      <div className="mx-auto max-w-7xl space-y-6">
<header className="grid grid-cols-1 items-center gap-4 md:grid-cols-[1fr_auto_1fr] md:-mx-6">
  {/* Kiri: KASIR POS besar, di luar kotak, sejajar dengan blok tengah */}
  <div className="flex items-center justify-start">
    <h1 className="text-xl font-extrabold uppercase tracking-wide text-slate-900 md:text-2xl">
      KASIR POS
    </h1>
  </div>

  {/* Tengah: Kotak Nama Outlet & Jenis Usaha dengan jarak di bawahnya */}
  <div className="mb-3 rounded-xl border border-slate-200 bg-white px-6 py-2.5 text-center shadow-sm">
    <p className="text-xl font-extrabold uppercase leading-tight tracking-wide text-slate-900 md:text-2xl">
      {outletName || "OUTLET"}
    </p>
    <p className="mt-1 text-xs font-bold uppercase tracking-[0.18em] text-blue-900">
      {businessName || "RUMAH MAKAN"}
    </p>
  </div>

  {/* Kanan: Tombol Navigasi */}
  <div className="flex flex-wrap items-center justify-start gap-2 md:justify-end">
    <Link
      href="/products"
      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
    >
      Produk
    </Link>
    <Link
      href="/transactions"
      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
    >
      Riwayat Orderan
    </Link>
    <Link
      href="/dashboard"
      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
    >
      ← Dashboard
    </Link>
  </div>
</header>
        </div>

        {errorMsg && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {errorMsg}
          </div>
        )}

        {successMsg && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
            {successMsg}
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-3">
          {/* Daftar Produk */}
          <div className="space-y-4 lg:col-span-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="mb-4 text-lg font-bold text-slate-900">
                Pilih Produk ({products.length})
              </h2>
{/* Pencarian & Filter Kategori Produk */}
              <div className="mb-4 space-y-3">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari nama produk atau SKU..."
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Reset
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedCategoryId("all")}
                    className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                      selectedCategoryId === "all"
                        ? "bg-blue-900 text-white"
                        : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    Semua
                  </button>

                  {categories.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSelectedCategoryId(cat.id)}
                      className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                        selectedCategoryId === cat.id
                          ? "bg-blue-900 text-white"
                          : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      {cat.name}
                    </button>
                  ))}

                  <button
                    type="button"
                    onClick={() => setSelectedCategoryId("uncategorized")}
                    className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                      selectedCategoryId === "uncategorized"
                        ? "bg-blue-900 text-white"
                        : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    Tanpa Kategori
                  </button>
                </div>
              </div>

              {filteredProducts.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-500">
                  Produk tidak ditemukan.
                </p>
              ) : (
              <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
                {filteredProducts.map((prod) => {
                  const outOfStock = Number(prod.stock) <= 0;
                  const lowStock = !outOfStock && Number(prod.stock) <= 3;
                  return (
                    <button
                      key={prod.id}
                      type="button"
                      disabled={outOfStock}
                      onClick={() => addToCart(prod)}
                      className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50 p-4 text-left transition hover:border-blue-600 hover:bg-blue-50/40 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {prod.image_url ? (
                  <img
                    src={prod.image_url}
                    alt={prod.name}
                    className="mb-2.5 h-28 w-full rounded-lg object-cover bg-slate-100"
                  />
                ) : (
                  <div className="mb-2.5 flex h-28 w-full items-center justify-center rounded-lg bg-slate-100 text-xs font-medium text-slate-400">
                    Tanpa Foto
                  </div>
                )}
                      <div>
                        <p className="font-semibold text-slate-900">
                          {prod.name}
                        </p>
                        <p className="mt-1 text-sm font-bold text-blue-900">
                          Rp {Number(prod.price).toLocaleString("id-ID")}
                        </p>
                      </div>
                     <p
  className={`mt-3 text-xs font-semibold ${
    outOfStock
      ? "text-red-600"
      : lowStock
      ? "text-amber-700"
      : "text-slate-600"
  }`}
>
  Stok: {Number(prod.stock)}
  {outOfStock ? " (Habis)" : lowStock ? " (Menipis)" : ""}
</p>
                    </button>
                  );
                })}
              </div>
            )}

                {filteredProducts.length === 0 && (
                  <p className="col-span-full py-8 text-center text-sm text-slate-500">
                    Belum ada produk aktif. Tambahkan produk di menu Produk terlebih dahulu.
                  </p>
                )}
              </div>
              </div>

          {/* Keranjang & Pembayaran */}
          <form
            onSubmit={handleCheckout}
            className="h-fit space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <h2 className="text-lg font-bold text-slate-900">
              Pesanan ({cart.reduce((s, i) => s + i.quantity, 0)})
            </h2>
<div>
                <label className="mb-1 block text-xs font-semibold text-slate-800">
                  Catatan Pesanan / No. Meja (Opsional)
                </label>
                <input
                  type="text"
                  value={orderNote}
                  onChange={(e) => setOrderNote(e.target.value)}
                  placeholder="Contoh: Meja 04 • Less sugar / Take away"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                />
              </div>
            <div className="max-h-60 space-y-2 overflow-y-auto border-y border-slate-200 py-3">
              {cart.map((item) => (
                <div
                  key={item.product.id}
                  className="flex items-center justify-between gap-2 text-sm"
                >
                  <div>
                    <p className="font-medium text-slate-900">
                      {item.product.name}
                    </p>
                    <p className="text-xs text-slate-500">
                      Rp{" "}
                      {(
                        Number(item.product.price) * item.quantity
                      ).toLocaleString("id-ID")}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => updateQty(item.product.id, -1)}
                      className="rounded border border-slate-300 px-2 py-0.5 text-xs font-bold hover:bg-slate-100"
                    >
                      -
                    </button>
                    <span className="w-6 text-center text-xs font-semibold">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateQty(item.product.id, 1)}
                      className="rounded border border-slate-300 px-2 py-0.5 text-xs font-bold hover:bg-slate-100"
                    >
                      +
                    </button>
                  </div>
                </div>
              ))}

              {cart.length === 0 && (
                <p className="py-4 text-center text-xs text-slate-500">
                  Klik produk di sebelah kiri untuk menambahkan pesanan.
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Diskon (Rp)
                </label>
                <input
                  type="number"
                  min={0}
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 p-2 text-slate-900"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Pajak (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={taxPercent}
                  onChange={(e) => setTaxPercent(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 p-2 text-slate-900"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Metode Pembayaran
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white p-2 text-sm text-slate-900"
              >
                <option value="cash">Tunai (Cash)</option>
                <option value="qris">QRIS</option>
                <option value="transfer">Transfer Bank</option>
              </select>
            </div>

            {paymentMethod === "cash" && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Uang Diterima (Rp)
                </label>
                <input
                  type="number"
                  min={0}
                  value={cashReceived}
                  onChange={(e) => setCashReceived(e.target.value)}
                  placeholder={String(grandTotal)}
                  className="w-full rounded-lg border border-slate-300 p-2 text-sm text-slate-900"
                />
              </div>
            )}

            <div className="space-y-1.5 border-t border-slate-200 pt-3 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span>Rp {subtotal.toLocaleString("id-ID")}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Diskon</span>
                <span>- Rp {discountAmount.toLocaleString("id-ID")}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Pajak ({taxPercent || 0}%)</span>
                <span>Rp {taxAmount.toLocaleString("id-ID")}</span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900">
                <span>Total Bayar</span>
                <span>Rp {grandTotal.toLocaleString("id-ID")}</span>
              </div>
              {paymentMethod === "cash" && (
                <div className="flex justify-between text-xs font-semibold text-emerald-700">
                  <span>Kembalian</span>
                  <span>Rp {changeAmount.toLocaleString("id-ID")}</span>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={processing || cart.length === 0}
              className="w-full rounded-lg bg-blue-900 py-3 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
            >
              {processing ? "Memproses..." : "Bayar & Cetak Struk"}
            </button>
          </form>
        </div>
      
    </main>
  );
}