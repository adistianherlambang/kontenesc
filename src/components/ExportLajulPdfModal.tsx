"use client";

import React, { useMemo, useEffect } from "react";
import { FileDown, FileText, AlertCircle } from "lucide-react";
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
  const pdfResult = useMemo(() => {
    if (!isOpen || brands.length === 0) return null;
    return buildLajulPdf({
      brands,
      metrics,
      tanggal,
      includeNoSell: true,
      includeKomentar: true,
    });
  }, [isOpen, brands, metrics, tanggal]);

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

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="3xl"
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
            onClick={handleDownload}
            disabled={!pdfResult}
            className="btn btn-primary"
          >
            <FileDown className="size-4 shrink-0" aria-hidden="true" />
            <span>Download</span>
          </button>
        </>
      }
    >
      <Modal.Body>
        {previewUrl ? (
          <div className="overflow-hidden rounded-xl border border-line bg-subtle">
            <iframe
              src={`${previewUrl}#view=FitH`}
              title="Pratinjau PDF"
              className="h-[62dvh] min-h-[380px] w-full bg-white"
            />
          </div>
        ) : (
          <div className="notice notice-info">
            <AlertCircle className="size-4 shrink-0 mt-0.5" />
            <span>Belum ada data.</span>
          </div>
        )}
      </Modal.Body>
    </Modal>
  );
}
