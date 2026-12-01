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
import { LajulBrandDoc, LajulMetrics } from "@/lib/firebase";
import { LajulStatusView } from "@/components/LajulSidebar";
import { buildLajulPdf } from "@/lib/lajulPdfHelper";
import { sortLajulBrands } from "@/lib/lajulMetricsHelper";

interface ExportLajulPdfModalProps {
  isOpen: boolean;
  onClose: () => void;
  brands: LajulBrandDoc[];
  metrics?: LajulMetrics;
  tanggal?: string;
  defaultBrand?: string;
  activeView?: LajulStatusView;
}

export default function ExportLajulPdfModal({
  isOpen,
  onClose,
  brands,
  metrics,
  tanggal,
  defaultBrand = "Semua",
  activeView = "all",
}: ExportLajulPdfModalProps) {
  const sortedBrands = useMemo(() => sortLajulBrands(brands), [brands]);

  const initialSelectedBrands = useMemo(() => {
    if (defaultBrand && defaultBrand !== "Semua" && defaultBrand !== "all") {
      const matched = sortedBrands.find(
        (b) => b.brand_key.toLowerCase() === defaultBrand.toLowerCase()
      );
      if (matched) return [matched.brand_key];
    }
    return [];
  }, [defaultBrand, sortedBrands]);

  // Empty array = "Semua Brand"
  const [selectedBrands, setSelectedBrands] = useState<string[]>(
    initialSelectedBrands
  );
  const [includeNoSell, setIncludeNoSell] = useState<boolean>(
    activeView !== "sold"
  );
  const [includeKomentar, setIncludeKomentar] = useState<boolean>(true);

  const totalTxCount = useMemo(
    () => sortedBrands.reduce((sum, b) => sum + (b.transaksi?.length || 0), 0),
    [sortedBrands]
  );

  const isAllMode = selectedBrands.length === 0;
  const hasData = sortedBrands.length > 0;

  const toggleBrand = (brandKey: string) => {
    setSelectedBrands((prev) => {
      if (prev.length === 0) {
        return [brandKey];
      }
      if (prev.includes(brandKey)) {
        return prev.filter((k) => k !== brandKey);
      }
      const next = [...prev, brandKey];
      return next.length >= sortedBrands.length ? [] : next;
    });
  };

  const generatePdf = () => {
    if (!hasData) return null;
    return buildLajulPdf({
      brands: sortedBrands,
      metrics,
      tanggal,
      selectedBrands,
      includeNoSell,
      includeKomentar,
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
      title="Laporan PDF"
      titleIcon={<FileText className="size-4 text-brand shrink-0" />}
      ariaLabel="Laporan PDF"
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
            <span>Belum ada data.</span>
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
                    {totalTxCount}
                  </span>
                </button>

                {sortedBrands.map((b) => {
                  const count = b.transaksi?.length || 0;
                  const isNoSell = b.no_sell || count === 0;
                  const isSelected = selectedBrands.includes(b.brand_key);

                  return (
                    <button
                      type="button"
                      key={b.brand_key}
                      onClick={() => toggleBrand(b.brand_key)}
                      aria-pressed={isSelected}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                        isSelected
                          ? "border-brand bg-brand-soft text-brand font-semibold"
                          : isNoSell
                          ? "border-line bg-surface text-faint hover:bg-subtle hover:text-muted"
                          : "border-line bg-canvas text-ink hover:bg-subtle"
                      }`}
                    >
                      {isSelected && <Check className="size-3.5 shrink-0" />}
                      <span>{b.brand_name}</span>
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[11px] tabular-nums ${
                          isSelected
                            ? "bg-brand/10 text-brand"
                            : "bg-subtle text-muted"
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-line bg-surface px-3.5 py-2.5">
              {(isAllMode || selectedBrands.length > 1) && (
                <label className="inline-flex items-center gap-2 text-xs text-ink cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeNoSell}
                    onChange={(e) => setIncludeNoSell(e.target.checked)}
                    className="checkbox"
                  />
                  <span>Sertakan No Sell</span>
                </label>
              )}
              <label className="inline-flex items-center gap-2 text-xs text-ink cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeKomentar}
                  onChange={(e) => setIncludeKomentar(e.target.checked)}
                  className="checkbox"
                />
                <span>Sertakan Keterangan</span>
              </label>
            </div>
          </>
        )}
      </Modal.Body>
    </Modal>
  );
}
