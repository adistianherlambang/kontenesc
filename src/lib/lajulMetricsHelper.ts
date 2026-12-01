import { AllHistoryDoc, LajulBrandDoc, LajulMetrics } from "@/lib/firebase";

export const ORDERED_BRAND_KEYS = [
  "samsung",
  "apple",
  "xiaomi",
  "vivo",
  "oppo",
  "infinix",
  "realme",
  "tecno",
  "nokia",
  "acc",
] as const;

export function sortLajulBrands(brands: LajulBrandDoc[]): LajulBrandDoc[] {
  return [...brands].sort((a, b) => {
    const idxA = ORDERED_BRAND_KEYS.indexOf(
      a.brand_key.toLowerCase() as (typeof ORDERED_BRAND_KEYS)[number]
    );
    const idxB = ORDERED_BRAND_KEYS.indexOf(
      b.brand_key.toLowerCase() as (typeof ORDERED_BRAND_KEYS)[number]
    );
    return (idxA === -1 ? 99 : idxA) - (idxB === -1 ? 99 : idxB);
  });
}

export function getLocalDateIso(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getLocalMonthIso(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

function parseIsoDateParts(dateIso: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateIso.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const dt = new Date(year, month, day, 12, 0, 0);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

export function getWeekdayNameId(dateIso: string): string {
  const dt = parseIsoDateParts(dateIso);
  if (!dt) return "";
  return new Intl.DateTimeFormat("id-ID", { weekday: "long" }).format(dt);
}

export function formatDayLabelId(dateIso: string): string {
  const dt = parseIsoDateParts(dateIso);
  if (!dt) return dateIso;
  return new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(dt);
}

export function formatShortDayLabelId(dateIso: string): string {
  const dt = parseIsoDateParts(dateIso);
  if (!dt) return dateIso;
  return new Intl.DateTimeFormat("id-ID", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(dt);
}

export function formatMonthLabelId(monthIso: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthIso.trim());
  if (!match) return monthIso;
  const dt = new Date(Number(match[1]), Number(match[2]) - 1, 1, 12, 0, 0);
  if (Number.isNaN(dt.getTime())) return monthIso;
  return new Intl.DateTimeFormat("id-ID", {
    month: "long",
    year: "numeric",
  }).format(dt);
}

export function shiftDateIso(dateIso: string, deltaDays: number): string {
  const dt = parseIsoDateParts(dateIso);
  if (!dt) return getLocalDateIso();
  dt.setDate(dt.getDate() + deltaDays);
  return getLocalDateIso(dt);
}

export function shiftMonthIso(monthIso: string, deltaMonths: number): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthIso.trim());
  if (!match) return getLocalMonthIso();
  const dt = new Date(Number(match[1]), Number(match[2]) - 1 + deltaMonths, 1, 12, 0, 0);
  return getLocalMonthIso(dt);
}

export function parseFormattedMetricNumber(val: string | number | undefined): number {
  if (val === undefined || val === null || val === "") return 0;
  if (typeof val === "number") return Number.isFinite(val) ? val : 0;
  const digits = String(val).replace(/[^\d]/g, "");
  return digits ? Number(digits) : 0;
}

export interface LajulInsightCard {
  label: string;
  value: string;
  isTotal?: boolean;
}

function extractTrailingAmount(part: string): number {
  const match = part.match(/([\d.,]+)\s*$/);
  if (!match) return 0;
  const digits = match[1].replace(/[^\d]/g, "");
  return digits ? Number(digits) : 0;
}

function formatIdNumber(num: number): string {
  return num.toLocaleString("id-ID");
}

function sumMethodBreakdowns(brands: LajulBrandDoc[]) {
  let cash = 0;
  let transferBca = 0;
  let transferBri = 0;
  let transferTotal = 0;
  let debitBca = 0;
  let debitBri = 0;
  let debitTotal = 0;

  for (const brand of brands) {
    for (const tx of brand.transaksi || []) {
      const metode = tx.metode || "";
      const parts = metode
        .split(/[\n,+|]+/)
        .map((p) => p.trim())
        .filter(Boolean);

      const txHarga = Number(tx.harga) || 0;

      for (const part of parts) {
        const lower = part.toLowerCase();
        const extracted = extractTrailingAmount(part);
        const amount =
          extracted > 0 ? extracted : parts.length === 1 ? txHarga : 0;
        if (!amount) continue;

        const isCash = /\bcash\b|\btunai\b/.test(lower);
        const isDebit = /\bdeb(?:it)?\b|\bedc\b|\bqris\b/.test(lower);
        const isTransfer = /\btf\b|\btransfer\b/.test(lower);

        if (isCash) {
          cash += amount;
        } else if (isDebit) {
          debitTotal += amount;
          if (/\bbca\b/.test(lower)) debitBca += amount;
          else if (/\bbri\b/.test(lower)) debitBri += amount;
        } else if (isTransfer) {
          transferTotal += amount;
          if (/\bbca\b/.test(lower)) transferBca += amount;
          else if (/\bbri\b/.test(lower)) transferBri += amount;
        }
      }
    }
  }

  return {
    cash,
    transferBca,
    transferBri,
    transferTotal,
    debitBca,
    debitBri,
    debitTotal,
  };
}

export function buildLajulInsightCards(
  metrics: LajulMetrics,
  brands: LajulBrandDoc[]
): LajulInsightCard[] {
  const computed = sumMethodBreakdowns(brands);

  const transferBca =
    metrics.transfer_bca ?? formatIdNumber(computed.transferBca);
  const transferBri =
    metrics.transfer_bri ?? formatIdNumber(computed.transferBri);
  const debitBca = metrics.debit_bca ?? formatIdNumber(computed.debitBca);
  const debitBri = metrics.debit_bri ?? formatIdNumber(computed.debitBri);

  return [
    { label: "Unit Terjual", value: String(metrics.unit_terjual ?? 0) },
    { label: "Cash", value: metrics.cash || "0" },
    { label: "Transfer BCA", value: transferBca },
    { label: "Transfer BRI", value: transferBri },
    { label: "Debit BCA", value: debitBca },
    { label: "Debit BRI", value: debitBri },
    { label: "Total Payment", value: metrics.total_payment || "0", isTotal: true },
  ];
}

export function computeMetricsFromBrands(brands: LajulBrandDoc[]): LajulMetrics {
  const computed = sumMethodBreakdowns(brands);
  let unitTerjual = 0;
  let totalPayment = 0;

  for (const brand of brands) {
    for (const tx of brand.transaksi || []) {
      unitTerjual++;
      totalPayment += Number(tx.harga) || 0;
    }
  }

  return {
    unit_terjual: unitTerjual,
    cash: formatIdNumber(computed.cash),
    transfer_bca: formatIdNumber(computed.transferBca),
    transfer_bri: formatIdNumber(computed.transferBri),
    transfer: formatIdNumber(computed.transferTotal),
    debit_bca: formatIdNumber(computed.debitBca),
    debit_bri: formatIdNumber(computed.debitBri),
    debit: formatIdNumber(computed.debitTotal),
    total_payment: formatIdNumber(totalPayment),
  };
}

export function aggregateMonthlyHistory(docs: AllHistoryDoc[]): {
  metrics: LajulMetrics;
  brands: LajulBrandDoc[];
} {
  let unitTerjual = 0;
  let cash = 0;
  let debit = 0;
  let debitBca = 0;
  let debitBri = 0;
  let transfer = 0;
  let transferBca = 0;
  let transferBri = 0;
  let totalPayment = 0;

  let hasDebitBca = false;
  let hasDebitBri = false;
  let hasTransferBca = false;
  let hasTransferBri = false;

  const brandMap = new Map<string, LajulBrandDoc>();
  const computedBanksFromDocs = docs.map((d) => sumMethodBreakdowns(d.brands));

  docs.forEach((docItem, idx) => {
    const m = docItem.metrics;
    const computed = computedBanksFromDocs[idx];

    unitTerjual += Number(m?.unit_terjual) || 0;
    cash += parseFormattedMetricNumber(m?.cash);
    debit += parseFormattedMetricNumber(m?.debit);
    transfer += parseFormattedMetricNumber(m?.transfer);
    totalPayment += parseFormattedMetricNumber(m?.total_payment);

    if (m?.debit_bca !== undefined) {
      hasDebitBca = true;
      debitBca += parseFormattedMetricNumber(m.debit_bca);
    } else {
      debitBca += computed.debitBca;
    }

    if (m?.debit_bri !== undefined) {
      hasDebitBri = true;
      debitBri += parseFormattedMetricNumber(m.debit_bri);
    } else {
      debitBri += computed.debitBri;
    }

    if (m?.transfer_bca !== undefined) {
      hasTransferBca = true;
      transferBca += parseFormattedMetricNumber(m.transfer_bca);
    } else {
      transferBca += computed.transferBca;
    }

    if (m?.transfer_bri !== undefined) {
      hasTransferBri = true;
      transferBri += parseFormattedMetricNumber(m.transfer_bri);
    } else {
      transferBri += computed.transferBri;
    }

    for (const brandDoc of docItem.brands) {
      const key = brandDoc.brand_key.toLowerCase();
      const existing = brandMap.get(key);
      const dayLabel = docItem.tanggal || docItem.date_iso;
      const incomingTx = (brandDoc.transaksi || []).map((tx) => ({
        ...tx,
        komentar: tx.komentar?.trim()
          ? `${dayLabel} · ${tx.komentar}`
          : dayLabel,
      }));

      if (!existing) {
        brandMap.set(key, {
          brand_key: key,
          brand_name: brandDoc.brand_name || key.toUpperCase(),
          tanggal: dayLabel,
          no_sell: brandDoc.no_sell || incomingTx.length === 0,
          total_transaksi: incomingTx.length,
          transaksi: incomingTx,
        });
      } else {
        const mergedTx = [...existing.transaksi, ...incomingTx];
        brandMap.set(key, {
          ...existing,
          no_sell: mergedTx.length === 0,
          total_transaksi: mergedTx.length,
          transaksi: mergedTx,
        });
      }
    }
  });

  // Re-number aggregated transactions sequentially per brand
  const aggregatedBrands = sortLajulBrands(
    Array.from(brandMap.values()).map((b) => ({
      ...b,
      transaksi: b.transaksi.map((tx, idx) => ({ ...tx, no: idx + 1 })),
    }))
  );

  return {
    metrics: {
      unit_terjual: unitTerjual,
      cash: formatIdNumber(cash),
      debit: formatIdNumber(debit),
      transfer: formatIdNumber(transfer),
      total_payment: formatIdNumber(totalPayment),
      ...(hasDebitBca || debitBca > 0 ? { debit_bca: formatIdNumber(debitBca) } : {}),
      ...(hasDebitBri || debitBri > 0 ? { debit_bri: formatIdNumber(debitBri) } : {}),
      ...(hasTransferBca || transferBca > 0
        ? { transfer_bca: formatIdNumber(transferBca) }
        : {}),
      ...(hasTransferBri || transferBri > 0
        ? { transfer_bri: formatIdNumber(transferBri) }
        : {}),
    },
    brands: aggregatedBrands,
  };
}
