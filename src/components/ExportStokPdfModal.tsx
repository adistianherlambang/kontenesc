"use client";

import React, { useState, useMemo } from "react";
import {
  FileDown,
  ExternalLink,
  FileText,
  AlertCircle,
  Check,
} from "lucide-react";
import Modal from "@/components/Modal";
import { StokItem, StokSummary } from "@/lib/firebase";
import { BRAND_CONFIGS, BRAND_LIST } from "@/lib/brandLogos";
import { isAccItem } from "@/lib/stokHelpers";
import {
  buildStokPdf,
  ORDERED_STOK_BRAND_KEYS,
  toTitleCase,
} from "@/lib/stokPdfHelper";

interface ExportStokPdfModalProps {
  isOpen: boolean;
  onClose: () => void;
  items: StokItem[];
  summary?: StokSummary | null;
  tanggal?: string;
  defaultBrand?: string;
}

interface StokBrandOption {
  key: string;
  label: string;
  count: number;
}

export default function ExportStokPdfModal({
  isOpen,
  onClose,
  items,
  summary,
  tanggal,
  defaultBrand = "all",
}: ExportStokPdfModalProps) {
  const { brandOptions, totalAllUnits, totalAccUnits } = useMemo(() => {
    const hpMap = new Map<string, StokBrandOption>();
    for (const b of BRAND_LIST) {
      hpMap.set(b.slug, { key: b.slug, label: b.name, count: 0 });
    }

    let hpUnits = 0;
    let accUnits = 0;

    for (const item of items) {
      const qty = item.total_stok || 0;
      if (qty <= 0) continue;

      if (isAccItem(item)) {
        accUnits += qty;
        continue;
      }

      const raw = (item.brand || "Lainnya").trim();
      const lower = raw.toLowerCase();
      const cfg = BRAND_CONFIGS[lower];
      const key = cfg ? cfg.slug : lower;
      const label = cfg ? cfg.name : toTitleCase(raw);

      const existing = hpMap.get(key);
      if (existing) {
        existing.count += qty;
      } else {
        hpMap.set(key, { key, label, count: qty });
      }
      hpUnits += qty;
    }

    const sortedHp = Array.from(hpMap.values()).sort((a, b) => {
      const idxA = ORDERED_STOK_BRAND_KEYS.indexOf(
        a.key as (typeof ORDERED_STOK_BRAND_KEYS)[number]
      );
      const idxB = ORDERED_STOK_BRAND_KEYS.indexOf(
        b.key as (typeof ORDERED_STOK_BRAND_KEYS)[number]
      );
      const orderA = idxA === -1 ? 99 : idxA;
      const orderB = idxB === -1 ? 99 : idxB;
      if (orderA !== orderB) return orderA - orderB;
      return a.label.localeCompare(b.label, "id", { sensitivity: "base" });
    });

    const options: StokBrandOption[] = [
      ...sortedHp,
      { key: "acc", label: "ACC", count: accUnits },
    ];

    return {
      brandOptions: options,
      totalAllUnits: hpUnits + accUnits,
      totalAccUnits: accUnits,
    };
  }, [items]);

  const initialSelectedBrands = useMemo(() => {
    if (defaultBrand && defaultBrand !== "Semua" && defaultBrand !== "all") {
      const matched = brandOptions.find(
        (b) => b.key.toLowerCase() === defaultBrand.toLowerCase()
      );
      if (matched) return [matched.key];
    }
    return [];
  }, [defaultBrand, brandOptions]);

  // Empty array = "Semua Brand"
  const [selectedBrands, setSelectedBrands] = useState<string[]>(
    initialSelectedBrands
  );
  const [includeWarna, setIncludeWarna] = useState<boolean>(true);
  const [includeAcc, setIncludeAcc] = useState<boolean>(true);

  const isAllMode = selectedBrands.length === 0;
  const hasData = totalAllUnits > 0;

  const toggleBrand = (brandKey: string) => {
    setSelectedBrands((prev) => {
      if (prev.length === 0) {
        return [brandKey];
      }
      if (prev.includes(brandKey)) {
        return prev.filter((k) => k !== brandKey);
      }
      const next = [...prev, brandKey];
      return next.length >= brandOptions.length ? [] : next;
    });
  };

  const generatePdf = () => {
    if (!hasData) return null;
    return buildStokPdf({
      items,
      summary,
      tanggal,
      selectedBrands,
      includeWarna,
      includeAcc,
    });
  };

  const handleDownload = () => {
    const result = generatePdf();
    if (!result) return;
    result.doc.save(result.filename);
  };

  const handleOpenTab = () => {
    const result = generatePdf();
    if (!result) return;
    const url = URL.createObjectURL(result.blob);
    window.open(url, "_blank", "noopener,noreferrer");
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="lg"
      title="Laporan PDF Stok"
      titleIcon={<FileText className="size-4 text-brand shrink-0" />}
      ariaLabel="Laporan PDF Stok"
      closeButtonAriaLabel="Tutup"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="btn btn-secondary"
          >
            Tutup
          </button>
          <button
            type="button"
            onClick={handleOpenTab}
            disabled={!hasData}
            className="btn btn-secondary"
          >
            <ExternalLink className="size-4 shrink-0" aria-hidden="true" />
            <span>Buka PDF</span>
          </button>
          <button
            type="button"
            onClick={handleDownload}
            disabled={!hasData}
            className="btn btn-primary"
          >
            <FileDown className="size-4 shrink-0" aria-hidden="true" />
            <span>Download</span>
          </button>
        </>
      }
    >
      <Modal.Body className="space-y-4">
        {!hasData ? (
          <div className="notice notice-info">
            <AlertCircle className="size-4 shrink-0 mt-0.5" />
            <span>Belum ada data stok.</span>
          </div>
        ) : (
          <>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="field-label mb-0">Filter Brand</label>
                <span className="text-[11px] font-medium text-muted">
                  {isAllMode
                    ? "Semua Brand"
                    : `${selectedBrands.length} brand dipilih`}
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedBrands([])}
                  aria-pressed={isAllMode}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                    isAllMode
                      ? "border-brand bg-brand-soft text-brand font-semibold"
                      : "border-line bg-canvas text-ink hover:bg-subtle"
                  }`}
                >
                  {isAllMode && <Check className="size-3.5 shrink-0" />}
                  <span>Semua Brand</span>
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[11px] tabular-nums ${
                      isAllMode
                        ? "bg-brand/10 text-brand"
                        : "bg-subtle text-muted"
                    }`}
                  >
                    {totalAllUnits}
                  </span>
                </button>

                {brandOptions.map((b) => {
                  const isEmpty = b.count === 0;
                  const isSelected = selectedBrands.includes(b.key);

                  return (
                    <button
                      type="button"
                      key={b.key}
                      onClick={() => toggleBrand(b.key)}
                      aria-pressed={isSelected}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                        isSelected
                          ? "border-brand bg-brand-soft text-brand font-semibold"
                          : isEmpty
                          ? "border-line bg-surface text-faint hover:bg-subtle hover:text-muted"
                          : "border-line bg-canvas text-ink hover:bg-subtle"
                      }`}
                    >
                      {isSelected && <Check className="size-3.5 shrink-0" />}
                      <span>{b.label}</span>
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[11px] tabular-nums ${
                          isSelected
                            ? "bg-brand/10 text-brand"
                            : "bg-subtle text-muted"
                        }`}
                      >
                        {b.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-line bg-surface px-3.5 py-2.5">
              {isAllMode && totalAccUnits > 0 && (
                <label className="inline-flex items-center gap-2 text-xs text-ink cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeAcc}
                    onChange={(e) => setIncludeAcc(e.target.checked)}
                    className="checkbox"
                  />
                  <span>Sertakan Aksesoris</span>
                </label>
              )}
              <label className="inline-flex items-center gap-2 text-xs text-ink cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeWarna}
                  onChange={(e) => setIncludeWarna(e.target.checked)}
                  className="checkbox"
                />
                <span>Sertakan Rincian Warna</span>
              </label>
            </div>
          </>
        )}
      </Modal.Body>
    </Modal>
  );
}
