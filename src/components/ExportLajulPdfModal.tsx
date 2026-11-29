"use client";

import React, { useState, useMemo } from "react";
import { FileDown, ExternalLink, FileText, AlertCircle } from "lucide-react";
import Modal from "@/components/Modal";
import { LajulBrandDoc, LajulMetrics } from "@/lib/firebase";
import { buildLajulPdf } from "@/lib/lajulPdfHelper";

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

interface ExportLajulPdfModalProps {
  isOpen: boolean;
  onClose: () => void;
  brands: LajulBrandDoc[];
  metrics?: LajulMetrics;
  tanggal?: string;
}

export default function ExportLajulPdfModal({
  isOpen,
  onClose,
  brands,
  metrics,
  tanggal,
}: ExportLajulPdfModalProps) {
  const [selectedBrand, setSelectedBrand] = useState<string>("all");
  const [includeNoSell, setIncludeNoSell] = useState<boolean>(true);
  const [includeKomentar, setIncludeKomentar] = useState<boolean>(true);

  const sortedBrands = useMemo(() => {
    return [...brands].sort((a, b) => {
      const idxA = ORDERED_BRAND_KEYS.indexOf(a.brand_key.toLowerCase());
      const idxB = ORDERED_BRAND_KEYS.indexOf(b.brand_key.toLowerCase());
      return (idxA === -1 ? 99 : idxA) - (idxB === -1 ? 99 : idxB);
    });
  }, [brands]);

  const totalTxCount = useMemo(
    () => sortedBrands.reduce((sum, b) => sum + (b.transaksi?.length || 0), 0),
    [sortedBrands]
  );

  const hasData = sortedBrands.length > 0;

  const generatePdf = () => {
    if (!hasData) return null;
    return buildLajulPdf({
      brands: sortedBrands,
      metrics,
      tanggal,
      selectedBrand,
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
              <label className="field-label">Pilih Brand</label>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedBrand("all")}
                  aria-pressed={selectedBrand === "all"}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                    selectedBrand === "all"
                      ? "border-brand bg-brand-soft text-brand font-semibold"
                      : "border-line bg-canvas text-ink hover:bg-subtle"
                  }`}
                >
                  <span>Semua Brand</span>
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[11px] tabular-nums ${
                      selectedBrand === "all"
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
                  const isSelected = selectedBrand === b.brand_key;

                  return (
                    <button
                      type="button"
                      key={b.brand_key}
                      onClick={() => setSelectedBrand(b.brand_key)}
                      aria-pressed={isSelected}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                        isSelected
                          ? "border-brand bg-brand-soft text-brand font-semibold"
                          : isNoSell
                          ? "border-line bg-surface text-faint hover:bg-subtle hover:text-muted"
                          : "border-line bg-canvas text-ink hover:bg-subtle"
                      }`}
                    >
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
              {selectedBrand === "all" && (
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
