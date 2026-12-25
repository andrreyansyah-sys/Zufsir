"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export default function SettingsPage() {
  const router = useRouter();

  const [businessId, setBusinessId] = useState<string | null>(null);
  const [outletId, setOutletId] = useState<string | null>(null);
  const [businessName, setBusinessName] = useState("");
  const [outletName, setOutletName] = useState("");
  const [address, setAddress] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function loadSettings() {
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
          setErrorMsg("Gagal memuat data bisnis: " + bizError.message);
          setLoading(false);
        }
        return;
      }

      if (!business) {
        router.replace("/setup");
        return;
      }

      const { data: outlet, error: outletError } = await supabase
        .from("outlets")
        .select("id, name, address")
        .eq("business_id", business.id)
        .limit(1)
        .maybeSingle();

      if (outletError) {
        if (isMounted) {
          setErrorMsg("Gagal memuat data outlet: " + outletError.message);
          setLoading(false);
        }
        return;
      }

      if (isMounted) {
        setBusinessId(business.id);
        setBusinessName(business.name ?? "");
        setOutletId(outlet?.id ?? null);
        setOutletName(outlet?.name ?? "");
        setAddress(outlet?.address ?? "");
        setLoading(false);
      }
    }

    loadSettings();

    return () => {
      isMounted = false;
    };
  }, [router]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!businessId) return;

    setSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    const { error: bizUpdateError } = await supabase
      .from("businesses")
      .update({ name: businessName.trim() })
      .eq("id", businessId);

    if (bizUpdateError) {
      setErrorMsg("Gagal menyimpan nama bisnis: " + bizUpdateError.message);
      setSaving(false);
      return;
    }

    if (outletId) {
      const { error: outletUpdateError } = await supabase
        .from("outlets")
        .update({
          name: outletName.trim(),
          address: address.trim() || null,
        })
        .eq("id", outletId);

      if (outletUpdateError) {
        setErrorMsg("Gagal menyimpan data outlet: " + outletUpdateError.message);
        setSaving(false);
        return;
      }
    }

    setSuccessMsg("Perubahan bisnis dan outlet berhasil disimpan.");
    setSaving(false);
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-100 p-8">
        <p className="text-slate-700">Memuat pengaturan...</p>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-100 p-8 text-slate-900">
      <div className="mx-auto max-w-2xl">
        <div className="mb-6 flex items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              Pengaturan Bisnis & Outlet
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Perbarui profil usaha dan informasi outlet utama Anda.
            </p>
          </div>

          <Link
            href="/dashboard"
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
          >
            ← Kembali ke Dashboard
          </Link>
        </div>

        <form
          onSubmit={handleSave}
          className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <div>
            <label className="mb-2 block text-sm font-semibold text-slate-900">
              Nama Bisnis
            </label>
            <input
              type="text"
              required
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              placeholder="Contoh: Kopi Nusantara"
              className="w-full rounded-lg border border-slate-300 bg-white p-3 text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <hr className="border-slate-200" />

          <div>
            <label className="mb-2 block text-sm font-semibold text-slate-900">
              Nama Outlet
            </label>
            <input
              type="text"
              required
              value={outletName}
              onChange={(e) => setOutletName(e.target.value)}
              placeholder="Contoh: Naru Cafe"
              className="w-full rounded-lg border border-slate-300 bg-white p-3 text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-semibold text-slate-900">
              Alamat Outlet
            </label>
            <textarea
              rows={3}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Masukkan alamat lengkap outlet"
              className="w-full rounded-lg border border-slate-300 bg-white p-3 text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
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

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-blue-900 px-6 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
            >
              {saving ? "Menyimpan..." : "Simpan Perubahan"}
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}