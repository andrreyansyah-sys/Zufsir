"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export default function SetupPage() {
  const router = useRouter();

  const [businessName, setBusinessName] = useState("");
  const [outletName, setOutletName] = useState("");
  const [address, setAddress] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      setError("Silakan login terlebih dahulu.");
      setLoading(false);
      return;
    }

    const { data, error: setupError } = await supabase.rpc(
      "setup_new_business",
      {
        p_business_name: businessName,
        p_outlet_name: outletName,
        p_address: address || null,
      }
    );

    if (setupError) {
      setError(setupError.message);
      setLoading(false);
      return;
    }

    if (!data) {
      setError("Setup bisnis gagal. Silakan coba lagi.");
      setLoading(false);
      return;
    }

    router.push("/dashboard");
    router.refresh();
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 p-5 text-slate-900">
      <div className="w-full max-w-lg rounded-2xl bg-white p-8 shadow-lg">
        <h1 className="text-2xl font-bold text-slate-900">
          Selamat datang di ZUFSIR
        </h1>

        <p className="mt-2 mb-6 text-slate-700">
          Lengkapi informasi bisnis dan outlet Anda.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-2 block text-sm font-semibold text-slate-900">
              Nama bisnis
            </label>
            <input
              required
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              placeholder="Contoh: Kopi Nusantara"
              className="w-full rounded-lg border border-slate-300 bg-white p-3 text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-semibold text-slate-900">
              Nama outlet
            </label>
            <input
              required
              value={outletName}
              onChange={(e) => setOutletName(e.target.value)}
              placeholder="Contoh: Kopi Nusantara Pontianak"
              className="w-full rounded-lg border border-slate-300 bg-white p-3 text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-semibold text-slate-900">
              Alamat outlet
            </label>
            <textarea
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Masukkan alamat outlet"
              className="w-full rounded-lg border border-slate-300 bg-white p-3 text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
              rows={3}
            />
          </div>

          {error && (
            <p className="text-sm text-red-600">{error}</p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-blue-600 p-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {loading ? "Menyimpan..." : "Buat Bisnis Saya"}
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-slate-600">
          Nikmati uji coba gratis ZUFSIR selama 14 hari.
        </p>
      </div>
    </main>
  );
}