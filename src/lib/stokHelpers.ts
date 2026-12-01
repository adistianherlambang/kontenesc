import { StokItem, StokSummary } from "@/lib/firebase";

export function isAccItem(item: StokItem): boolean {
  return (item.kategori || "handphone").trim().toLowerCase() === "acc";
}

function lookupBrandCount(
  map: Record<string, number> | undefined,
  brandName: string
): number {
  if (!map) return 0;
  return (
    map[brandName] ??
    map[brandName.toLowerCase()] ??
    map[brandName.toUpperCase()] ??
    0
  );
}

export interface ComputedStokTotals {
  brandTotals: Record<string, number>;
  hpBrandTotals: Record<string, number>;
  accBrandTotals: Record<string, number>;
  totalHpUnits: number;
  totalAccUnits: number;
  totalUnits: number;
}

export function computeStokTotals(
  items: StokItem[],
  summary: StokSummary | null
): ComputedStokTotals {
  if (items.length > 0) {
    const brandTotals: Record<string, number> = {};
    const hpBrandTotals: Record<string, number> = {};
    const accBrandTotals: Record<string, number> = {};
    let totalHpUnits = 0;
    let totalAccUnits = 0;

    for (const item of items) {
      const qty = item.total_stok || 0;
      if (isAccItem(item)) {
        const accBrand = (item.brand || "Lainnya").trim();
        accBrandTotals[accBrand] = (accBrandTotals[accBrand] || 0) + qty;
        totalAccUnits += qty;
      } else {
        const brand = (item.brand || "Lainnya").trim();
        hpBrandTotals[brand] = (hpBrandTotals[brand] || 0) + qty;
        brandTotals[brand] = (brandTotals[brand] || 0) + qty;
        totalHpUnits += qty;
      }
    }

    brandTotals["ACC"] = totalAccUnits;

    return {
      brandTotals,
      hpBrandTotals,
      accBrandTotals,
      totalHpUnits,
      totalAccUnits,
      totalUnits: totalHpUnits + totalAccUnits,
    };
  }

  const hpBrandTotals = summary?.brand_totals || {};
  const accBrandTotals = summary?.acc_brand_totals || {};
  const totalHpUnits = summary?.total_units || 0;
  const totalAccUnits = summary?.total_units_acc || 0;

  // Keep handphone brands strictly separated from ACC
  const brandTotals: Record<string, number> = {
    ...hpBrandTotals,
    ACC: totalAccUnits,
  };

  return {
    brandTotals,
    hpBrandTotals,
    accBrandTotals,
    totalHpUnits,
    totalAccUnits,
    totalUnits: totalHpUnits + totalAccUnits,
  };
}

export function getBrandCategoryCounts(
  totals: ComputedStokTotals,
  brandName: string
): { total: number; hp: number; acc: number } {
  if (brandName.trim().toLowerCase() === "acc") {
    return { total: totals.totalAccUnits, hp: 0, acc: totals.totalAccUnits };
  }
  const hp = lookupBrandCount(totals.hpBrandTotals, brandName);
  const acc = lookupBrandCount(totals.accBrandTotals, brandName);
  return { total: hp, hp, acc };
}
