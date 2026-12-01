"use client";

import React, { useState, useMemo, useEffect, useRef } from "react";
import {
  Image as ImageIcon,
  Download,
  Copy,
  Check,
  AlertCircle,
  Loader2,
  Users,
  Store,
} from "lucide-react";
import Modal from "@/components/Modal";
import { HargaDoc, HargaTierId } from "@/lib/firebase";
import { copyImageBlobToClipboard } from "@/lib/clipboard";
import {
  PosterThemeId,
  renderHargaPosterCanvas,
} from "@/lib/hargaPosterHelper";

interface HargaPosterModalProps {
  isOpen: boolean;
  onClose: () => void;
  userDoc: HargaDoc | null;
  konterDoc: HargaDoc | null;
  defaultTier?: HargaTierId;
  defaultBrand?: string;
}

const THEME_OPTIONS: { id: PosterThemeId; label: string }[] = [
  { id: "blue", label: "Semarang Blue" },
  { id: "light", label: "Clean White" },
  { id: "dark", label: "Midnight Dark" },
];

function formatShortUpdated(raw: string | undefined): string {
  if (!raw) return "";
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return raw;
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(dt);
}

export default function HargaPosterModal({
  isOpen,
  onClose,
  userDoc,
  konterDoc,
  defaultTier = "konter",
  defaultBrand = "Semua",
}: HargaPosterModalProps) {
  const [tier, setTier] = useState<HargaTierId>(() => {
    if (defaultTier === "konter" && konterDoc) return "konter";
    if (defaultTier === "user" && userDoc) return "user";
    return konterDoc ? "konter" : "user";
  });
  const [theme, setTheme] = useState<PosterThemeId>("blue");
  const [deductCashback, setDeductCashback] = useState(false);
  const [fullRupiah, setFullRupiah] = useState(false);

  const activeDoc = tier === "konter" ? konterDoc : userDoc;

  const [selectedBrands, setSelectedBrands] = useState<string[]>(() => {
    if (defaultBrand && defaultBrand !== "Semua" && defaultBrand !== "all") {
      const targetDoc =
        (defaultTier === "konter" ? konterDoc : userDoc) ?? konterDoc ?? userDoc;
      const found = targetDoc?.brands.find(
        (b) => b.merk.toLowerCase() === defaultBrand.toLowerCase()
      );
      if (found) return [found.merk.toLowerCase()];
    }
    return [];
  });

  const [posterResult, setPosterResult] = useState<{
    url: string;
    blob: Blob;
    filename: string;
    key: string;
  } | null>(null);
  const [renderError, setRenderError] = useState<string | null>(null);

  const [copyFeedback, setCopyFeedback] = useState<{
    ok: boolean;
    message: string;
    forKey: string;
    repeat: boolean;
  } | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const updatedLabel = useMemo(
    () => formatShortUpdated(activeDoc?.updated_at),
    [activeDoc?.updated_at]
  );

  const renderKey = JSON.stringify({
    tier,
    theme,
    deductCashback,
    fullRupiah,
    selectedBrands,
    updated: activeDoc?.updated_at || "",
    brandCount: activeDoc?.brands.length || 0,
  });

  useEffect(() => {
    if (!isOpen || !activeDoc || activeDoc.brands.length === 0) return;

    let cancelled = false;
    let generatedUrl = "";

    renderHargaPosterCanvas({
      tier,
      brands: activeDoc.brands,
      updatedLabel,
      theme,
      deductCashback,
      fullRupiah,
      selectedBrands,
    })
      .then(({ blob, filename }) => {
        if (cancelled) return;
        generatedUrl = URL.createObjectURL(blob);
        setRenderError(null);
        setPosterResult({
          url: generatedUrl,
          blob,
          filename,
          key: renderKey,
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setRenderError(
          err instanceof Error ? err.message : "Gagal membuat poster."
        );
      });

    return () => {
      cancelled = true;
      if (generatedUrl) URL.revokeObjectURL(generatedUrl);
    };
  }, [
    isOpen,
    activeDoc,
    tier,
    updatedLabel,
    theme,
    deductCashback,
    fullRupiah,
    selectedBrands,
    renderKey,
  ]);

  const brands = activeDoc?.brands || [];
  const isAllBrands = selectedBrands.length === 0;
  const isRendering =
    Boolean(activeDoc && brands.length > 0) && posterResult?.key !== renderKey;

  const toggleBrand = (merk: string) => {
    const key = merk.toLowerCase();
    setSelectedBrands((prev) => {
      if (prev.length === 0) return [key];
      if (prev.includes(key)) return prev.filter((k) => k !== key);
      const next = [...prev, key];
      return next.length >= brands.length ? [] : next;
    });
  };

  const handleCopyImage = async () => {
    if (!posterResult) return;
    const ok = await copyImageBlobToClipboard(posterResult.blob);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    const message = ok
      ? "Gambar poster tersalin ke clipboard"
      : "Browser tidak mendukung salin gambar langsung, gunakan Download PNG";
    setCopyFeedback((prev) => ({
      ok,
      message,
      forKey: posterResult.key,
      repeat: Boolean(
        prev && prev.forKey === posterResult.key && prev.message === message && !prev.repeat
      ),
    }));
    copyTimerRef.current = setTimeout(() => {
      setCopyFeedback(null);
    }, 2500);
  };

  const handleDownload = () => {
    if (!posterResult) return;
    const link = document.createElement("a");
    link.href = posterResult.url;
    link.download = posterResult.filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const isCopied = Boolean(
    copyFeedback &&
      copyFeedback.ok &&
      posterResult &&
      copyFeedback.forKey === posterResult.key
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="4xl"
      title="Buat Poster Harga"
      titleIcon={<ImageIcon className="size-4 text-brand shrink-0" />}
      ariaLabel="Buat Poster Harga"
      closeButtonAriaLabel="Tutup"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2 w-full">
          <span
            role="status"
            aria-live="polite"
            className={`text-xs font-medium ${
              copyFeedback && !copyFeedback.ok ? "text-danger" : "text-success"
            }`}
          >
            {copyFeedback
              ? `${copyFeedback.message}${copyFeedback.repeat ? "\u00A0" : ""}`
              : ""}
          </span>

          <div className="flex items-center gap-2 ml-auto">
            <button type="button" onClick={onClose} className="btn btn-secondary">
              Tutup
            </button>
            <button
              type="button"
              onClick={handleCopyImage}
              aria-disabled={!posterResult}
              className={`btn btn-secondary ${
                !posterResult ? "opacity-50 cursor-not-allowed" : ""
              }`}
            >
              {isCopied ? (
                <Check className="size-4 text-success shrink-0" />
              ) : (
                <Copy className="size-4 shrink-0" />
              )}
              <span>{isCopied ? "Tersalin" : "Copy Gambar"}</span>
            </button>
            <button
              type="button"
              onClick={handleDownload}
              disabled={!posterResult}
              className="btn btn-primary"
            >
              <Download className="size-4 shrink-0" />
              <span>Download PNG</span>
            </button>
          </div>
        </div>
      }
    >
      <Modal.Body className="space-y-4">
        {/* Controls Row: Tier + Theme + Format Options */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Pilih daftar harga poster"
            className="inline-flex rounded-xl border border-line bg-subtle p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tier === "konter"}
              disabled={!konterDoc}
              onClick={() => setTier("konter")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer disabled:opacity-40 ${
                tier === "konter"
                  ? "bg-canvas text-ink shadow-xs font-semibold"
                  : "text-muted hover:text-ink"
              }`}
            >
              <Store className="size-3.5" />
              <span>Konter</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tier === "user"}
              disabled={!userDoc}
              onClick={() => setTier("user")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer disabled:opacity-40 ${
                tier === "user"
                  ? "bg-canvas text-ink shadow-xs font-semibold"
                  : "text-muted hover:text-ink"
              }`}
            >
              <Users className="size-3.5" />
              <span>User</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {THEME_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTheme(opt.id)}
                aria-pressed={theme === opt.id}
                className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  theme === opt.id
                    ? "border-brand bg-brand-soft text-brand font-semibold"
                    : "border-line bg-canvas text-ink hover:bg-subtle"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Brand Multi-Select Pills */}
        {brands.length > 0 && (
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="field-label mb-0">Filter Brand</label>
              <span className="text-[11px] font-medium text-muted">
                {isAllBrands
                  ? "Semua Brand"
                  : `${selectedBrands.length} brand dipilih`}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedBrands([])}
                aria-pressed={isAllBrands}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  isAllBrands
                    ? "border-brand bg-brand-soft text-brand font-semibold"
                    : "border-line bg-canvas text-ink hover:bg-subtle"
                }`}
              >
                {isAllBrands && <Check className="size-3 shrink-0" />}
                <span>Semua</span>
              </button>
              {brands.map((b) => {
                const key = b.merk.toLowerCase();
                const isSelected = selectedBrands.includes(key);
                return (
                  <button
                    key={b.merk}
                    type="button"
                    onClick={() => toggleBrand(b.merk)}
                    aria-pressed={isSelected}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                      isSelected
                        ? "border-brand bg-brand-soft text-brand font-semibold"
                        : "border-line bg-canvas text-ink hover:bg-subtle"
                    }`}
                  >
                    {isSelected && <Check className="size-3 shrink-0" />}
                    <span>{b.merk}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Display Checkboxes */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-line bg-surface px-3.5 py-2.5">
          <label className="inline-flex items-center gap-2 text-xs text-ink cursor-pointer select-none">
            <input
              type="checkbox"
              checked={deductCashback}
              onChange={(e) => setDeductCashback(e.target.checked)}
              className="checkbox"
            />
            <span>Tampilkan Harga Net (Potong Cashback)</span>
          </label>
          <label className="inline-flex items-center gap-2 text-xs text-ink cursor-pointer select-none">
            <input
              type="checkbox"
              checked={fullRupiah}
              onChange={(e) => setFullRupiah(e.target.checked)}
              className="checkbox"
            />
            <span>Format Rupiah Penuh (1.950.000)</span>
          </label>
        </div>

        {/* Poster Preview */}
        {renderError ? (
          <div className="notice notice-danger text-xs">
            <AlertCircle className="size-4 shrink-0" />
            <span>{renderError}</span>
          </div>
        ) : !activeDoc || brands.length === 0 ? (
          <div className="notice notice-info text-xs">
            <AlertCircle className="size-4 shrink-0" />
            <span>Belum ada data harga untuk dirender menjadi poster.</span>
          </div>
        ) : (
          <div className="relative rounded-xl border border-line bg-subtle p-3 max-h-[55dvh] overflow-auto">
            {isRendering && (
              <div className="flex items-center justify-center gap-2 py-3 text-xs text-muted">
                <Loader2 className="size-4 animate-spin text-brand" />
                <span>Merender poster resolusi tinggi...</span>
              </div>
            )}
            {posterResult && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={posterResult.url}
                alt={`Preview Poster Harga ${tier}`}
                className="w-full h-auto rounded-lg border border-line/60 shadow-sm block"
              />
            )}
          </div>
        )}
      </Modal.Body>
    </Modal>
  );
}
