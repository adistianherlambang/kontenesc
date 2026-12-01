"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import Link from "next/link";
import { toBlob } from "html-to-image";
import { ArrowLeft, Copy, Check, Download, Loader2 } from "lucide-react";
import { HargaDoc, HargaTierId } from "@/lib/firebase";
import { fetchHargaCached } from "@/lib/dataCache";
import { copyImageBlobToClipboard } from "@/lib/clipboard";
import HargaPosterTemplate, {
  PosterThemeId,
} from "@/components/HargaPosterTemplate";
import LoadingPage from "@/components/LoadingPage";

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

export default function HargaPosterPreviewPage() {
  const [userDoc, setUserDoc] = useState<HargaDoc | null>(null);
  const [konterDoc, setKonterDoc] = useState<HargaDoc | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const [tier, setTier] = useState<HargaTierId>("konter");
  const [theme, setTheme] = useState<PosterThemeId>("blue");
  const [deductCashback, setDeductCashback] = useState(false);
  const [fullRupiah, setFullRupiah] = useState(false);

  const posterRef = useRef<HTMLDivElement>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let mounted = true;
    fetchHargaCached()
      .then(({ user, konter }) => {
        if (!mounted) return;
        setUserDoc(user);
        setKonterDoc(konter);
      })
      .finally(() => {
        if (mounted) setIsLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const activeDoc = tier === "konter" ? konterDoc : userDoc;
  const updatedLabel = useMemo(
    () => formatShortUpdated(activeDoc?.updated_at),
    [activeDoc?.updated_at]
  );

  const captureBlob = async () => {
    if (!posterRef.current) throw new Error("Poster belum siap");
    const blob = await toBlob(posterRef.current, {
      pixelRatio: 2,
      cacheBust: true,
    });
    if (!blob) throw new Error("Gagal render PNG");
    return blob;
  };

  const handleCopy = async () => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      const blob = await captureBlob();
      const ok = await copyImageBlobToClipboard(blob);
      if (ok) {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } finally {
      setIsExporting(false);
    }
  };

  const handleDownload = async () => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      const blob = await captureBlob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `poster-harga-${tier}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } finally {
      setIsExporting(false);
    }
  };

  if (isLoading) {
    return <LoadingPage />;
  }

  return (
    <div className="h-dvh w-full overflow-auto bg-subtle text-ink flex flex-col">
      {/* Compact Sticky Toolbar */}
      <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-line bg-canvas px-4 py-2.5 shrink-0">
        <div className="flex items-center gap-2.5">
          <Link href="/harga" className="btn btn-secondary text-xs">
            <ArrowLeft className="size-3.5" />
            <span>Kembali ke /harga</span>
          </Link>

          <div className="inline-flex rounded-xl border border-line bg-subtle p-1">
            <button
              type="button"
              onClick={() => setTier("konter")}
              className={`rounded-lg px-3 py-1 text-xs font-medium cursor-pointer ${
                tier === "konter" ? "bg-canvas text-ink shadow-xs font-semibold" : "text-muted"
              }`}
            >
              Konter
            </button>
            <button
              type="button"
              onClick={() => setTier("user")}
              className={`rounded-lg px-3 py-1 text-xs font-medium cursor-pointer ${
                tier === "user" ? "bg-canvas text-ink shadow-xs font-semibold" : "text-muted"
              }`}
            >
              User
            </button>
          </div>

          <div className="inline-flex rounded-xl border border-line bg-subtle p-1">
            {(["blue", "light", "dark"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTheme(t)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium capitalize cursor-pointer ${
                  theme === t ? "bg-canvas text-ink shadow-xs font-semibold" : "text-muted"
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          <label className="inline-flex items-center gap-1.5 text-xs text-ink cursor-pointer">
            <input
              type="checkbox"
              checked={deductCashback}
              onChange={(e) => setDeductCashback(e.target.checked)}
              className="checkbox"
            />
            <span>Net</span>
          </label>

          <label className="inline-flex items-center gap-1.5 text-xs text-ink cursor-pointer">
            <input
              type="checkbox"
              checked={fullRupiah}
              onChange={(e) => setFullRupiah(e.target.checked)}
              className="checkbox"
            />
            <span>Rp Penuh</span>
          </label>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            disabled={isExporting || !activeDoc}
            className="btn btn-secondary text-xs"
          >
            {isExporting ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : copied ? (
              <Check className="size-3.5 text-success" />
            ) : (
              <Copy className="size-3.5" />
            )}
            <span>{copied ? "Tersalin" : "Copy Gambar"}</span>
          </button>

          <button
            type="button"
            onClick={handleDownload}
            disabled={isExporting || !activeDoc}
            className="btn btn-primary text-xs"
          >
            <Download className="size-3.5" />
            <span>Download PNG</span>
          </button>
        </div>
      </header>

      {/* Poster Canvas */}
      <main className="flex-1 p-6 flex justify-center items-start">
        {activeDoc ? (
          <HargaPosterTemplate
            ref={posterRef}
            tier={tier}
            brands={activeDoc.brands}
            updatedLabel={updatedLabel}
            theme={theme}
            deductCashback={deductCashback}
            fullRupiah={fullRupiah}
          />
        ) : (
          <p className="text-xs text-muted py-12">Data harga belum tersedia.</p>
        )}
      </main>
    </div>
  );
}
