import { HargaBrandGroup, HargaDbItem, HargaTierId } from "@/lib/firebase";
import { BRAND_CONFIGS } from "@/lib/brandLogos";

export type PosterThemeId = "blue" | "light" | "dark";

export interface HargaPosterOptions {
  tier: HargaTierId;
  brands: HargaBrandGroup[];
  updatedLabel?: string;
  theme?: PosterThemeId;
  deductCashback?: boolean;
  fullRupiah?: boolean;
  selectedBrands?: string[];
}

interface ThemePalette {
  canvasBg: string;
  headerGradStart: string;
  headerGradEnd: string;
  headerText: string;
  headerSubtext: string;
  headerBadgeBg: string;
  headerBadgeText: string;
  cardBg: string;
  cardBorder: string;
  rowAltBg: string;
  rowDivider: string;
  textPrimary: string;
  textMuted: string;
  ramBg: string;
  ramText: string;
  cbBg: string;
  cbText: string;
  strikeText: string;
  footerBg: string;
  footerBorder: string;
  footerText: string;
}

const THEMES: Record<PosterThemeId, ThemePalette> = {
  blue: {
    canvasBg: "#F1F5F9",
    headerGradStart: "#0F172A",
    headerGradEnd: "#1F6FB6",
    headerText: "#FFFFFF",
    headerSubtext: "#CBD5E1",
    headerBadgeBg: "rgba(255, 255, 255, 0.14)",
    headerBadgeText: "#F8FAFC",
    cardBg: "#FFFFFF",
    cardBorder: "#CBD5E1",
    rowAltBg: "#F8FAFC",
    rowDivider: "#E2E8F0",
    textPrimary: "#0F172A",
    textMuted: "#64748B",
    ramBg: "#EFF6FF",
    ramText: "#1D4ED8",
    cbBg: "#DCFCE7",
    cbText: "#15803D",
    strikeText: "#94A3B8",
    footerBg: "#0F172A",
    footerBorder: "#1E293B",
    footerText: "#E2E8F0",
  },
  light: {
    canvasBg: "#F5F5F4",
    headerGradStart: "#18181B",
    headerGradEnd: "#27272A",
    headerText: "#FFFFFF",
    headerSubtext: "#D4D4D8",
    headerBadgeBg: "rgba(255, 255, 255, 0.12)",
    headerBadgeText: "#FAFAFA",
    cardBg: "#FFFFFF",
    cardBorder: "#E4E4E7",
    rowAltBg: "#FAFAFA",
    rowDivider: "#F4F4F5",
    textPrimary: "#18181B",
    textMuted: "#71717A",
    ramBg: "#F4F4F5",
    ramText: "#27272A",
    cbBg: "#ECFDF3",
    cbText: "#15803D",
    strikeText: "#A1A1AA",
    footerBg: "#FFFFFF",
    footerBorder: "#E4E4E7",
    footerText: "#3F3F46",
  },
  dark: {
    canvasBg: "#090D16",
    headerGradStart: "#0F172A",
    headerGradEnd: "#1E3A8A",
    headerText: "#F8FAFC",
    headerSubtext: "#94A3B8",
    headerBadgeBg: "rgba(56, 189, 248, 0.16)",
    headerBadgeText: "#BAE6FD",
    cardBg: "#111827",
    cardBorder: "#1F2937",
    rowAltBg: "#161F30",
    rowDivider: "#1F2937",
    textPrimary: "#F8FAFC",
    textMuted: "#94A3B8",
    ramBg: "#1E293B",
    ramText: "#93C5FD",
    cbBg: "rgba(34, 197, 94, 0.18)",
    cbText: "#4ADE80",
    strikeText: "#64748B",
    footerBg: "#0F172A",
    footerBorder: "#1E293B",
    footerText: "#CBD5E1",
  },
};

const FONT_FAMILY =
  '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number | [number, number, number, number]
) {
  const [tl, tr, br, bl] =
    typeof r === "number" ? [r, r, r, r] : r;
  ctx.beginPath();
  ctx.moveTo(x + tl, y);
  ctx.lineTo(x + w - tr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + tr);
  ctx.lineTo(x + w, y + h - br);
  ctx.quadraticCurveTo(x + w, y + h, x + w - br, y + h);
  ctx.lineTo(x + bl, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - bl);
  ctx.lineTo(x, y + tl);
  ctx.quadraticCurveTo(x, y, x + tl, y);
  ctx.closePath();
}

function formatPriceText(val: number, fullRupiah: boolean): string {
  if (!val || Number.isNaN(val)) return "-";
  if (fullRupiah) {
    const full = val > 0 && val < 100000 ? val * 1000 : val;
    return full.toLocaleString("id-ID");
  }
  return val.toLocaleString("id-ID");
}

function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}…`;
}

function getBrandHeaderColors(merk: string): { bg: string; fg: string } {
  const slug = merk.trim().toLowerCase();
  const cfg = BRAND_CONFIGS[slug];
  if (!cfg) return { bg: "#1F6FB6", fg: "#FFFFFF" };
  if (slug === "infinix") {
    return { bg: "#15803D", fg: "#FFFFFF" };
  }
  return { bg: cfg.bgColor, fg: cfg.logoColor };
}

interface PlacedBrandCard {
  brand: HargaBrandGroup;
  height: number;
}

const CARD_HEADER_H = 44;
const COL_SUBHEADER_H = 26;
const ROW_H = 30;
const ROW_SUBTITLE_EXTRA = 12;
const CARD_BOTTOM_PAD = 8;

function measureBrandCardHeight(brand: HargaBrandGroup): number {
  let rowsH = 0;
  for (const item of brand.detail) {
    rowsH += ROW_H + (item.nama && item.tipe ? ROW_SUBTITLE_EXTRA : 0);
  }
  return CARD_HEADER_H + COL_SUBHEADER_H + Math.max(ROW_H, rowsH) + CARD_BOTTOM_PAD;
}

function distributeIntoColumns(
  brands: HargaBrandGroup[],
  numCols: number
): PlacedBrandCard[][] {
  const cols: PlacedBrandCard[][] = Array.from({ length: numCols }, () => []);
  const colHeights = new Array<number>(numCols).fill(0);

  // Pin first row (`SAMSUNG`, `XIAOMI`, `OPPO`) across columns 0..2 when present
  // to mirror the familiar HP KONTER 2026.doc top layout, then balance shortest column.
  const remaining = [...brands];
  const topPriority = ["samsung", "xiaomi", "oppo"];
  if (numCols === 3) {
    topPriority.forEach((key, colIdx) => {
      const idx = remaining.findIndex((b) => b.merk.toLowerCase() === key);
      if (idx >= 0) {
        const [picked] = remaining.splice(idx, 1);
        const h = measureBrandCardHeight(picked);
        cols[colIdx].push({ brand: picked, height: h });
        colHeights[colIdx] += h + 20;
      }
    });
  }

  for (const b of remaining) {
    let shortestIdx = 0;
    for (let i = 1; i < numCols; i++) {
      if (colHeights[i] < colHeights[shortestIdx]) {
        shortestIdx = i;
      }
    }
    const h = measureBrandCardHeight(b);
    cols[shortestIdx].push({ brand: b, height: h });
    colHeights[shortestIdx] += h + 20;
  }

  return cols;
}

export async function renderHargaPosterCanvas({
  tier,
  brands,
  updatedLabel,
  theme = "blue",
  deductCashback = false,
  fullRupiah = false,
  selectedBrands = [],
}: HargaPosterOptions): Promise<{
  canvas: HTMLCanvasElement;
  blob: Blob;
  filename: string;
}> {
  const palette = THEMES[theme];
  const selectedSet = new Set(
    selectedBrands.map((k) => k.toLowerCase()).filter(Boolean)
  );
  const filteredBrands = brands.filter(
    (b) =>
      b.detail.length > 0 &&
      (selectedSet.size === 0 || selectedSet.has(b.merk.toLowerCase()))
  );

  const numCols = filteredBrands.length === 1 ? 1 : filteredBrands.length === 2 ? 2 : 3;
  const W = numCols === 1 ? 760 : numCols === 2 ? 1240 : 1840;
  const PAD_X = 36;
  const GAP_X = 20;
  const GAP_Y = 20;
  const HEADER_H = 128;
  const FOOTER_H = 74;
  const TOP_GAP = 24;
  const BOTTOM_GAP = 24;

  const colWidth = (W - PAD_X * 2 - GAP_X * (numCols - 1)) / numCols;
  const columns = distributeIntoColumns(filteredBrands, numCols);

  const maxColHeight = columns.reduce((max, col) => {
    const h = col.reduce(
      (sum, item, idx) => sum + item.height + (idx > 0 ? GAP_Y : 0),
      0
    );
    return Math.max(max, h);
  }, 180);

  const H = HEADER_H + TOP_GAP + maxColHeight + BOTTOM_GAP + FOOTER_H;

  const SCALE = 2; // 2x sharp retina export
  const canvas = document.createElement("canvas");
  canvas.width = W * SCALE;
  canvas.height = H * SCALE;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas 2D context tidak tersedia.");
  }

  ctx.scale(SCALE, SCALE);
  ctx.textBaseline = "middle";

  // 1. Page background
  ctx.fillStyle = palette.canvasBg;
  ctx.fillRect(0, 0, W, H);

  // 2. Top commercial banner
  const grad = ctx.createLinearGradient(0, 0, W, HEADER_H);
  grad.addColorStop(0, palette.headerGradStart);
  grad.addColorStop(1, palette.headerGradEnd);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, HEADER_H);

  // Subtle decorative highlight circle inside banner
  ctx.save();
  ctx.fillStyle = "rgba(255, 255, 255, 0.05)";
  ctx.beginPath();
  ctx.arc(W - 120, 10, 170, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Store tag + Main title
  ctx.fillStyle = palette.headerSubtext;
  ctx.font = `700 12px ${FONT_FAMILY}`;
  ctx.fillText("ELDORADO SEMARANG CELL  •  OFFICIAL PRICE LIST", PAD_X, 34);

  const totalUnits = filteredBrands.reduce((s, b) => s + b.detail.length, 0);
  const titleText =
    tier === "konter" ? "DAFTAR HARGA KONTER" : "DAFTAR HARGA USER";
  ctx.fillStyle = palette.headerText;
  ctx.font = `800 32px ${FONT_FAMILY}`;
  ctx.fillText(titleText, PAD_X, 68);

  const subtitleParts = [
    updatedLabel ? `Update: ${updatedLabel}` : "",
    `${totalUnits} Tipe Ready`,
    fullRupiah ? "Satuan Rupiah (Rp)" : "Satuan Ribuan (Rp.K)",
  ].filter(Boolean);
  ctx.fillStyle = palette.headerSubtext;
  ctx.font = `500 13px ${FONT_FAMILY}`;
  ctx.fillText(subtitleParts.join("   •   "), PAD_X, 101);

  // Right commercial badge inside header (when wide enough)
  if (W >= 1100) {
    const badgeText = "Garansi Resmi  •  1x24 Jam Komplain Ganti Baru";
    ctx.font = `600 12.5px ${FONT_FAMILY}`;
    const badgeW = ctx.measureText(badgeText).width + 32;
    const badgeX = W - PAD_X - badgeW;
    const badgeY = 44;
    roundRectPath(ctx, badgeX, badgeY, badgeW, 38, 10);
    ctx.fillStyle = palette.headerBadgeBg;
    ctx.fill();
    ctx.fillStyle = palette.headerBadgeText;
    ctx.textAlign = "center";
    ctx.fillText(badgeText, badgeX + badgeW / 2, badgeY + 19);
    ctx.textAlign = "left";
  }

  // 3. Draw 3-column brand cards
  const startY = HEADER_H + TOP_GAP;

  columns.forEach((col, colIdx) => {
    const colX = PAD_X + colIdx * (colWidth + GAP_X);
    let curY = startY;

    for (const placed of col) {
      const { brand, height } = placed;
      const brandColors = getBrandHeaderColors(brand.merk);

      // Card base + crisp border
      roundRectPath(ctx, colX, curY, colWidth, height, 14);
      ctx.fillStyle = palette.cardBg;
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = palette.cardBorder;
      ctx.stroke();

      // Card Brand Header Bar
      roundRectPath(ctx, colX, curY, colWidth, CARD_HEADER_H, [14, 14, 0, 0]);
      ctx.fillStyle = brandColors.bg;
      ctx.fill();

      ctx.fillStyle = brandColors.fg;
      ctx.font = `800 15px ${FONT_FAMILY}`;
      ctx.fillText(brand.merk.toUpperCase(), colX + 16, curY + CARD_HEADER_H / 2);

      // Count pill on right of header bar
      ctx.font = `700 11.5px ${FONT_FAMILY}`;
      const rightLabel = fullRupiah ? "Harga (Rp)" : "Rp.K";
      ctx.textAlign = "right";
      ctx.fillText(
        `${brand.detail.length} tipe  •  ${rightLabel}`,
        colX + colWidth - 16,
        curY + CARD_HEADER_H / 2
      );
      ctx.textAlign = "left";

      // Column subheader
      const subY = curY + CARD_HEADER_H;
      ctx.fillStyle = palette.rowAltBg;
      ctx.fillRect(colX + 1, subY, colWidth - 2, COL_SUBHEADER_H);

      ctx.strokeStyle = palette.rowDivider;
      ctx.beginPath();
      ctx.moveTo(colX, subY + COL_SUBHEADER_H);
      ctx.lineTo(colX + colWidth, subY + COL_SUBHEADER_H);
      ctx.stroke();

      const colTipeX = colX + 14;
      const colPriceRight = colX + colWidth - 14;
      const colRamCenter = colX + colWidth - 134;

      ctx.fillStyle = palette.textMuted;
      ctx.font = `700 10.5px ${FONT_FAMILY}`;
      ctx.fillText("TIPE", colTipeX, subY + COL_SUBHEADER_H / 2);
      ctx.textAlign = "center";
      ctx.fillText("RAM", colRamCenter, subY + COL_SUBHEADER_H / 2);
      ctx.textAlign = "right";
      ctx.fillText(
        deductCashback ? "NET" : "HARGA",
        colPriceRight,
        subY + COL_SUBHEADER_H / 2
      );
      ctx.textAlign = "left";

      // Data Rows
      let rowY = subY + COL_SUBHEADER_H;
      brand.detail.forEach((item: HargaDbItem, idx: number) => {
        const hasSub = Boolean(item.nama && item.tipe);
        const h = ROW_H + (hasSub ? ROW_SUBTITLE_EXTRA : 0);

        if (idx % 2 === 1) {
          ctx.fillStyle = palette.rowAltBg;
          ctx.fillRect(colX + 1, rowY, colWidth - 2, h);
        }

        if (idx > 0) {
          ctx.strokeStyle = palette.rowDivider;
          ctx.beginPath();
          ctx.moveTo(colX + 10, rowY);
          ctx.lineTo(colX + colWidth - 10, rowY);
          ctx.stroke();
        }

        const midY = rowY + h / 2;
        const hasCb = item.cashback > 0;
        const netVal = Math.max(0, item.harga - item.cashback);
        const mainPriceVal = deductCashback && hasCb ? netVal : item.harga;
        const mainPriceStr = formatPriceText(mainPriceVal, fullRupiah);

        // Main Price on right
        ctx.font = `700 12.5px ${FONT_FAMILY}`;
        ctx.fillStyle = palette.textPrimary;
        ctx.textAlign = "right";
        ctx.fillText(mainPriceStr, colPriceRight, midY);

        // Cashback badge left of price if cashback > 0
        let cbWidthReserve = 0;
        if (hasCb) {
          const cbLabel = `CB ${formatPriceText(item.cashback, fullRupiah)}`;
          ctx.font = `700 9.5px ${FONT_FAMILY}`;
          const cbTextW = ctx.measureText(cbLabel).width;
          const pillW = cbTextW + 10;
          const pillH = 18;
          const priceW = ctx.measureText(mainPriceStr).width + 18;
          const pillX = colPriceRight - Math.max(54, priceW) - pillW - 6;
          const pillY = midY - pillH / 2;

          roundRectPath(ctx, pillX, pillY, pillW, pillH, 5);
          ctx.fillStyle = palette.cbBg;
          ctx.fill();

          ctx.fillStyle = palette.cbText;
          ctx.textAlign = "center";
          ctx.fillText(cbLabel, pillX + pillW / 2, midY + 0.5);
          cbWidthReserve = pillW + 12;
        }
        ctx.textAlign = "left";

        // RAM badge
        let ramReserveLeft = colRamCenter - 34;
        if (item.ram) {
          ctx.font = `600 10.5px ${FONT_FAMILY}`;
          const ramW = Math.max(40, ctx.measureText(item.ram).width + 12);
          const ramX = colRamCenter - ramW / 2;
          const ramY = midY - 9.5;
          roundRectPath(ctx, ramX, ramY, ramW, 19, 5);
          ctx.fillStyle = palette.ramBg;
          ctx.fill();

          ctx.fillStyle = palette.ramText;
          ctx.textAlign = "center";
          ctx.fillText(item.ram, colRamCenter, midY + 0.5);
          ctx.textAlign = "left";
          ramReserveLeft = ramX - 8;
        }

        // Tipe name (clamped cleanly before RAM / CB badge)
        const maxRightBound = Math.min(
          ramReserveLeft,
          colPriceRight - 72 - cbWidthReserve
        );
        const maxTipeW = Math.max(90, maxRightBound - colTipeX);
        const displayTitle = item.tipe || item.nama || "-";

        ctx.font = `600 12px ${FONT_FAMILY}`;
        ctx.fillStyle = palette.textPrimary;
        if (hasSub) {
          ctx.fillText(
            truncateText(ctx, displayTitle, maxTipeW),
            colTipeX,
            rowY + 13
          );
          ctx.font = `400 10px ${FONT_FAMILY}`;
          ctx.fillStyle = palette.textMuted;
          ctx.fillText(
            truncateText(ctx, item.nama || "", maxTipeW),
            colTipeX,
            rowY + 27
          );
        } else {
          ctx.fillText(truncateText(ctx, displayTitle, maxTipeW), colTipeX, midY);
        }

        rowY += h;
      });

      curY += height + GAP_Y;
    }
  });

  // 4. Commercial Store Footer
  const footerY = H - FOOTER_H;
  ctx.fillStyle = palette.footerBg;
  ctx.fillRect(0, footerY, W, FOOTER_H);
  ctx.strokeStyle = palette.footerBorder;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, footerY);
  ctx.lineTo(W, footerY);
  ctx.stroke();

  ctx.fillStyle = palette.footerText;
  ctx.font = `600 12.5px ${FONT_FAMILY}`;
  ctx.fillText(
    "Jl. Soekarno Hatta No 43 Metro Barat, Kota Metro   •   WA Admin: 0882-7220-2241   •   WA Servis: 0896-1435-1864",
    PAD_X,
    footerY + 26
  );

  ctx.font = `400 11px ${FONT_FAMILY}`;
  ctx.globalAlpha = 0.78;
  ctx.fillText(
    "*Semua HP baru 1×24 jam komplain diganti baru, selebihnya garansi resmi. Harga & stok dapat berubah sewaktu-waktu.",
    PAD_X,
    footerY + 49
  );
  ctx.globalAlpha = 1;

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) resolve(b);
      else reject(new Error("Gagal merender gambar PNG poster."));
    }, "image/png");
  });

  const filename = `poster-harga-${tier}.png`;
  return { canvas, blob, filename };
}
