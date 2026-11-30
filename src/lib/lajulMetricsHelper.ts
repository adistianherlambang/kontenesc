import { LajulBrandDoc, LajulMetrics } from "@/lib/firebase";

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

function sumBankBreakdowns(brands: LajulBrandDoc[]) {
  let transferBca = 0;
  let transferBri = 0;
  let debitBca = 0;
  let debitBri = 0;

  for (const brand of brands) {
    for (const tx of brand.transaksi || []) {
      const metode = tx.metode || "";
      const parts = metode
        .split(/[\n,+|]+/)
        .map((p) => p.trim())
        .filter(Boolean);

      for (const part of parts) {
        const lower = part.toLowerCase();
        const amount = extractTrailingAmount(part);
        if (!amount) continue;

        const isDebit = /\bdeb(?:it)?\b|\bedc\b|\bqris\b/.test(lower);
        const isTransfer = /\btf\b|\btransfer\b/.test(lower);

        if (isDebit) {
          if (/\bbca\b/.test(lower)) debitBca += amount;
          else if (/\bbri\b/.test(lower)) debitBri += amount;
        } else if (isTransfer) {
          if (/\bbca\b/.test(lower)) transferBca += amount;
          else if (/\bbri\b/.test(lower)) transferBri += amount;
        }
      }
    }
  }

  return { transferBca, transferBri, debitBca, debitBri };
}

export function buildLajulInsightCards(
  metrics: LajulMetrics,
  brands: LajulBrandDoc[]
): LajulInsightCard[] {
  const computed = sumBankBreakdowns(brands);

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
