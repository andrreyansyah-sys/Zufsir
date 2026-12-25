"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

interface Category {
  id: string;
  name: string;
}

interface Product {
  id: string;
  name: string;
  sku: string | null;
  price: number;
  cost_price: number;
  stock: number;
  is_active: boolean;
  category_id: string | null;
}

export default function ProductsPage() {
  const router = useRouter();

  const [businessId, setBusinessId] = useState<string | null>(null);
  const [businessName, setBusinessName] = useState("");
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
const [searchQuery, setSearchQuery] = useState("");
  // Form tambah kategori
  const [newCategoryName, setNewCategoryName] = useState("");
  const [addingCategory, setAddingCategory] = useState(false);

  // Form tambah produk
  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [sku, setSku] = useState("");
  const [price, setPrice] = useState("");
  const [costPrice, setCostPrice] = useState("0");
  const [stock, setStock] = useState("0");
  const [savingProduct, setSavingProduct] = useState(false);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  // State edit produk
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editCategoryId, setEditCategoryId] = useState("");
  const [editSku, setEditSku] = useState("");
  const [editPrice, setEditPrice] = useState("0");
  const [editCostPrice, setEditCostPrice] = useState("0");
  const [editStock, setEditStock] = useState("0");
  const [editIsActive, setEditIsActive] = useState(true);
  const [updatingProduct, setUpdatingProduct] = useState(false);
  const [editImageUrl, setEditImageUrl] = useState<string | null>(null);
  const [editImageFile, setEditImageFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  async function fetchCategoriesAndProducts(bizId: string) {
    const [{ data: catData, error: catErr }, { data: prodData, error: prodErr }] =
      await Promise.all([
        supabase
          .from("categories")
          .select("id, name")
          .eq("business_id", bizId)
          .order("name", { ascending: true }),
        supabase
          .from("products")
          .select("id, name, sku, price, cost_price, stock, is_active, category_id, image_url")
          .eq("business_id", bizId)
          .order("created_at", { ascending: false }),
      ]);

    if (catErr) {
      setErrorMsg("Gagal memuat kategori: " + catErr.message);
      return;
    }

    if (prodErr) {
      setErrorMsg("Gagal memuat produk: " + prodErr.message);
      return;
    }

    setCategories(catData ?? []);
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
        setBusinessId(business.id);
        setBusinessName(business.name);
      }

      await fetchCategoriesAndProducts(business.id);

      if (isMounted) {
        setLoading(false);
      }
    }

    init();

    return () => {
      isMounted = false;
    };
  }, [router]);

  async function handleAddCategory(e: React.FormEvent) {
    e.preventDefault();
    if (!businessId || !newCategoryName.trim()) return;

    setAddingCategory(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    const { error } = await supabase.from("categories").insert({
      business_id: businessId,
      name: newCategoryName.trim(),
    });

    if (error) {
      setErrorMsg("Gagal menambah kategori: " + error.message);
      setAddingCategory(false);
      return;
    }

    setNewCategoryName("");
    setSuccessMsg("Kategori berhasil ditambahkan.");
    await fetchCategoriesAndProducts(businessId);
    setAddingCategory(false);
  }

  async function handleDeleteCategory(cat: Category) {
    if (!businessId) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    // Lepaskan relasi kategori pada produk terkait agar menjadi "Tanpa Kategori"
    const { error: unlinkError } = await supabase
      .from("products")
      .update({ category_id: null })
      .eq("business_id", businessId)
      .eq("category_id", cat.id);

    if (unlinkError) {
      setErrorMsg("Gagal memperbarui produk terkait: " + unlinkError.message);
      return;
    }

    const { error } = await supabase
      .from("categories")
      .delete()
      .eq("id", cat.id)
      .eq("business_id", businessId);

    if (error) {
      setErrorMsg("Gagal menghapus kategori: " + error.message);
      return;
    }

    if (categoryId === cat.id) setCategoryId("");
    if (editCategoryId === cat.id) setEditCategoryId("");

    setSuccessMsg(`Kategori "${cat.name}" berhasil dihapus.`);
    await fetchCategoriesAndProducts(businessId);
  }

  async function handleAddProduct(e: React.FormEvent) {
    e.preventDefault();
    if (!businessId) return;

    const parsedPrice = Number(price);
    const parsedCostPrice = Number(costPrice || 0);
    const parsedStock = Number(stock || 0);

    if (Number.isNaN(parsedPrice) || parsedPrice < 0) {
      setErrorMsg("Harga jual tidak valid.");
      return;
    }

    setSavingProduct(true);
    setErrorMsg(null);
    setSuccessMsg(null);
let uploadedImageUrl: string | null = null;
if (imageFile) {
  setUploadingImage(true);
  const ext = imageFile.name.split(".").pop() || "jpg";
  const filePath = `${businessId}/${Date.now()}.${ext}`;
  const { error: uploadErr } = await supabase.storage
    .from("product-images")
    .upload(filePath, imageFile, { upsert: false });

  setUploadingImage(false);
  if (uploadErr) {
    setErrorMsg("Gagal mengunggah foto produk: " + uploadErr.message);
    setSavingProduct(false);
    return;
  }

  const { data: publicUrlData } = supabase.storage
    .from("product-images")
    .getPublicUrl(filePath);
  uploadedImageUrl = publicUrlData.publicUrl;
}
    const { error } = await supabase.from("products").insert({
      business_id: businessId,
      category_id: categoryId || null,
      name: name.trim(),
      sku: sku.trim() || null,
      price: parsedPrice,
      cost_price: Number.isNaN(parsedCostPrice) ? 0 : parsedCostPrice,
      stock: Number.isNaN(parsedStock) ? 0 : parsedStock,
      is_active: true,
      image_url: uploadedImageUrl,
    });

    if (error) {
      setErrorMsg("Gagal menambah produk: " + error.message);
      setSavingProduct(false);
      return;
    }

    setName("");
    setSku("");
    setPrice("");
    setCostPrice("0");
    setStock("0");
    setSuccessMsg("Produk berhasil ditambahkan.");
    await fetchCategoriesAndProducts(businessId);
    setSavingProduct(false);
  }

  function startEditProduct(product: Product) {
    setErrorMsg(null);
    setSuccessMsg(null);
    setEditingProductId(product.id);
    setEditName(product.name);
    setEditCategoryId(product.category_id ?? "");
    setEditSku(product.sku ?? "");
    setEditPrice(String(product.price));
    setEditCostPrice(String(product.cost_price));
    setEditStock(String(product.stock));
    setEditIsActive(Boolean(product.is_active));
    setEditImageUrl(null);
    setEditImageFile(null);
  }

  function cancelEditProduct() {
    setEditingProductId(null);
  }

  async function handleUpdateProduct(e: React.FormEvent) {
    e.preventDefault();
    if (!businessId || !editingProductId) return;

    const parsedPrice = Number(editPrice);
    const parsedCostPrice = Number(editCostPrice || 0);
    const parsedStock = Number(editStock || 0);

    if (Number.isNaN(parsedPrice) || parsedPrice < 0) {
      setErrorMsg("Harga jual tidak valid.");
      return;
    }

    setUpdatingProduct(true);
    setErrorMsg(null);
    setSuccessMsg(null);
let nextImageUrl: string | null = editImageUrl;
    if (editImageFile && businessId) {
      setUploadingImage(true);
      const ext = editImageFile.name.split(".").pop() || "jpg";
      const filePath = `${businessId}/${Date.now()}.${ext}`;
      const { error: uploadErr } = await supabase.storage
        .from("product-images")
        .upload(filePath, editImageFile, { upsert: false });

      setUploadingImage(false);
      if (uploadErr) {
        setErrorMsg("Gagal mengunggah foto produk: " + uploadErr.message);
        setUpdatingProduct(false);
        return;
      }

      const { data: publicUrlData } = supabase.storage
        .from("product-images")
        .getPublicUrl(filePath);
      nextImageUrl = publicUrlData.publicUrl;
    }
const updatePayload: Record<string, unknown> = {
  name: editName.trim(),
  category_id: editCategoryId || null,
  sku: editSku.trim() || null,
  price: parsedPrice,
  cost_price: Number.isNaN(parsedCostPrice) ? 0 : parsedCostPrice,
  stock: Number.isNaN(parsedStock) ? 0 : Math.max(0, parsedStock),
  is_active: editIsActive,
};

if (nextImageUrl) {
  updatePayload.image_url = nextImageUrl;
}

const { error } = await supabase
  .from("products")
  .update(updatePayload)
  .eq("id", editingProductId)
  .eq("business_id", businessId);
    if (error) {
      setErrorMsg("Gagal memperbarui produk: " + error.message);
      setUpdatingProduct(false);
      return;
    }

    setEditingProductId(null);
    setEditImageUrl(null);
    setEditImageFile(null);
    setSuccessMsg("Produk berhasil diperbarui.");
    await fetchCategoriesAndProducts(businessId);
    setUpdatingProduct(false);
  }

  async function handleToggleActive(product: Product) {
    if (!businessId) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    const { error } = await supabase
      .from("products")
      .update({ is_active: !product.is_active })
      .eq("id", product.id)
      .eq("business_id", businessId);

    if (error) {
      setErrorMsg("Gagal mengubah status produk: " + error.message);
      return;
    }

    setSuccessMsg(
      `Status "${product.name}" diubah menjadi ${!product.is_active ? "Aktif" : "Nonaktif"}.`
    );
    await fetchCategoriesAndProducts(businessId);
  }

  async function handleDeleteProduct(product: Product) {
    if (!businessId) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    const { error } = await supabase
      .from("products")
      .delete()
      .eq("id", product.id)
      .eq("business_id", businessId);

    if (error) {
      setErrorMsg("Gagal menghapus produk: " + error.message);
      return;
    }

    if (editingProductId === product.id) {
      setEditingProductId(null);
    }

    setSuccessMsg(`Produk "${product.name}" berhasil dihapus.`);
    await fetchCategoriesAndProducts(businessId);
  }

  async function handleAdjustStock(product: Product, delta: number) {
    if (!businessId) return;
    const nextStock = Math.max(0, Number(product.stock) + delta);

    setErrorMsg(null);
    const { error } = await supabase
      .from("products")
      .update({ stock: nextStock })
      .eq("id", product.id)
      .eq("business_id", businessId);

    if (error) {
      setErrorMsg("Gagal memperbarui stok: " + error.message);
      return;
    }

    await fetchCategoriesAndProducts(businessId);
  }

  function getCategoryName(catId: string | null) {
    if (!catId) return "Tanpa Kategori";
    return categories.find((c) => c.id === catId)?.name ?? "Tanpa Kategori";
  }
const normalizedQuery = searchQuery.trim().toLowerCase();

const filteredProducts = products.filter((prod) => {
  if (!normalizedQuery) return true;
  const nameMatch = prod.name.toLowerCase().includes(normalizedQuery);
  const skuMatch = (prod.sku ?? "").toLowerCase().includes(normalizedQuery);
  return nameMatch || skuMatch;
});
  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-100 p-8">
        <p className="text-slate-700">Memuat data produk...</p>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-100 p-8 text-slate-900">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              Manajemen Produk & Kategori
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

        {/* Form Edit Produk (Muncul saat tombol Edit diklik) */}
        {editingProductId && (
          <form
            onSubmit={handleUpdateProduct}
            className="space-y-4 rounded-2xl border-2 border-blue-900 bg-white p-6 shadow-sm"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Edit Produk</h2>
              <button
                type="button"
                onClick={cancelEditProduct}
                className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-900">
                  Nama Produk
                </label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-900">
                  Kategori
                </label>
                <select
                  value={editCategoryId}
                  onChange={(e) => setEditCategoryId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value="">Tanpa Kategori</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-900">
                  SKU / Kode (Opsional)
                </label>
                <input
                  type="text"
                  value={editSku}
                  onChange={(e) => setEditSku(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-900">
                  Harga Jual (Rp)
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={editPrice}
                  onChange={(e) => setEditPrice(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-900">
                  Harga Modal / HPP (Rp)
                </label>
                <input
                  type="number"
                  min={0}
                  value={editCostPrice}
                  onChange={(e) => setEditCostPrice(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-900">
                  Stok
                </label>
                <input
                  type="number"
                  min={0}
                  value={editStock}
                  onChange={(e) => setEditStock(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>
<div>
        <label className="mb-1.5 block text-sm font-semibold text-slate-900">
          Foto Menu (Opsional)
        </label>
        <input
          type="file"
          accept="image/*"
          onChange={(e) => setEditImageFile(e.target.files?.[0] ?? null)}
          className="w-full rounded-lg border border-slate-300 bg-white p-2 text-sm text-slate-900"
        />
      </div>
            <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
              <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-800">
                <input
                  type="checkbox"
                  checked={editIsActive}
                  onChange={(e) => setEditIsActive(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300"
                />
                Produk Aktif (tampil di Kasir POS)
              </label>

              <button
                type="submit"
                disabled={updatingProduct}
                className="rounded-lg bg-blue-900 px-6 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
              >
                {updatingProduct ? "Menyimpan..." : "Simpan Perubahan"}
              </button>
            </div>
          </form>
        )}

        <div className="grid gap-6 lg:grid-cols-3">
          {/* Kelola Kategori */}
          <form
            onSubmit={handleAddCategory}
            className="h-fit space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            <h2 className="text-lg font-bold text-slate-900">Tambah Kategori</h2>

            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-900">
                Nama Kategori
              </label>
              <input
                type="text"
                required
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                placeholder="Contoh: Kopi, Makanan, Minuman"
                className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={addingCategory}
              className="w-full rounded-lg bg-slate-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-50"
            >
              {addingCategory ? "Menyimpan..." : "Simpan Kategori"}
            </button>

            <div className="pt-2">
              <p className="mb-2 text-xs font-semibold text-slate-500 uppercase">
                Kategori Tersedia ({categories.length})
              </p>
              <div className="flex flex-wrap gap-2">
                {categories.map((cat) => (
                  <span
                    key={cat.id}
                    className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-800"
                  >
                    <span>{cat.name}</span>
                    <button
                      type="button"
                      onClick={() => handleDeleteCategory(cat)}
                      title={`Hapus kategori ${cat.name}`}
                      className="text-slate-500 hover:text-red-700"
                    >
                      ×
                    </button>
                  </span>
                ))}
                {categories.length === 0 && (
                  <span className="text-xs text-slate-500">
                    Belum ada kategori.
                  </span>
                )}
              </div>
            </div>
          </form>

          {/* Form Tambah Produk */}
          <form
            onSubmit={handleAddProduct}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2"
          >
            <h2 className="text-lg font-bold text-slate-900">Tambah Produk</h2>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-900">
                  Nama Produk
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Contoh: Kopi Susu Gula Aren"
                  className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-900">
                  Kategori
                </label>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value="">Tanpa Kategori</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-900">
                  Harga Jual (Rp)
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder="18000"
                  className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-900">
                  Harga Modal / HPP (Rp)
                </label>
                <input
                  type="number"
                  min={0}
                  value={costPrice}
                  onChange={(e) => setCostPrice(e.target.value)}
                  placeholder="0"
                  className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                />
              </div>
<div>
  <label className="mb-1.5 block text-sm font-semibold text-slate-900">
    Foto Menu (Opsional)
  </label>
  <input
    type="file"
    accept="image/*"
    onChange={(e) => setImageFile(e.target.files?.[0] ?? null)}
    className="w-full rounded-lg border border-slate-300 bg-white p-2 text-sm text-slate-900"
  />
</div>
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-900">
                  Stok Awal
                </label>
                <input
                  type="number"
                  min={0}
                  value={stock}
                  onChange={(e) => setStock(e.target.value)}
                  placeholder="0"
                  className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-900">
                  SKU / Kode (Opsional)
                </label>
                <input
                  type="text"
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  placeholder="Contoh: KSG-01"
                  className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingProduct}
                className="rounded-lg bg-blue-900 px-6 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
              >
                {savingProduct ? "Menyimpan..." : "Simpan Produk"}
              </button>
            </div>
          </form>
        </div>

        {/* Daftar Produk */}
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
<div className="flex flex-col gap-3 border-b border-slate-200 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
  <h2 className="text-lg font-bold text-slate-900">
    Daftar Produk ({filteredProducts.length})
  </h2>

  <div className="flex w-full items-center gap-2 sm:w-80">
    <input
      type="text"
      value={searchQuery}
      onChange={(e) => setSearchQuery(e.target.value)}
      placeholder="Cari nama produk atau SKU..."
      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
    />
    {searchQuery && (
      <button
        type="button"
        onClick={() => setSearchQuery("")}
        className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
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
                  <th className="px-6 py-3">Produk</th>
                  <th className="px-6 py-3">Kategori</th>
                  <th className="px-6 py-3">Harga Jual</th>
                  <th className="px-6 py-3">Stok</th>
                  <th className="px-6 py-3">Status</th>
                  <th className="px-6 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredProducts.map((prod) => (
                  <tr key={prod.id} className="hover:bg-slate-50">
                    <td className="px-6 py-3.5 font-medium text-slate-900">
                      <div>{prod.name}</div>
                      {prod.sku && (
                        <div className="text-xs text-slate-500">
                          SKU: {prod.sku}
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-3.5 text-slate-700">
                      {getCategoryName(prod.category_id)}
                    </td>
                    <td className="px-6 py-3.5 font-semibold text-slate-900">
                      Rp {Number(prod.price).toLocaleString("id-ID")}
                    </td>
 <td className="px-6 py-3.5 font-semibold">
  <span
    className={
      Number(prod.stock) <= 0
        ? "text-red-600"
        : Number(prod.stock) <= 3
        ? "text-amber-700"
        : "text-slate-900"
    }
  >
    {Number(prod.stock).toLocaleString("id-ID")}
  </span>
  {Number(prod.stock) <= 0 ? (
    <span className="ml-2 rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700">
      Habis
    </span>
  ) : Number(prod.stock) <= 3 ? (
    <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
      Menipis
    </span>
  ) : null}
</td>
                    <td className="px-6 py-3.5">
                      <button
                        type="button"
                        onClick={() => handleToggleActive(prod)}
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                          prod.is_active
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-slate-200 text-slate-700"
                        }`}
                      >
                        {prod.is_active ? "Aktif" : "Nonaktif"}
                      </button>
                    </td>
                    <td className="px-6 py-3.5 text-right">
                     <div className="inline-flex flex-wrap items-center justify-end gap-2">
  <button
    type="button"
    onClick={() => startEditProduct(prod)}
    className="rounded border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-900 hover:bg-blue-100"
  >
    Edit
  </button>
  <button
    type="button"
    onClick={() => handleDeleteProduct(prod)}
    className="rounded border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-100"
  >
    Hapus
  </button>
</div>
                    </td>
                  </tr>
))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </main>
  );
}