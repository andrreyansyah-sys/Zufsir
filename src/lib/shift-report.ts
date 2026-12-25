export type ShiftTransaction = {
  id: string;
  created_at: string;
  total_amount: number;
  payment_method?: string | null; // misal: 'cash' | 'qris' | 'transfer'
  status?: string | null; // misal: 'paid' | 'completed' | 'cancelled' | 'void'
};

export type ShiftTransactionItem = {
  transaction_id: string;
  quantity: number;
  price: number;
  cost_price?: number | null; // HPP per unit jika ada di item
  product?: {
    cost_price?: number | null;
    hpp?: number | null;
  } | null;
};

export type ShiftSummary = {
  date: string;
  activeCount: number;
  cancelledCount: number;
  cashTotal: number;
  nonCashTotal: number;
  grossSales: number;
  estimatedHpp: number;
  estimatedGrossProfit: number;
};

export function isCancelledStatus(status?: string | null): boolean {
  const s = (status ?? "").toLowerCase().trim();
  return s === "cancelled" || s === "canceled" || s === "void" || s === "batal";
}

export function isCashMethod(method?: string | null): boolean {
  const m = (method ?? "").toLowerCase().trim();
  return m === "cash" || m === "tunai";
}

export function getLocalDateString(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function buildShiftSummary(params: {
  date: string;
  transactions: ShiftTransaction[];
  items: ShiftTransactionItem[];
}): ShiftSummary {
  const { date, transactions, items } = params;

  const activeIds = new Set<string>();
  let activeCount = 0;
  let cancelledCount = 0;
  let cashTotal = 0;
  let nonCashTotal = 0;
  let grossSales = 0;

  for (const trx of transactions) {
    const trxDate = getLocalDateString(new Date(trx.created_at));
    if (trxDate !== date) continue;

    if (isCancelledStatus(trx.status)) {
      cancelledCount += 1;
      continue;
    }

    activeCount += 1;
    activeIds.add(trx.id);

    const amount = Number(trx.total_amount ?? 0);
    grossSales += amount;

    if (isCashMethod(trx.payment_method)) {
      cashTotal += amount;
    } else {
      nonCashTotal += amount;
    }
  }

  let estimatedHpp = 0;
  for (const item of items) {
    if (!activeIds.has(item.transaction_id)) continue;

    const unitCost =
      item.cost_price ??
      item.product?.cost_price ??
      item.product?.hpp ??
      0;

    estimatedHpp += Number(unitCost) * Number(item.quantity ?? 0);
  }

  return {
    date,
    activeCount,
    cancelledCount,
    cashTotal,
    nonCashTotal,
    grossSales,
    estimatedHpp,
    estimatedGrossProfit: grossSales - estimatedHpp,
  };
}