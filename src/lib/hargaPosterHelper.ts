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
  outerBgTop: string;
  outerBgBottom: string;
  ribbonFill: string;
  titleFill: string;
  titleStroke: string;
  pillBg: string;
  pillBorder: string;
  pillText: string;
  boardBg: string;
  boardBorder: string;
  modelText: string;
  subText: string;
  priceText: string;
  ramBg: string;
  ramText: string;
  cbBg: string;
  cbText: string;
  brandDivider: string;
  footerLeftBg: string;
  footerLeftText: string;
  footerRightBg: string;
  footerRightText: string;
}

const THEMES: Record<PosterThemeId, ThemePalette> = {
  blue: {
    outerBgTop: "#0D63FF",
    outerBgBottom: "#003EC7",
    ribbonFill: "#F4F7FF",
    titleFill: "#FFFFFF",
    titleStroke: "#141B38",
    pillBg: "#00B843",
    pillBorder: "#141B38",
    pillText: "#FFFFFF",
    boardBg: "#1F2670",
    boardBorder: "#0C1238",
    modelText: "#FFFFFF",
    subText: "#C7D2FE",
    priceText: "#FFFFFF",
    ramBg: "#F44E1E",
    ramText: "#FFFFFF",
    cbBg: "#00B843",
    cbText: "#FFFFFF",
    brandDivider: "rgba(255, 255, 255, 0.12)",
    footerLeftBg: "#1A2266",
    footerLeftText: "#FFFFFF",
    footerRightBg: "#00B843",
    footerRightText: "#FFFFFF",
  },
  light: {
    outerBgTop: "#F8FAFC",
    outerBgBottom: "#EEF2F6",
    ribbonFill: "#E2E8F0",
    titleFill: "#0F172A",
    titleStroke: "#FFFFFF",
    pillBg: "#1F6FB6",
    pillBorder: "#0F172A",
    pillText: "#FFFFFF",
    boardBg: "#FFFFFF",
    boardBorder: "#CBD5E1",
    modelText: "#0F172A",
    subText: "#64748B",
    priceText: "#0F172A",
    ramBg: "#F44E1E",
    ramText: "#FFFFFF",
    cbBg: "#16A34A",
    cbText: "#FFFFFF",
    brandDivider: "#E2E8F0",
    footerLeftBg: "#0F172A",
    footerLeftText: "#FFFFFF",
    footerRightBg: "#16A34A",
    footerRightText: "#FFFFFF",
  },
  dark: {
    outerBgTop: "#0F172A",
    outerBgBottom: "#070B14",
    ribbonFill: "#1E293B",
    titleFill: "#F8FAFC",
    titleStroke: "#020617",
    pillBg: "#2563EB",
    pillBorder: "#020617",
    pillText: "#FFFFFF",
    boardBg: "#131C33",
    boardBorder: "#243252",
    modelText: "#F8FAFC",
    subText: "#94A3B8",
    priceText: "#F8FAFC",
    ramBg: "#F44E1E",
    ramText: "#FFFFFF",
    cbBg: "#16A34A",
    cbText: "#FFFFFF",
    brandDivider: "rgba(148, 163, 184, 0.16)",
    footerLeftBg: "#1E293B",
    footerLeftText: "#F8FAFC",
    footerRightBg: "#16A34A",
    footerRightText: "#FFFFFF",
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
  const [tl, tr, br, bl] = typeof r === "number" ? [r, r, r, r] : r;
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
    return `Rp ${full.toLocaleString("id-ID")}`;
  }
  return `Rp ${val.toLocaleString("id-ID")}K`;
}

function formatCbText(val: number, fullRupiah: boolean): string {
  if (fullRupiah) {
    const full = val > 0 && val < 100000 ? val * 1000 : val;
    return `CB ${full.toLocaleString("id-ID")}`;
  }
  return `CB ${val.toLocaleString("id-ID")}K`;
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

function getBrandAccent(merk: string): { bg: string; fg: string } {
  const slug = merk.trim().toLowerCase();
  const cfg = BRAND_CONFIGS[slug];
  if (!cfg) return { bg: "#2563EB", fg: "#FFFFFF" };
  if (slug === "infinix") return { bg: "#16A34A", fg: "#FFFFFF" };
  return { bg: cfg.bgColor, fg: cfg.logoColor };
}

interface GroupedModel {
  title: string;
  subtitle?: string;
  variants: HargaDbItem[];
}

function groupBrandModels(items: HargaDbItem[]): GroupedModel[] {
  const groups: GroupedModel[] = [];
  const byKey = new Map<string, GroupedModel>();

  for (const item of items) {
    const title = (item.tipe || item.nama || "-").trim();
    const subtitle = item.nama && item.tipe ? item.nama.trim() : undefined;
    const key = `${title.toLowerCase()}||${(subtitle || "").toLowerCase()}`;
    const existing = byKey.get(key);
    if (existing) {
      existing.variants.push(item);
    } else {
      const created: GroupedModel = { title, subtitle, variants: [item] };
      byKey.set(key, created);
      groups.push(created);
    }
  }
  return groups;
}

interface PlacedBrandBlock {
  brandName: string;
  models: GroupedModel[];
  height: number;
}

const BRAND_PILL_H = 32;
const BRAND_PILL_GAP = 14;
const MODEL_TITLE_H = 22;
const MODEL_SUBTITLE_H = 15;
const VARIANT_ROW_H = 28;
const MODEL_GAP = 12;
const BRAND_BOTTOM_PAD = 14;

function measureBrandBlockHeight(models: GroupedModel[]): number {
  let h = BRAND_PILL_H + BRAND_PILL_GAP;
  for (let i = 0; i < models.length; i++) {
    const m = models[i];
    h += MODEL_TITLE_H;
    if (m.subtitle) h += MODEL_SUBTITLE_H;
    h += m.variants.length * VARIANT_ROW_H;
    if (i < models.length - 1) h += MODEL_GAP;
  }
  return h + BRAND_BOTTOM_PAD;
}

function distributeBrandsIntoColumns(
  brands: HargaBrandGroup[],
  numCols: number
): PlacedBrandBlock[][] {
  const cols: PlacedBrandBlock[][] = Array.from({ length: numCols }, () => []);
  const colHeights = new Array<number>(numCols).fill(0);

  const remaining = brands
    .filter((b) => b.detail.length > 0)
    .map((b) => {
      const models = groupBrandModels(b.detail);
      return {
        brandName: b.merk,
        models,
        height: measureBrandBlockHeight(models),
      };
    });

  // Top row anchors: SAMSUNG, XIAOMI, OPPO across 3 columns
  const topPriority = ["samsung", "xiaomi", "oppo"];
  if (numCols === 3) {
    topPriority.forEach((key, colIdx) => {
      const idx = remaining.findIndex((b) => b.brandName.toLowerCase() === key);
      if (idx >= 0) {
        const [picked] = remaining.splice(idx, 1);
        cols[colIdx].push(picked);
        colHeights[colIdx] += picked.height + 16;
      }
    });
  }

  for (const block of remaining) {
    let shortestIdx = 0;
    for (let i = 1; i < numCols; i++) {
      if (colHeights[i] < colHeights[shortestIdx]) {
        shortestIdx = i;
      }
    }
    cols[shortestIdx].push(block);
    colHeights[shortestIdx] += block.height + 16;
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
  const W = numCols === 1 ? 560 : numCols === 2 ? 1000 : 1440;
  const OUTER_PAD_X = 48;
  const BOARD_PAD_X = 36;
  const BOARD_PAD_Y = 34;
  const COL_GAP = 34;
  const HEADER_H = 210;
  const FOOTER_H = 66;
  const BOTTOM_GAP = 26;

  const boardW = W - OUTER_PAD_X * 2;
  const innerW = boardW - BOARD_PAD_X * 2;
  const colW = (innerW - COL_GAP * (numCols - 1)) / numCols;
  const columns = distributeBrandsIntoColumns(filteredBrands, numCols);

  const maxColHeight = columns.reduce((max, col) => {
    const h = col.reduce(
      (sum, item, idx) => sum + item.height + (idx > 0 ? 16 : 0),
      0
    );
    return Math.max(max, h);
  }, 160);

  const boardH = BOARD_PAD_Y * 2 + maxColHeight;
  const H = HEADER_H + boardH + BOTTOM_GAP + FOOTER_H + 28;

  const SCALE = 2;
  const canvas = document.createElement("canvas");
  canvas.width = W * SCALE;
  canvas.height = H * SCALE;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas 2D context tidak tersedia.");
  }

  ctx.scale(SCALE, SCALE);
  ctx.textBaseline = "middle";

  // 1. Vibrant modern gradient background
  const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
  bgGrad.addColorStop(0, palette.outerBgTop);
  bgGrad.addColorStop(1, palette.outerBgBottom);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Subtle curved white/accent ribbon behind headline (inspired by reference poster)
  ctx.save();
  ctx.fillStyle = palette.ribbonFill;
  ctx.beginPath();
  ctx.moveTo(0, 58);
  ctx.quadraticCurveTo(W * 0.5, 92, W, 50);
  ctx.lineTo(W, 170);
  ctx.quadraticCurveTo(W * 0.5, 204, 0, 166);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // 2. Chunky outlined display headline + clean pill badge
  const headline = tier === "konter" ? "Pricelist Konter" : "Pricelist User";
  ctx.font = `900 54px ${FONT_FAMILY}`;
  ctx.textAlign = "center";
  ctx.lineJoin = "round";
  ctx.lineWidth = 10;
  ctx.strokeStyle = palette.titleStroke;
  ctx.strokeText(headline, W / 2, 92);
  ctx.fillStyle = palette.titleFill;
  ctx.fillText(headline, W / 2, 92);

  // Pill badge below headline (only clean date or store label, zero clutter)
  const pillLabel = updatedLabel
    ? `Semarang Cell  ${updatedLabel}`
    : "Semarang Cell";
  ctx.font = `800 16px ${FONT_FAMILY}`;
  const pillW = Math.max(210, ctx.measureText(pillLabel).width + 44);
  const pillH = 38;
  const pillX = (W - pillW) / 2;
  const pillY = 140;

  roundRectPath(ctx, pillX, pillY, pillW, pillH, 19);
  ctx.fillStyle = palette.pillBg;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = palette.pillBorder;
  ctx.stroke();

  ctx.fillStyle = palette.pillText;
  ctx.fillText(pillLabel, W / 2, pillY + pillH / 2 + 0.5);
  ctx.textAlign = "left";

  // 3. Main rounded dark/clean container board
  const boardX = OUTER_PAD_X;
  const boardY = HEADER_H;
  roundRectPath(ctx, boardX, boardY, boardW, boardH, 28);
  ctx.fillStyle = palette.boardBg;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = palette.boardBorder;
  ctx.stroke();

  // 4. Draw brand blocks & grouped models inside columns
  columns.forEach((col, colIdx) => {
    const colX = boardX + BOARD_PAD_X + colIdx * (colW + COL_GAP);
    let curY = boardY + BOARD_PAD_Y;

    col.forEach((block, blockIdx) => {
      if (blockIdx > 0) {
        // Subtle separator line between brands in the same column
        ctx.strokeStyle = palette.brandDivider;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(colX, curY - 8);
        ctx.lineTo(colX + colW, curY - 8);
        ctx.stroke();
      }

      // Brand header pill
      const accent = getBrandAccent(block.brandName);
      ctx.font = `800 13px ${FONT_FAMILY}`;
      const brandLabel = block.brandName.toUpperCase();
      const brandPillW = Math.max(96, ctx.measureText(brandLabel).width + 26);

      roundRectPath(ctx, colX, curY, brandPillW, BRAND_PILL_H, 10);
      ctx.fillStyle = accent.bg;
      ctx.fill();

      ctx.fillStyle = accent.fg;
      ctx.textAlign = "center";
      ctx.fillText(brandLabel, colX + brandPillW / 2, curY + BRAND_PILL_H / 2 + 0.5);
      ctx.textAlign = "left";

      curY += BRAND_PILL_H + BRAND_PILL_GAP;

      // Grouped models inside this brand
      block.models.forEach((model, mIdx) => {
        ctx.font = `700 14.5px ${FONT_FAMILY}`;
        ctx.fillStyle = palette.modelText;
        ctx.fillText(
          truncateText(ctx, model.title, colW),
          colX,
          curY + MODEL_TITLE_H / 2
        );
        curY += MODEL_TITLE_H;

        if (model.subtitle) {
          ctx.font = `500 11px ${FONT_FAMILY}`;
          ctx.fillStyle = palette.subText;
          ctx.fillText(
            truncateText(ctx, model.subtitle, colW),
            colX,
            curY + MODEL_SUBTITLE_H / 2 - 1
          );
          curY += MODEL_SUBTITLE_H;
        }

        for (const variant of model.variants) {
          const midY = curY + VARIANT_ROW_H / 2;
          const hasCb = variant.cashback > 0;
          const netVal = Math.max(0, variant.harga - variant.cashback);
          const displayPrice = deductCashback && hasCb ? netVal : variant.harga;
          const priceStr = formatPriceText(displayPrice, fullRupiah);

          let xCursor = colX;

          if (variant.ram) {
            ctx.font = `800 11px ${FONT_FAMILY}`;
            const ramLabel = variant.ram;
            const ramW = Math.max(54, ctx.measureText(ramLabel).width + 16);
            const ramH = 22;
            roundRectPath(ctx, xCursor, midY - ramH / 2, ramW, ramH, 7);
            ctx.fillStyle = palette.ramBg;
            ctx.fill();

            ctx.fillStyle = palette.ramText;
            ctx.textAlign = "center";
            ctx.fillText(ramLabel, xCursor + ramW / 2, midY + 0.5);
            ctx.textAlign = "left";
            xCursor += ramW + 10;
          }

          ctx.font = `800 15.5px ${FONT_FAMILY}`;
          ctx.fillStyle = palette.priceText;
          ctx.fillText(priceStr, xCursor, midY + 0.5);
          xCursor += ctx.measureText(priceStr).width + 8;

          if (hasCb) {
            const cbLabel = formatCbText(variant.cashback, fullRupiah);
            ctx.font = `800 10px ${FONT_FAMILY}`;
            const cbW = ctx.measureText(cbLabel).width + 12;
            const cbH = 19;
            if (xCursor + cbW <= colX + colW + 4) {
              roundRectPath(ctx, xCursor, midY - cbH / 2, cbW, cbH, 6);
              ctx.fillStyle = palette.cbBg;
              ctx.fill();
              ctx.fillStyle = palette.cbText;
              ctx.textAlign = "center";
              ctx.fillText(cbLabel, xCursor + cbW / 2, midY + 0.5);
              ctx.textAlign = "left";
            }
          }

          curY += VARIANT_ROW_H;
        }

        if (mIdx < block.models.length - 1) {
          curY += MODEL_GAP;
        }
      });

      curY += BRAND_BOTTOM_PAD + 16;
    });
  });

  // 5. Clean modern split bottom pill bar (no dots, no em dashes)
  const footerX = OUTER_PAD_X;
  const footerY = boardY + boardH + BOTTOM_GAP;
  const footerW = boardW;
  const leftSplitW = Math.min(280, Math.round(footerW * 0.28));
  const rightSplitW = footerW - leftSplitW;

  roundRectPath(ctx, footerX, footerY, leftSplitW, FOOTER_H, [18, 0, 0, 18]);
  ctx.fillStyle = palette.footerLeftBg;
  ctx.fill();

  roundRectPath(
    ctx,
    footerX + leftSplitW,
    footerY,
    rightSplitW,
    FOOTER_H,
    [0, 18, 18, 0]
  );
  ctx.fillStyle = palette.footerRightBg;
  ctx.fill();

  ctx.fillStyle = palette.footerLeftText;
  ctx.font = `800 16px ${FONT_FAMILY}`;
  ctx.textAlign = "center";
  ctx.fillText("Semarang Cell", footerX + leftSplitW / 2, footerY + FOOTER_H / 2);

  ctx.fillStyle = palette.footerRightText;
  ctx.font = `700 14.5px ${FONT_FAMILY}`;
  const contactText =
    W >= 900
      ? "WA 0882-7220-2241   |   Jl. Soekarno Hatta No 43 Metro Barat"
      : "WA 0882-7220-2241";
  ctx.fillText(
    contactText,
    footerX + leftSplitW + rightSplitW / 2,
    footerY + FOOTER_H / 2
  );
  ctx.textAlign = "left";

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) resolve(b);
      else reject(new Error("Gagal merender gambar PNG poster."));
    }, "image/png");
  });

  const filename = `poster-harga-${tier}.png`;
  return { canvas, blob, filename };
}
