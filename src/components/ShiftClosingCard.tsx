"use client";

import { useState } from "react";
import type { ShiftSummary } from "@/lib/shift-report";

type Props = {
  summary: ShiftSummary;
  outletName?: string;
  businessName?: string;
  onDateChange: (nextDate: string) => void;
};

function formatRp(value: number): string {
  return `Rp ${Math.round(value).toLocaleString("id-ID")}`;
}

export function ShiftClosingCard({
  summary,
  outletName,
  businessName,
  onDateChange,
}: Props) {
  const [openingCashText, setOpeningCashText] = useState<string>("0");
const [drawerCashText, setDrawerCashText] = useState<string>("0");
const [notes, setNotes] = useState<string>("");
const [copied, setCopied] = useState<boolean>(false);

const openingCash = Number(openingCashText || 0);
const drawerCash = Number(drawerCashText || 0);
const expectedCashInDrawer = openingCash + summary.cashTotal;
const variance = drawerCash - expectedCashInDrawer;
  const reportText = [
    `LAPORAN TUTUP KASIR — ${(outletName || "OUTLET").toUpperCase()}`,
    businessName ? `Usaha: ${businessName.toUpperCase()}` : null,
    `Tanggal: ${summary.date}`,
    `Transaksi Berhasil: ${summary.activeCount} | Dibatalkan: ${summary.cancelledCount}`,
    `CASH: ${formatRp(summary.cashTotal)}`,
    `Non-Tunai: ${formatRp(summary.nonCashTotal)}`,
    `Total Penjualan: ${formatRp(summary.grossSales)}`,
    `Estimasi HPP: ${formatRp(summary.estimatedHpp)}`,
    `Estimasi Laba Kotor: ${formatRp(summary.estimatedGrossProfit)}`,
    `Modal Awal Laci: ${formatRp(openingCash)}`,
    `Ekspektasi Kas di Laci: ${formatRp(expectedCashInDrawer)}`,
    `Uang Fisik Laci: ${formatRp(drawerCash)}`,
    `Selisih: ${variance >= 0 ? "+" : ""}${formatRp(variance)}`,
    notes.trim() ? `Catatan: ${notes.trim()}` : null,
  ]
    .filter(Boolean)
    .join("\n");

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(reportText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Laporan Tutup Kasir (Shift / Rekap Harian)
          </h2>
          <p className="text-xs text-slate-500">
            Cocokkan total CASH + modal awal dengan uang fisik di laci saat tutup toko.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={summary.date}
            onChange={(e) => onDateChange(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-800"
          />
          <button
            type="button"
            onClick={handleCopy}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            {copied ? "Tersalin" : "Salin Rekap"}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="rounded-lg bg-blue-900 px-3 py-1.5 text-sm font-semibold text-white hover:bg-blue-800"
          >
            Cetak Rekap
          </button>
        </div>
      </div>

      {/* Ringkasan Angka */}
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
          <p className="text-xs text-slate-500">Total CASH</p>
          <p className="mt-1 text-base font-bold text-slate-900">
            {formatRp(summary.cashTotal)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {summary.activeCount} transaksi aktif
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
          <p className="text-xs text-slate-500">Non-Tunai</p>
          <p className="mt-1 text-base font-bold text-slate-900">
            {formatRp(summary.nonCashTotal)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">QRIS / Transfer / DLL</p>
        </div>

        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
          <p className="text-xs text-amber-800">Transaksi Dibatalkan</p>
          <p className="mt-1 text-base font-bold text-amber-900">
            {summary.cancelledCount}
          </p>
          <p className="mt-0.5 text-[11px] text-amber-700">
            Tidak dihitung ke omzet
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
          <p className="text-xs text-slate-500">Estimasi HPP</p>
          <p className="mt-1 text-base font-bold text-slate-900">
            {formatRp(summary.estimatedHpp)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">Dari item terjual</p>
        </div>

        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3">
          <p className="text-xs text-emerald-800">Estimasi Laba Kotor</p>
          <p className="mt-1 text-base font-bold text-emerald-900">
            {formatRp(summary.estimatedGrossProfit)}
          </p>
          <p className="mt-0.5 text-[11px] text-emerald-700">
            Omzet {formatRp(summary.grossSales)} - HPP
          </p>
        </div>
      </div>

      {/* Rekonsiliasi Uang Laci */}
      <div className="mt-5 grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 md:grid-cols-3">
        <div>
          <label className="block text-xs font-medium text-slate-700">
            Modal Awal Laci (Rp)
          </label>
         <input
          type="number"
          min={0}
          value={openingCashText}
          onChange={(e) => setOpeningCashText(e.target.value)}
          onBlur={() => {
            if (openingCashText.trim() === "") setOpeningCashText("0");
          }}
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
        />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700">
            Hitung Fisik Uang Laci (Rp)
          </label>
          <input
          type="number"
          min={0}
          value={drawerCashText}
          onChange={(e) => setDrawerCashText(e.target.value)}
          onBlur={() => {
            if (drawerCashText.trim() === "") setDrawerCashText("0");
          }}
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
        />
        </div>

        <div className="flex flex-col justify-center rounded-lg border border-slate-200 bg-white px-4 py-2.5">
          <span className="text-xs text-slate-500">
            Ekspektasi Kas: <strong>{formatRp(expectedCashInDrawer)}</strong>
          </span>
          <span
            className={`mt-1 text-sm font-bold ${
              variance === 0
                ? "text-emerald-700"
                : variance > 0
                  ? "text-blue-700"
                  : "text-red-700"
            }`}
          >
            Selisih: {variance >= 0 ? "+" : ""}
            {formatRp(variance)}{" "}
            {variance === 0 ? "(Klop)" : variance > 0 ? "(Lebih)" : "(Kurang)"}
          </span>
        </div>
      </div>

      <div className="mt-4">
        <label className="block text-xs font-medium text-slate-700">
          Catatan Shift / Tutup Kasir (Opsional)
        </label>
        <input
          type="text"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Contoh: Setoran aman, ada 1 void salah input meja 3"
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
        />
      </div>
    </section>
  );
}