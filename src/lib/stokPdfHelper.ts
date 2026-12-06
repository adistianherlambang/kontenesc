import { jsPDF } from "jspdf";
import { StokItem, StokSummary } from "@/lib/firebase";
import { BRAND_CONFIGS, BRAND_LIST } from "@/lib/brandLogos";
import { isAccItem } from "@/lib/stokHelpers";

export interface StokPdfOptions {
  items: StokItem[];
  summary?: StokSummary | null;
  tanggal?: string;
  selectedBrands?: string[]; // empty or undefined = all brands; "acc" selects Aksesoris
  includeWarna?: boolean;
  includeAcc?: boolean;
}

export interface GeneratedStokPdf {
  doc: jsPDF;
  blob: Blob;
  filename: string;
  pageCount: number;
}

export interface StokBrandSection {
  key: string;
  label: string;
  isAcc: boolean;
  totalUnits: number;
  items: StokItem[];
}

export const ORDERED_STOK_BRAND_KEYS = [
  "samsung",
  "apple",
  "xiaomi",
  "vivo",
  "oppo",
  "infinix",
  "realme",
  "tecno",
  "nokia",
] as const;

export function toTitleCase(value: string): string {
  return value
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");
}

export function sortByTipeNatural(list: StokItem[]): StokItem[] {
  return [...list].sort((a, b) =>
    (a.tipe || "").localeCompare(b.tipe || "", undefined, {
      numeric: true,
      sensitivity: "base",
    })
  );
}

function getBrandOrderIndex(key: string): number {
  const lower = key.toLowerCase();
  const idx = ORDERED_STOK_BRAND_KEYS.indexOf(
    lower as (typeof ORDERED_STOK_BRAND_KEYS)[number]
  );
  if (idx !== -1) return idx;
  const brandListIdx = BRAND_LIST.findIndex((b) => b.slug === lower);
  return brandListIdx !== -1 ? 50 + brandListIdx : 99;
}

function normalizeBrandDisplay(rawBrand: string): { key: string; label: string } {
  const trimmed = (rawBrand || "").trim();
  if (!trimmed) return { key: "lainnya", label: "Lainnya" };
  const lower = trimmed.toLowerCase();
  const cfg = BRAND_CONFIGS[lower];
  if (cfg) return { key: cfg.slug, label: cfg.name };
  return { key: lower, label: toTitleCase(trimmed) };
}

function groupItemsByBrand(items: StokItem[], isAcc: boolean): StokBrandSection[] {
  const map = new Map<string, StokBrandSection>();

  for (const item of items) {
    if ((item.total_stok || 0) <= 0) continue;
    if (isAccItem(item) !== isAcc) continue;

    const { key, label } = normalizeBrandDisplay(item.brand);
    const existing = map.get(key);
    if (existing) {
      existing.items.push(item);
      existing.totalUnits += item.total_stok || 0;
    } else {
      map.set(key, {
        key,
        label,
        isAcc,
        totalUnits: item.total_stok || 0,
        items: [item],
      });
    }
  }

  return Array.from(map.values())
    .map((sec) => ({
      ...sec,
      items: sortByTipeNatural(sec.items),
    }))
    .sort((a, b) => {
      const diff = getBrandOrderIndex(a.key) - getBrandOrderIndex(b.key);
      if (diff !== 0) return diff;
      return a.label.localeCompare(b.label, "id", { sensitivity: "base" });
    });
}

function formatAsOfDate(tanggal?: string): string {
  if (!tanggal) return "";
  const cleaned = tanggal
    .trim()
    .replace(/^Update\s*:?\s*/i, "")
    .replace(/^Per\s+/i, "")
    .trim();
  return cleaned ? `Per ${cleaned}` : "";
}

type TableRenderRow =
  | {
      kind: "item";
      no: number;
      tipeLines: string[];
      qty: number;
      height: number;
      nextColorHeight: number;
    }
  | {
      kind: "color";
      label: string;
      qty: number;
      height: number;
    };

export function buildStokPdf({
  items,
  tanggal,
  selectedBrands = [],
  includeWarna = true,
  includeAcc = true,
}: StokPdfOptions): GeneratedStokPdf {
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "pt",
    format: "a4",
  });

  const PAGE_W = doc.internal.pageSize.getWidth(); // ~595pt
  const PAGE_H = doc.internal.pageSize.getHeight(); // ~842pt
  const MARGIN_X = 38;
  const MARGIN_TOP = 36;
  const MARGIN_BOTTOM = 36;
  const CONTENT_W = PAGE_W - MARGIN_X * 2; // ~519pt

  const COL_NO = 34;
  const COL_STOK = 52;
  const COL_RINCIAN = CONTENT_W - COL_NO - COL_STOK;

  const X_NO_CENTER = MARGIN_X + COL_NO / 2;
  const X_RINCIAN = MARGIN_X + COL_NO + 6;
  const X_COLOR = X_RINCIAN + 14;
  const X_STOK_RIGHT = MARGIN_X + CONTENT_W - 8;

  const ACCENT_BLUE: [number, number, number] = [40, 134, 229]; // #2886E5

  const selectedKeySet = new Set(
    selectedBrands.map((k) => k.trim().toLowerCase()).filter(Boolean)
  );

  const allHpSections = groupItemsByBrand(items, false);
  const allAccSections = groupItemsByBrand(items, true);

  const totalSelectableBrands =
    allHpSections.length + (allAccSections.length > 0 ? 1 : 0);
  const isAllSelected =
    selectedKeySet.size === 0 ||
    (totalSelectableBrands > 0 &&
      allHpSections.every((b) => selectedKeySet.has(b.key)) &&
      (allAccSections.length === 0 || selectedKeySet.has("acc")));

  const hpSections = isAllSelected
    ? allHpSections
    : allHpSections.filter((b) => selectedKeySet.has(b.key));

  const showAccSections = isAllSelected
    ? includeAcc && allAccSections.length > 0
    : selectedKeySet.has("acc") && allAccSections.length > 0;

  const accSections = showAccSections ? allAccSections : [];
  const allRenderSections = [...hpSections, ...accSections];

  const isOnlyAcc = hpSections.length === 0 && accSections.length > 0;

  let pdfTitle = "Laporan Persediaan Barang";
  if (!isAllSelected) {
    const labelParts = hpSections.map((s) => s.label);
    if (accSections.length > 0) {
      labelParts.push("Aksesoris");
    }
    if (labelParts.length > 0) {
      pdfTitle = `Laporan Persediaan ${labelParts.join(", ")}`;
    }
  }

  let y = MARGIN_TOP;

  // Title & Date
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.setTextColor(24, 24, 27);
  const titleLines = doc.splitTextToSize(pdfTitle, CONTENT_W) as string[];
  for (const line of titleLines) {
    doc.text(line, MARGIN_X, y + 13);
    y += 19;
  }

  const dateText = formatAsOfDate(tanggal);
  if (dateText) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(113, 113, 122);
    doc.text(dateText, MARGIN_X, y + 7);
    y += 18;
  } else {
    y += 6;
  }

  // Summary Banner + Brand Cards
  const summaryCards = isOnlyAcc ? accSections : hpSections;
  const totalBannerUnits = summaryCards.reduce(
    (sum, sec) => sum + sec.totalUnits,
    0
  );
  const bannerLabel = isOnlyAcc ? "TOTAL UNIT AKSESORIS" : "TOTAL UNIT GUDANG";

  const BANNER_H = 34;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(...ACCENT_BLUE);
  doc.setLineWidth(0.9);
  doc.roundedRect(MARGIN_X, y, CONTENT_W, BANNER_H, 4.5, 4.5, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(...ACCENT_BLUE);
  doc.text(bannerLabel, MARGIN_X + 12, y + 20.5);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.setTextColor(...ACCENT_BLUE);
  doc.text(
    `${totalBannerUnits.toLocaleString("id-ID")} Unit`,
    MARGIN_X + CONTENT_W - 12,
    y + 21.5,
    { align: "right" }
  );

  y += BANNER_H + 10;

  if (summaryCards.length > 0) {
    const maxPerRow = summaryCards.length <= 9 ? summaryCards.length : 8;
    const cardGap = 5.5;
    const cardH = 38;

    for (let i = 0; i < summaryCards.length; i += maxPerRow) {
      const rowCards = summaryCards.slice(i, i + maxPerRow);
      const cardW =
        (CONTENT_W - cardGap * (rowCards.length - 1)) / rowCards.length;

      rowCards.forEach((sec, idx) => {
        const cx = MARGIN_X + idx * (cardW + cardGap);
        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(228, 228, 231);
        doc.setLineWidth(0.75);
        doc.roundedRect(cx, y, cardW, cardH, 4, 4, "FD");

        doc.setFont("helvetica", "normal");
        doc.setFontSize(7.5);
        doc.setTextColor(82, 82, 91);
        doc.text(sec.label, cx + cardW / 2, y + 14.5, { align: "center" });

        doc.setFont("helvetica", "bold");
        doc.setFontSize(11);
        doc.setTextColor(24, 24, 27);
        doc.text(sec.totalUnits.toLocaleString("id-ID"), cx + cardW / 2, y + 29, {
          align: "center",
        });
      });

      y += cardH + 8;
    }

    y += 4;
  }

  const SECTION_BAR_H = 22;
  const HEADER_H = 22;

  const drawBrandBar = (title: string, barY: number) => {
    doc.setFillColor(...ACCENT_BLUE);
    doc.roundedRect(MARGIN_X, barY, CONTENT_W, SECTION_BAR_H, 4, 4, "F");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(255, 255, 255);
    doc.text(title, MARGIN_X + 10, barY + 14.2);
  };

  const drawTableHeader = (headerY: number) => {
    doc.setFillColor(255, 255, 255);
    doc.rect(MARGIN_X, headerY, CONTENT_W, HEADER_H, "F");

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.2);
    doc.setTextColor(82, 82, 91);
    const textY = headerY + 14.5;
    doc.text("No", X_NO_CENTER, textY, { align: "center" });
    doc.text("Rincian", X_RINCIAN, textY);
    doc.text("Stok", X_STOK_RIGHT, textY, { align: "right" });

    doc.setDrawColor(228, 228, 231);
    doc.setLineWidth(0.75);
    doc.line(MARGIN_X, headerY + HEADER_H, MARGIN_X + CONTENT_W, headerY + HEADER_H);
  };

  const drawDottedDivider = (lineY: number) => {
    doc.setDrawColor(228, 228, 231);
    doc.setLineWidth(0.5);
    doc.setLineDashPattern([1.4, 1.4], 0);
    doc.line(MARGIN_X, lineY, MARGIN_X + CONTENT_W, lineY);
    doc.setLineDashPattern([], 0);
  };

  const buildSectionRows = (sec: StokBrandSection): TableRenderRow[] => {
    const rows: TableRenderRow[] = [];

    sec.items.forEach((item, idx) => {
      const tipeText = (item.tipe || "-").trim();
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.5);
      const tipeLines = doc.splitTextToSize(
        tipeText,
        COL_RINCIAN - 16
      ) as string[];
      const itemH = Math.max(20, tipeLines.length * 10.5 + 10);

      const activeColors = includeWarna
        ? [...(item.rincian_warna || [])]
            .filter((w) => (w.qty || 0) > 0 && w.warna?.trim())
            .sort((a, b) =>
              a.warna.localeCompare(b.warna, undefined, {
                numeric: true,
                sensitivity: "base",
              })
            )
        : [];

      const colorRows: TableRenderRow[] = activeColors.map((w) => ({
        kind: "color",
        label: toTitleCase(w.warna),
        qty: w.qty,
        height: 16.5,
      }));

      rows.push({
        kind: "item",
        no: idx + 1,
        tipeLines,
        qty: item.total_stok || 0,
        height: itemH,
        nextColorHeight: colorRows.length > 0 ? colorRows[0].height : 0,
      });

      rows.push(...colorRows);
    });

    return rows;
  };

  const drawRow = (row: TableRenderRow, rowY: number) => {
    if (row.kind === "item") {
      doc.setFillColor(251, 251, 251);
      doc.rect(MARGIN_X, rowY, CONTENT_W, row.height, "F");

      const firstLineBaseline = rowY + 13.5;

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.2);
      doc.setTextColor(82, 82, 91);
      doc.text(String(row.no), X_NO_CENTER, firstLineBaseline, {
        align: "center",
      });

      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.5);
      doc.setTextColor(24, 24, 27);
      let lineY = firstLineBaseline;
      for (const line of row.tipeLines) {
        doc.text(line, X_RINCIAN, lineY);
        lineY += 10.5;
      }

      doc.text(
        row.qty.toLocaleString("id-ID"),
        X_STOK_RIGHT,
        firstLineBaseline,
        { align: "right" }
      );

      drawDottedDivider(rowY + row.height);
    } else {
      doc.setFillColor(255, 255, 255);
      doc.rect(MARGIN_X, rowY, CONTENT_W, row.height, "F");

      const textBaseline = rowY + 11.2;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(113, 113, 122);
      doc.text(row.label, X_COLOR, textBaseline);
      doc.text(row.qty.toLocaleString("id-ID"), X_STOK_RIGHT, textBaseline, {
        align: "right",
      });

      drawDottedDivider(rowY + row.height);
    }
  };

  if (allRenderSections.length === 0) {
    doc.setFont("helvetica", "italic");
    doc.setFontSize(9.5);
    doc.setTextColor(113, 113, 122);
    doc.text("Tidak ada data persediaan untuk filter yang dipilih.", MARGIN_X, y + 16);
  }

  for (const sec of allRenderSections) {
    const rows = buildSectionRows(sec);
    if (rows.length === 0) continue;

    const firstRow = rows[0];
    const minFirstHeight =
      SECTION_BAR_H +
      4 +
      HEADER_H +
      firstRow.height +
      (firstRow.kind === "item" ? firstRow.nextColorHeight : 0);

    if (y > MARGIN_TOP && y + minFirstHeight > PAGE_H - MARGIN_BOTTOM) {
      doc.addPage();
      y = MARGIN_TOP;
    }

    const sectionTitle = sec.isAcc ? `Aksesoris - ${sec.label}` : sec.label;
    drawBrandBar(sectionTitle, y);
    y += SECTION_BAR_H + 4;

    drawTableHeader(y);
    y += HEADER_H;

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const neededHeight =
        row.kind === "item" ? row.height + row.nextColorHeight : row.height;

      if (y + neededHeight > PAGE_H - MARGIN_BOTTOM) {
        doc.addPage();
        y = MARGIN_TOP;
        drawTableHeader(y);
        y += HEADER_H;
      }

      drawRow(row, y);
      y += row.height;
    }

    y += 14;
  }

  const filename = "stok.pdf";
  const blob = doc.output("blob");
  const pageCount = doc.getNumberOfPages();

  return { doc, blob, filename, pageCount };
}
