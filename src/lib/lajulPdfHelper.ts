import { jsPDF } from "jspdf";
import { LajulBrandDoc, LajulMetrics, LajulTransaksi } from "@/lib/firebase";

const ORDERED_BRAND_KEYS = [
  "samsung",
  "xiaomi",
  "vivo",
  "oppo",
  "infinix",
  "realme",
  "tecno",
  "nokia",
  "acc",
];

export interface LajulPdfOptions {
  brands: LajulBrandDoc[];
  metrics?: LajulMetrics;
  tanggal?: string;
  selectedBrand?: string;
  includeNoSell?: boolean;
  includeKomentar?: boolean;
}

export interface GeneratedLajulPdf {
  doc: jsPDF;
  blob: Blob;
  filename: string;
  pageCount: number;
}

interface BadgeStyle {
  fill: [number, number, number];
  border: [number, number, number];
  text: [number, number, number];
}

function getBadgeStyle(label: string): BadgeStyle {
  const lower = label.toLowerCase();
  if (lower.includes("cash") || lower.includes("tunai")) {
    return {
      fill: [254, 252, 232], // #FEFCE8
      border: [253, 224, 71], // #FDE047
      text: [161, 98, 7], // #A16207
    };
  }
  if (lower.includes("debit") || lower.includes("edc") || lower.includes("qris")) {
    return {
      fill: [239, 246, 255], // #EFF6FF
      border: [147, 197, 253], // #93C5FD
      text: [29, 78, 216], // #1D4ED8
    };
  }
  // Transfer (Tf BCA, Tf BRI, etc.)
  return {
    fill: [236, 253, 245], // #ECFDF5
    border: [110, 231, 183], // #6EE7B7
    text: [4, 120, 87], // #047857
  };
}

function parsePaymentBadges(metode: string | undefined): string[] {
  if (!metode) return [];
  return metode
    .split(/[\n,+|]+/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function formatTotalNumber(val: number | string | undefined): string {
  if (val === undefined || val === null || val === "") return "-";
  const num = Number(val);
  if (isNaN(num)) return String(val);
  return num.toLocaleString("id-ID");
}

function sortBrands(brands: LajulBrandDoc[]): LajulBrandDoc[] {
  return [...brands].sort((a, b) => {
    const idxA = ORDERED_BRAND_KEYS.indexOf(a.brand_key.toLowerCase());
    const idxB = ORDERED_BRAND_KEYS.indexOf(b.brand_key.toLowerCase());
    return (idxA === -1 ? 99 : idxA) - (idxB === -1 ? 99 : idxB);
  });
}

export function buildLajulPdf({
  brands,
  metrics,
  tanggal,
  selectedBrand = "all",
  includeNoSell = true,
  includeKomentar = true,
}: LajulPdfOptions): GeneratedLajulPdf {
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "pt",
    format: "a4",
  });

  const PAGE_W = doc.internal.pageSize.getWidth(); // ~595pt
  const PAGE_H = doc.internal.pageSize.getHeight(); // ~842pt
  const MARGIN_X = 38;
  const MARGIN_TOP = 38;
  const MARGIN_BOTTOM = 36;
  const CONTENT_W = PAGE_W - MARGIN_X * 2; // ~519pt

  // Columns sum to CONTENT_W (519pt)
  const COL_NO = 34;
  const COL_RINCIAN = CONTENT_W - 34 - 50 - 115 - 64; // 256pt
  const COL_USER = 50;
  const COL_METODE = 115;

  const X_NO_CENTER = MARGIN_X + COL_NO / 2;
  const X_RINCIAN = MARGIN_X + COL_NO + 8;
  const X_USER = MARGIN_X + COL_NO + COL_RINCIAN + 6;
  const X_METODE = MARGIN_X + COL_NO + COL_RINCIAN + COL_USER + 6;
  const X_TOTAL_RIGHT = MARGIN_X + CONTENT_W - 10;

  let y = MARGIN_TOP;

  const isAllBrands = selectedBrand === "all";
  const singleTarget = isAllBrands
    ? undefined
    : brands.find((b) => b.brand_key === selectedBrand);

  // Title & Date
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.setTextColor(24, 24, 27);
  doc.text(
    singleTarget ? `Penjualan ${singleTarget.brand_name}` : "Total Penjualan",
    MARGIN_X,
    y + 13
  );
  y += 20;

  if (tanggal) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(113, 113, 122);
    doc.text(tanggal, MARGIN_X, y + 7);
    y += 16;
  } else {
    y += 4;
  }

  // Summary Metric Cards (full metrics when all brands, or brand subtotal when single brand)
  if (isAllBrands && metrics) {
    const hasSplitTransfer =
      metrics.transfer_bca !== undefined || metrics.transfer_bri !== undefined;

    const cards = hasSplitTransfer
      ? [
          { label: "Unit Terjual", value: String(metrics.unit_terjual ?? 0) },
          { label: "Cash", value: metrics.cash || "0" },
          { label: "Transfer BCA", value: metrics.transfer_bca || "0" },
          { label: "Transfer BRI", value: metrics.transfer_bri || "0" },
          { label: "Debit", value: metrics.debit || "0" },
          { label: "Total Payment", value: metrics.total_payment || "0" },
        ]
      : [
          { label: "Unit Terjual", value: String(metrics.unit_terjual ?? 0) },
          { label: "Cash", value: metrics.cash || "0" },
          { label: "Transfer", value: metrics.transfer || "0" },
          { label: "Debit", value: metrics.debit || "0" },
          { label: "Total Payment", value: metrics.total_payment || "0" },
        ];

    const gap = 6;
    const cardW = (CONTENT_W - gap * (cards.length - 1)) / cards.length;
    const cardH = 38;

    cards.forEach((card, idx) => {
      const cx = MARGIN_X + idx * (cardW + gap);
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(228, 228, 231);
      doc.setLineWidth(0.75);
      doc.roundedRect(cx, y, cardW, cardH, 5, 5, "FD");

      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(113, 113, 122);
      doc.text(card.label, cx + 8, y + 14);

      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(24, 24, 27);
      doc.text(card.value, cx + 8, y + 29);
    });

    y += cardH + 16;
  } else if (singleTarget) {
    const txList = singleTarget.transaksi || [];
    const totalHarga = txList.reduce(
      (sum, tx) => sum + (Number(tx.harga) || 0),
      0
    );
    const cards = [
      { label: "Unit Terjual", value: String(txList.length) },
      { label: "Total Payment", value: formatTotalNumber(totalHarga) },
    ];
    const gap = 6;
    const cardW = 120;
    const cardH = 38;

    cards.forEach((card, idx) => {
      const cx = MARGIN_X + idx * (cardW + gap);
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(228, 228, 231);
      doc.setLineWidth(0.75);
      doc.roundedRect(cx, y, cardW, cardH, 5, 5, "FD");

      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(113, 113, 122);
      doc.text(card.label, cx + 8, y + 14);

      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(24, 24, 27);
      doc.text(card.value, cx + 8, y + 29);
    });

    y += cardH + 16;
  }

  const HEADER_H = 22;
  const TITLE_H = 16;
  const NO_SELL_H = 26;
  const BADGE_H = 13.5;
  const BADGE_GAP = 3;

  interface MeasuredRow {
    tx: LajulTransaksi;
    idx: number;
    rincianLines: string[];
    ketLines: string[];
    badges: string[];
    height: number;
  }

  const measureRow = (tx: LajulTransaksi, idx: number): MeasuredRow => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    const rincianText = (tx.rincian || "-").trim();
    const rincianLines = doc.splitTextToSize(
      rincianText,
      COL_RINCIAN - 16
    ) as string[];

    let ketLines: string[] = [];
    const ket = tx.komentar?.trim();
    if (includeKomentar && ket) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      ketLines = doc.splitTextToSize(
        `Ket: ${ket}`,
        COL_RINCIAN - 16
      ) as string[];
    }

    const badges = parsePaymentBadges(tx.metode);
    const textH =
      rincianLines.length * 10.5 +
      (ketLines.length > 0 ? 2 + ketLines.length * 9.5 : 0);
    const badgesH =
      badges.length > 0
        ? badges.length * BADGE_H + (badges.length - 1) * BADGE_GAP
        : 12;
    const height = Math.max(24, Math.max(textH, badgesH) + 12);

    return { tx, idx, rincianLines, ketLines, badges, height };
  };

  const drawTableHeader = (startY: number) => {
    doc.setFillColor(250, 250, 250);
    doc.roundedRect(MARGIN_X, startY, CONTENT_W, HEADER_H, 5, 5, "F");
    // Square off bottom corners of the header band
    doc.rect(MARGIN_X, startY + HEADER_H - 5, CONTENT_W, 5, "F");

    doc.setDrawColor(228, 228, 231);
    doc.setLineWidth(0.75);
    doc.line(MARGIN_X, startY + HEADER_H, MARGIN_X + CONTENT_W, startY + HEADER_H);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(113, 113, 122);
    const textY = startY + 14;
    doc.text("No", X_NO_CENTER, textY, { align: "center" });
    doc.text("Rincian", X_RINCIAN, textY);
    doc.text("User", X_USER, textY);
    doc.text("Metode", X_METODE, textY);
    doc.text("Total", X_TOTAL_RIGHT, textY, { align: "right" });
  };

  const drawDataRow = (row: MeasuredRow, rowY: number, isFirstInSlice: boolean) => {
    if (!isFirstInSlice) {
      doc.setDrawColor(241, 245, 249);
      doc.setLineWidth(0.6);
      doc.line(MARGIN_X + 1, rowY, MARGIN_X + CONTENT_W - 1, rowY);
    }

    const midY = rowY + row.height / 2;

    // No
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(82, 82, 91);
    doc.text(String(row.tx.no ?? row.idx + 1), X_NO_CENTER, midY + 3, {
      align: "center",
    });

    // Rincian + Ket
    const textBlockH =
      row.rincianLines.length * 10.5 +
      (row.ketLines.length > 0 ? 2 + row.ketLines.length * 9.5 : 0);
    let cursorY = midY - textBlockH / 2 + 8.5;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(24, 24, 27);
    for (const line of row.rincianLines) {
      doc.text(line, X_RINCIAN, cursorY);
      cursorY += 10.5;
    }

    if (row.ketLines.length > 0) {
      cursorY += 2;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(113, 113, 122);
      for (const line of row.ketLines) {
        doc.text(line, X_RINCIAN, cursorY);
        cursorY += 9.5;
      }
    }

    // User
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(82, 82, 91);
    doc.text((row.tx.user || "-").trim(), X_USER, midY + 3);

    // Metode pills
    if (row.badges.length > 0) {
      const totalBadgesH =
        row.badges.length * BADGE_H + (row.badges.length - 1) * BADGE_GAP;
      let badgeY = midY - totalBadgesH / 2;

      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.5);

      for (const badge of row.badges) {
        const style = getBadgeStyle(badge);
        const textW = doc.getTextWidth(badge);
        const badgeW = Math.min(COL_METODE - 12, textW + 11);

        doc.setFillColor(...style.fill);
        doc.setDrawColor(...style.border);
        doc.setLineWidth(0.65);
        doc.roundedRect(X_METODE, badgeY, badgeW, BADGE_H, 3, 3, "FD");

        doc.setTextColor(...style.text);
        doc.text(badge, X_METODE + 5.5, badgeY + 9.3);
        badgeY += BADGE_H + BADGE_GAP;
      }
    } else {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      doc.setTextColor(113, 113, 122);
      doc.text("-", X_METODE, midY + 3);
    }

    // Total
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(24, 24, 27);
    doc.text(formatTotalNumber(row.tx.harga), X_TOTAL_RIGHT, midY + 3, {
      align: "right",
    });
  };

  const orderedBrands = sortBrands(brands).filter((b) => {
    if (!isAllBrands) return b.brand_key === selectedBrand;
    if (includeNoSell) return true;
    return !b.no_sell && (b.transaksi?.length || 0) > 0;
  });

  const maxPageBodyH = PAGE_H - MARGIN_TOP - MARGIN_BOTTOM;

  for (const brandDoc of orderedBrands) {
    const txList = brandDoc.transaksi || [];
    const isNoSell = brandDoc.no_sell || txList.length === 0;
    const measuredRows = isNoSell
      ? []
      : txList.map((tx, idx) => measureRow(tx, idx));

    const rowsTotalH = isNoSell
      ? NO_SELL_H
      : measuredRows.reduce((sum, r) => sum + r.height, 0);
    const fullBlockH = TITLE_H + HEADER_H + rowsTotalH;
    const firstSliceMinH =
      TITLE_H + HEADER_H + (isNoSell ? NO_SELL_H : measuredRows[0].height);

    // Move whole brand block to next page if it doesn't fit cleanly on remaining space
    if (
      y > MARGIN_TOP &&
      ((fullBlockH <= maxPageBodyH && y + fullBlockH > PAGE_H - MARGIN_BOTTOM) ||
        y + firstSliceMinH > PAGE_H - MARGIN_BOTTOM)
    ) {
      doc.addPage();
      y = MARGIN_TOP;
    }

    // Brand section title
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(24, 24, 27);
    doc.text(brandDoc.brand_name, MARGIN_X, y + 10);
    y += TITLE_H;

    if (isNoSell) {
      const boxY = y;
      const boxH = HEADER_H + NO_SELL_H;
      drawTableHeader(boxY);

      doc.setFont("helvetica", "italic");
      doc.setFontSize(8.5);
      doc.setTextColor(63, 63, 70);
      doc.text(
        "No Sell",
        MARGIN_X + CONTENT_W / 2,
        boxY + HEADER_H + NO_SELL_H / 2 + 3,
        { align: "center" }
      );

      doc.setDrawColor(228, 228, 231);
      doc.setLineWidth(0.75);
      doc.roundedRect(MARGIN_X, boxY, CONTENT_W, boxH, 5, 5, "S");
      y += boxH + 12;
      continue;
    }

    // Paginate rows across pages if a brand has many transactions
    let rowIdx = 0;
    while (rowIdx < measuredRows.length) {
      const boxY = y;
      drawTableHeader(boxY);
      let curY = boxY + HEADER_H;
      let countInSlice = 0;

      while (rowIdx < measuredRows.length) {
        const row = measuredRows[rowIdx];
        if (
          countInSlice > 0 &&
          curY + row.height > PAGE_H - MARGIN_BOTTOM
        ) {
          break;
        }
        drawDataRow(row, curY, countInSlice === 0);
        curY += row.height;
        rowIdx++;
        countInSlice++;
      }

      const boxH = curY - boxY;
      doc.setDrawColor(228, 228, 231);
      doc.setLineWidth(0.75);
      doc.roundedRect(MARGIN_X, boxY, CONTENT_W, boxH, 5, 5, "S");

      y = curY + 12;

      if (rowIdx < measuredRows.length) {
        doc.addPage();
        y = MARGIN_TOP;
      }
    }
  }

  const filename = "lajul.pdf";
  const blob = doc.output("blob");
  const pageCount = doc.getNumberOfPages();

  return { doc, blob, filename, pageCount };
}
