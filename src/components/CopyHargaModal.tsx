"use client";

import React, { useState, useMemo } from "react";
import { HargaBrandGroup, HargaDbItem, HargaTierId } from "@/lib/firebase";
import WhatsAppCopyModal, {
  WhatsAppPickerChoice,
} from "@/components/WhatsAppCopyModal";

interface CopyHargaModalProps {
  isOpen: boolean;
  onClose: () => void;
  brands: HargaBrandGroup[];
  tier: HargaTierId;
  updatedLabel?: string;
  defaultBrand?: string;
}

type HargaFormatStyle = "rincian" | "ringkas";

const FORMAT_OPTIONS = [
  { id: "rincian", label: "Rincian" },
  { id: "ringkas", label: "Ringkas" },
] as const;

export function toFullRupiah(val: number): number {
  if (!val || Number.isNaN(val)) return 0;
  return val > 0 && val < 100000 ? val * 1000 : val;
}

export function formatRupiahFull(val: number): string {
  const num = toFullRupiah(val);
  return `Rp ${num.toLocaleString("id-ID")}`;
}

export function formatRibuan(val: number): string {
  if (!val || Number.isNaN(val)) return "0";
  return val.toLocaleString("id-ID");
}

function formatItemLine(
  item: HargaDbItem,
  idx: number,
  style: HargaFormatStyle
): string {
  const titleParts = [
    item.tipe || item.nama || "-",
    item.ram ? `${item.ram}GB` : "",
  ].filter(Boolean);
  const title = titleParts.join(" ");
  const hasCashback = item.cashback > 0;
  const net = Math.max(0, item.harga - item.cashback);

  if (style === "ringkas") {
    const priceStr = formatRupiahFull(hasCashback ? net : item.harga);
    return `${idx + 1}. *${title}* — ${priceStr}${
      hasCashback ? ` _(CB ${formatRupiahFull(item.cashback)})_` : ""
    }`;
  }

  if (hasCashback) {
    return `${idx + 1}. *${title}*\n   Normal: ~${formatRupiahFull(
      item.harga
    )}~ • CB: ${formatRupiahFull(item.cashback)} • Net: *${formatRupiahFull(
      net
    )}*`;
  }

  return `${idx + 1}. *${title}* — *${formatRupiahFull(item.harga)}*`;
}

function formatHargaForWhatsApp({
  selectedBrand,
  brands,
  tier,
  updatedLabel,
  style,
}: {
  selectedBrand: string;
  brands: HargaBrandGroup[];
  tier: HargaTierId;
  updatedLabel?: string;
  style: HargaFormatStyle;
}): string {
  const tierLabel = tier === "konter" ? "KONTER" : "USER";
  const dateMeta = updatedLabel ? `Update: ${updatedLabel}` : "";
  const separator = style === "rincian" ? "\n" : "\n";

  if (selectedBrand === "all") {
    const nonEmpty = brands.filter((b) => b.detail.length > 0);
    if (nonEmpty.length === 0) return "";

    const totalItems = nonEmpty.reduce((sum, b) => sum + b.detail.length, 0);
    const meta = [dateMeta, `${totalItems} tipe`].filter(Boolean).join(" • ");

    const sections = nonEmpty.map((brand) => {
      const lines = brand.detail.map((item, idx) =>
        formatItemLine(item, idx, style)
      );
      return `*${brand.merk.toUpperCase()} (${brand.detail.length})*\n${lines.join(separator)}`;
    });

    return [
      `*DAFTAR HARGA ${tierLabel} — SEMARANG CELL*`,
      `_${meta}_`,
      "",
      sections.join("\n\n"),
    ].join("\n");
  }

  const target = brands.find(
    (b) => b.merk.toLowerCase() === selectedBrand.toLowerCase()
  );
  if (!target || target.detail.length === 0) return "";

  const meta = [dateMeta, `${target.detail.length} tipe`]
    .filter(Boolean)
    .join(" • ");
  const lines = target.detail.map((item, idx) =>
    formatItemLine(item, idx, style)
  );

  return [
    `*HARGA ${tierLabel} ${target.merk.toUpperCase()} — SEMARANG CELL*`,
    `_${meta}_`,
    "",
    lines.join(separator),
  ].join("\n");
}

export default function CopyHargaModal({
  isOpen,
  onClose,
  brands,
  tier,
  updatedLabel,
  defaultBrand = "Semua",
}: CopyHargaModalProps) {
  const initialBrand = useMemo(() => {
    if (defaultBrand && defaultBrand !== "Semua" && defaultBrand !== "all") {
      const matched = brands.find(
        (b) => b.merk.toLowerCase() === defaultBrand.toLowerCase()
      );
      if (matched) return matched.merk.toLowerCase();
    }
    return "all";
  }, [defaultBrand, brands]);

  const [selectedBrand, setSelectedBrand] = useState<string>(initialBrand);
  const [formatStyle, setFormatStyle] = useState<HargaFormatStyle>("rincian");

  const totalCount = useMemo(
    () => brands.reduce((sum, b) => sum + b.detail.length, 0),
    [brands]
  );

  const pickerChoices = useMemo<WhatsAppPickerChoice[]>(
    () => [
      { id: "all", label: "Semua Brand", count: totalCount },
      ...brands.map((b) => ({
        id: b.merk.toLowerCase(),
        label: b.merk,
        count: b.detail.length,
        muted: b.detail.length === 0,
      })),
    ],
    [brands, totalCount]
  );

  const previewText = useMemo(
    () =>
      formatHargaForWhatsApp({
        selectedBrand,
        brands,
        tier,
        updatedLabel,
        style: formatStyle,
      }),
    [selectedBrand, brands, tier, updatedLabel, formatStyle]
  );

  return (
    <WhatsAppCopyModal
      isOpen={isOpen}
      onClose={onClose}
      title="Copy Daftar Harga WA"
      subtitle={`Harga ${tier === "konter" ? "Konter" : "User"}${
        updatedLabel ? ` • ${updatedLabel}` : ""
      }`}
      ariaLabel="Copy Daftar Harga WhatsApp"
      closeButtonAriaLabel="Tutup popup copy daftar harga"
      pickerLabel="Pilih Brand"
      pickerHint="Pilih semua atau per brand"
      choices={pickerChoices}
      selectedChoice={selectedBrand}
      onSelectChoice={setSelectedBrand}
      formatOptions={FORMAT_OPTIONS}
      selectedFormat={formatStyle}
      onSelectFormat={setFormatStyle}
      previewText={previewText}
      emptyMessage="Belum ada daftar harga untuk pilihan ini."
    />
  );
}
