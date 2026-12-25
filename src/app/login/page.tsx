
"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export default function LoginPage() {
  const router = useRouter();

  const [isRegister, setIsRegister] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
const [showForgot, setShowForgot] = useState(false);
const [resetMessage, setResetMessage] = useState<string | null>(null);
const [resetLoading, setResetLoading] = useState(false);
  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setLoading(true);
    setMessage("");
    setError("");

    try {
      if (isRegister) {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {emailRedirectTo: `${window.location.origin}/login`,},
        });

        if (error) throw error;

        if (data.session) {
          setMessage(
            "Akun berhasil dibuat! Silakan lanjut ke tahap pengaturan bisnis."
          );
        } else {
          setMessage(
            "Registrasi berhasil. Silakan periksa email untuk konfirmasi akun."
          );
        }
      } else {
        const { error } =
          await supabase.auth.signInWithPassword({
            email: email.trim(),
            password: password,
          });

        if (error) throw error;

        setMessage("Login berhasil! Mengarahkan ke dashboard...");

        router.replace("/dashboard");
        router.refresh();
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan. Silakan coba kembali."
      );
    } finally {
      setLoading(false);
    }
  }
async function handleForgotPassword() {
    setResetMessage(null);
    setResetLoading(true);

    const redirectTo = `${window.location.origin}/reset-password`;
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo,
    });

    setResetLoading(false);

    if (error) {
      setResetMessage(`Gagal mengirim link reset: ${error.message}`);
      return;
    }

    setResetMessage(
      "Link reset password sudah dikirim. Cek Inbox atau folder Spam email Anda."
    );
  }
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f1f4f8] p-5">

      <div className="w-full max-w-md rounded-3xl bg-white p-8 shadow-xl">

        {/* LOGO */}
        <div className="mb-8 text-center">

          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#142c4e] text-3xl font-black text-white shadow-lg">
            Z
          </div>

          <h1 className="mt-4 text-3xl font-black tracking-[0.2em] text-[#142c4e]">
            ZUFSIR
          </h1>

          <p className="mt-2 text-xs tracking-widest text-slate-400">
            POINT OF SALE MANAGEMENT SYSTEM
          </p>

        </div>

        {/* JUDUL */}
        <div className="mb-7 text-center">

          <h2 className="text-2xl font-bold text-slate-800">
            {isRegister ? "Buat Akun Baru" : "Selamat Datang"}
          </h2>

          <p className="mt-2 text-sm text-slate-500">
            {isRegister
              ? "Mulai kelola bisnis Anda bersama ZUFSIR."
              : "Silakan masuk untuk mengelola bisnis Anda."}
          </p>

        </div>

        {/* FORM */}
        <form onSubmit={handleSubmit} className="space-y-5">

          <div>
            <label className="mb-2 block text-sm font-semibold text-slate-700">
              Email
            </label>

            <input
  type="email"
  value={email}
  onChange={(e) => setEmail(e.target.value)}
  placeholder="nama@email.com"
  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-slate-800 outline-none transition focus:border-slate-400"
  required
/>
          </div>

          <div>
            <label className="mb-2 block text-sm font-semibold text-slate-700">
              Password
            </label>

            <input
              type="password"
              required
              minLength={8}
              autoComplete={
                isRegister ? "new-password" : "current-password"
              }
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimal 8 karakter"
              className="w-full rounded-xl border border-slate-200 px-4 py-3 text-slate-800 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
            />
          </div>

          {/* ERROR */}
          {error && (
            <div className="rounded-xl border border-red-100 bg-red-50 p-3 text-sm text-red-700">
              {error}
            </div>
          )}

          {/* SUCCESS */}
          {message && (
            <div className="rounded-xl border border-green-100 bg-green-50 p-3 text-sm text-green-700">
              {message}
            </div>
          )}
<div className="flex justify-end">
        <button
          type="button"
          onClick={() => {
            setShowForgot((prev) => !prev);
            setResetMessage(null);
          }}
          className="text-xs font-medium text-slate-600 hover:underline"
        >
          Lupa password?
        </button>
      </div>

      {showForgot && (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <p className="text-xs text-slate-600">
            Masukkan email akun Anda untuk menerima link reset password.
          </p>
          <button
            type="button"
            disabled={resetLoading || !email}
            onClick={handleForgotPassword}
            className="w-full rounded-lg bg-[#142c4e] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
          >
            {resetLoading ? "Mengirim link..." : "Kirim Link Reset Password"}
          </button>
          {resetMessage && (
            <p className="text-xs text-slate-700">{resetMessage}</p>
          )}
        </div>
      )}
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-[#142c4e] px-4 py-3.5 font-bold text-white shadow-md transition hover:bg-[#244d7c] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading
              ? "Memproses..."
              : isRegister
                ? "DAFTAR SEKARANG"
                : "LOGIN"}
          </button>

        </form>

        {/* GANTI MODE */}
        <div className="mt-7 text-center text-sm text-slate-600">

          {isRegister
            ? "Sudah memiliki akun?"
            : "Belum memiliki akun?"}

          <button
            type="button"
            onClick={() => {
              setIsRegister(!isRegister);
              setMessage("");
              setError("");
            }}
            className="ml-2 font-bold text-blue-700 hover:underline"
          >
            {isRegister ? "Login di sini" : "Daftar sekarang"}
          </button>

        </div>

        {/* FOOTER */}
        <div className="mt-9 border-t border-slate-100 pt-5 text-center text-xs text-slate-400">
          © ZUFSIR POS
          <br />
          Simplify Your Business.
        </div>

      </div>

    </main>
  );
}