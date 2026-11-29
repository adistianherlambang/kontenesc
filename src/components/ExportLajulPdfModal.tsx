"use client";

import React, { useState, useMemo, useEffect } from "react";
import { FileDown, ExternalLink, FileText, AlertCircle } from "lucide-react";
import Modal from "@/components/Modal";
import { LajulBrandDoc, LajulMetrics } from "@/lib/firebase";
import { buildLajulPdf } from "@/lib/lajulPdfHelper";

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
  const [includeNoSell, setIncludeNoSell] = useState(true);
  const [includeKomentar, setIncludeKomentar] = useState(true);

  const pdfResult = useMemo(() => {
    if (!isOpen || brands.length === 0) return null;
    return buildLajulPdf({
      brands,
      metrics,
      tanggal,
      includeNoSell,
      includeKomentar,
    });
  }, [isOpen, brands, metrics, tanggal, includeNoSell, includeKomentar]);

  const previewUrl = useMemo(() => {
    if (!pdfResult) return "";
    return URL.createObjectURL(pdfResult.blob);
  }, [pdfResult]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleDownload = () => {
    if (!pdfResult) return;
    pdfResult.doc.save(pdfResult.filename);
  };

  const handleOpenTab = () => {
    if (!previewUrl) return;
    window.open(previewUrl, "_blank", "noopener,noreferrer");
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="3xl"
      title="Laporan PDF Penjualan"
      titleIcon={<FileText className="size-4 text-brand shrink-0" />}
      subtitle={tanggal ? `Tanggal ${tanggal}` : undefined}
      ariaLabel="Buat Laporan PDF Penjualan"
      closeButtonAriaLabel="Tutup popup laporan PDF"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2.5">
          <div className="text-xs text-muted">
            {pdfResult ? (
              <span>
                {pdfResult.pageCount} halaman A4 &middot;{" "}
                <span className="font-medium text-ink">
                  {pdfResult.filename}
                </span>
              </span>
            ) : null}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="btn btn-secondary"
            >
              Tutup
            </button>
            {previewUrl && (
              <button
                type="button"
                onClick={handleOpenTab}
                className="btn btn-secondary"
              >
                <ExternalLink className="size-4 shrink-0" aria-hidden="true" />
                <span>Buka PDF</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleDownload}
              disabled={!pdfResult}
              className="btn btn-primary"
            >
              <FileDown className="size-4 shrink-0" aria-hidden="true" />
              <span>Download PDF</span>
            </button>
          </div>
        </div>
      }
    >
      <Modal.Body className="space-y-4">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-line bg-surface px-3.5 py-2.5">
          <label className="inline-flex items-center gap-2 text-xs text-ink cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeNoSell}
              onChange={(e) => setIncludeNoSell(e.target.checked)}
              className="checkbox"
            />
            <span>Sertakan brand No Sell</span>
          </label>
          <label className="inline-flex items-center gap-2 text-xs text-ink cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeKomentar}
              onChange={(e) => setIncludeKomentar(e.target.checked)}
              className="checkbox"
            />
            <span>Sertakan keterangan (Ket)</span>
          </label>
        </div>

        {previewUrl ? (
          <div className="overflow-hidden rounded-xl border border-line bg-subtle">
            <iframe
              src={`${previewUrl}#view=FitH`}
              title="Pratinjau Laporan PDF Penjualan"
              className="h-[56dvh] min-h-[360px] w-full bg-white"
            />
          </div>
        ) : (
          <div className="notice notice-info">
            <AlertCircle className="size-4 shrink-0 mt-0.5" />
            <span>Belum ada data laporan penjualan untuk dibuat PDF.</span>
          </div>
        )}
      </Modal.Body>
    </Modal>
  );
}
