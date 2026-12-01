"use client";

import React, { forwardRef } from "react";
import { HargaBrandGroup, HargaDbItem, HargaTierId } from "@/lib/firebase";
import { BRAND_CONFIGS } from "@/lib/brandLogos";
import "./HargaPosterTemplate.css";

export type PosterThemeId = "blue" | "light" | "dark";

export interface HargaPosterTemplateProps {
  tier: HargaTierId;
  brands: HargaBrandGroup[];
  updatedLabel?: string;
  theme?: PosterThemeId;
  deductCashback?: boolean;
  fullRupiah?: boolean;
  selectedBrands?: string[];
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

function getBrandBadgeStyle(merk: string): React.CSSProperties {
  const slug = merk.trim().toLowerCase();
  const cfg = BRAND_CONFIGS[slug];
  if (!cfg) return { backgroundColor: "#2563eb", color: "#ffffff" };
  if (slug === "infinix") {
    return { backgroundColor: "#16a34a", color: "#ffffff" };
  }
  return { backgroundColor: cfg.bgColor, color: cfg.logoColor };
}

const HargaPosterTemplate = forwardRef<HTMLDivElement, HargaPosterTemplateProps>(
  function HargaPosterTemplate(
    {
      tier,
      brands,
      updatedLabel,
      theme = "blue",
      deductCashback = false,
      fullRupiah = false,
      selectedBrands = [],
    },
    ref
  ) {
    const selectedSet = new Set(
      selectedBrands.map((k) => k.toLowerCase()).filter(Boolean)
    );

    const visibleBrands = brands.filter(
      (b) =>
        b.detail.length > 0 &&
        (selectedSet.size === 0 || selectedSet.has(b.merk.toLowerCase()))
    );

    const colCount =
      visibleBrands.length === 1 ? 1 : visibleBrands.length === 2 ? 2 : 3;

    const headline = tier === "konter" ? "Pricelist Konter" : "Pricelist User";
    const badgeText = updatedLabel
      ? `Semarang Cell ${updatedLabel}`
      : "Semarang Cell";

    return (
      <div ref={ref} className="poster-root" data-theme={theme}>
        <header className="poster-header">
          <h1 className="poster-title">{headline}</h1>
          <div className="poster-badge">{badgeText}</div>
        </header>

        <section className="poster-board">
          <div className="poster-columns" data-cols={colCount}>
            {visibleBrands.map((brand) => {
              const models = groupBrandModels(brand.detail);
              return (
                <div key={brand.merk} className="poster-brand-block">
                  <div
                    className="poster-brand-pill"
                    style={getBrandBadgeStyle(brand.merk)}
                  >
                    {brand.merk}
                  </div>

                  <div className="poster-model-list">
                    {models.map((model, mIdx) => (
                      <div key={`${brand.merk}-${model.title}-${mIdx}`}>
                        <p className="poster-model-title">{model.title}</p>
                        {model.subtitle && (
                          <p className="poster-model-sub">{model.subtitle}</p>
                        )}

                        <div className="poster-variants">
                          {model.variants.map((variant, vIdx) => {
                            const hasCb = variant.cashback > 0;
                            const netVal = Math.max(
                              0,
                              variant.harga - variant.cashback
                            );
                            const finalPrice =
                              deductCashback && hasCb ? netVal : variant.harga;

                            return (
                              <div
                                key={`${variant.ram}-${vIdx}`}
                                className="poster-variant-row"
                              >
                                {variant.ram && (
                                  <span className="poster-ram">{variant.ram}</span>
                                )}
                                <span className="poster-price">
                                  {formatPriceText(finalPrice, fullRupiah)}
                                </span>
                                {hasCb && (
                                  <span className="poster-cb">
                                    {formatCbText(variant.cashback, fullRupiah)}
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <footer className="poster-footer">
          <div className="poster-footer-left">Semarang Cell</div>
          <div className="poster-footer-right">
            WA 0882-7220-2241 | Jl. Soekarno Hatta No 43 Metro Barat
          </div>
        </footer>
      </div>
    );
  }
);

export default HargaPosterTemplate;
