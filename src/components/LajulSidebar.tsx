"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Layers,
  CheckCircle2,
  Circle,
  Cloud,
  CloudOff,
  X,
  Copy,
  FileDown,
  RefreshCw,
  Calendar,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { LajulBrandDoc, LajulMetrics } from "@/lib/firebase";
import {
  formatDayLabelId,
  formatMonthLabelId,
  shiftDateIso,
  shiftMonthIso,
} from "@/lib/lajulMetricsHelper";
import CopyLajulModal from "@/components/CopyLajulModal";
import ExportLajulPdfModal from "@/components/ExportLajulPdfModal";

export type LajulStatusView = "all" | "sold" | "nosell";
export type HistoryFilterMode = "day" | "month";

interface LajulSidebarProps {
  filterMode: HistoryFilterMode;
  onChangeFilterMode: (mode: HistoryFilterMode) => void;
  selectedDate: string;
  onSelectDate: (dateIso: string) => void;
  selectedMonth: string;
  onSelectMonth: (monthIso: string) => void;
  monthDayCount?: number;
  activeView: LajulStatusView;
  onSelectView: (view: LajulStatusView) => void;
  totalBrandsCount: number;
  soldBrandsCount: number;
  noSellBrandsCount: number;
  brands: LajulBrandDoc[];
  selectedBrand: string;
  onSelectBrand: (brandKey: string) => void;
  totalTxCount: number;
  metrics?: LajulMetrics;
  tanggal?: string;
  firebaseStatus: "connected" | "offline" | "syncing";
  onRefresh?: () => void;
  isRefreshing?: boolean;
  isOpenMobile: boolean;
  onCloseMobile: () => void;
}

export default function LajulSidebar({
  filterMode,
  onChangeFilterMode,
  selectedDate,
  onSelectDate,
  selectedMonth,
  onSelectMonth,
  monthDayCount = 0,
  activeView,
  onSelectView,
  totalBrandsCount,
  soldBrandsCount,
  noSellBrandsCount,
  brands,
  selectedBrand,
  onSelectBrand,
  totalTxCount,
  metrics,
  tanggal,
  firebaseStatus,
  onRefresh,
  isRefreshing = false,
  isOpenMobile,
  onCloseMobile,
}: LajulSidebarProps) {
  const [isCopyModalOpen, setIsCopyModalOpen] = useState(false);
  const [isPdfModalOpen, setIsPdfModalOpen] = useState(false);

  const views: {
    id: LajulStatusView;
    label: string;
    icon: typeof Layers;
    count: number;
  }[] = [
    { id: "all", label: "Semua brand", icon: Layers, count: totalBrandsCount },
    {
      id: "sold",
      label: "Ada penjualan",
      icon: CheckCircle2,
      count: soldBrandsCount,
    },
    { id: "nosell", label: "No sell", icon: Circle, count: noSellBrandsCount },
  ];

  const pick = (fn: () => void) => () => {
    fn();
    onCloseMobile();
  };

  const activePeriodLabel =
    filterMode === "day"
      ? formatDayLabelId(selectedDate)
      : formatMonthLabelId(selectedMonth);

  return (
    <>
      {isOpenMobile && (
        <div
          onClick={onCloseMobile}
          className="fixed inset-0 z-40 bg-ink/30 md:hidden"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex h-full w-64 shrink-0 flex-col border-r border-line bg-surface
          transition-transform duration-200 md:static md:translate-x-0
          ${
            isOpenMobile
              ? "translate-x-0 pointer-events-auto"
              : "-translate-x-full max-md:pointer-events-none md:pointer-events-auto"
          }`}
      >
        {/* Brand header */}
        <div className="flex min-h-14 sm:min-h-[62px] shrink-0 items-center justify-between border-b border-line px-4 sm:px-5">
          <Link
            href="/"
            className="flex min-w-0 items-center gap-2.5 group"
            title="Kembali ke Beranda"
          >
            <ArrowLeft className="size-4 shrink-0 text-muted group-hover:text-ink transition-colors" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-ink">
                Semarang Cell
              </p>
              <p className="truncate text-xs text-muted">Riwayat Penjualan</p>
            </div>
          </Link>
          <button
            type="button"
            onClick={onCloseMobile}
            className="btn btn-ghost btn-icon md:hidden"
            aria-label="Tutup menu"
          >
            <X className="size-5" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
          {/* Periode Filter: Per Hari / Per Bulan */}
          <div className="space-y-2.5">
            <p className="section-label">Periode</p>

            <div
              role="tablist"
              aria-label="Mode filter periode"
              className="grid grid-cols-2 rounded-xl border border-line bg-canvas p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={filterMode === "day"}
                onClick={() => onChangeFilterMode("day")}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  filterMode === "day"
                    ? "bg-subtle text-ink font-semibold"
                    : "text-muted hover:text-ink"
                }`}
              >
                <Calendar className="size-3.5 shrink-0" />
                <span>Per Hari</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={filterMode === "month"}
                onClick={() => onChangeFilterMode("month")}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  filterMode === "month"
                    ? "bg-subtle text-ink font-semibold"
                    : "text-muted hover:text-ink"
                }`}
              >
                <CalendarDays className="size-3.5 shrink-0" />
                <span>Per Bulan</span>
              </button>
            </div>

            {filterMode === "day" ? (
              <div className="space-y-1.5">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onSelectDate(shiftDateIso(selectedDate, -1))}
                    aria-label="Hari sebelumnya"
                    title="Hari sebelumnya"
                    className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-line bg-canvas text-muted hover:bg-subtle hover:text-ink cursor-pointer"
                  >
                    <ChevronLeft className="size-4" />
                  </button>
                  <input
                    type="date"
                    aria-label="Pilih tanggal"
                    value={selectedDate}
                    onChange={(e) => {
                      if (e.target.value) onSelectDate(e.target.value);
                    }}
                    className="input h-8 min-w-0 flex-1 px-2 py-1 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => onSelectDate(shiftDateIso(selectedDate, 1))}
                    aria-label="Hari berikutnya"
                    title="Hari berikutnya"
                    className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-line bg-canvas text-muted hover:bg-subtle hover:text-ink cursor-pointer"
                  >
                    <ChevronRight className="size-4" />
                  </button>
                </div>
                <p className="px-1 text-[11px] font-medium text-ink">
                  {formatDayLabelId(selectedDate)}
                </p>
              </div>
            ) : (
              <div className="space-y-1.5">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      onSelectMonth(shiftMonthIso(selectedMonth, -1))
                    }
                    aria-label="Bulan sebelumnya"
                    title="Bulan sebelumnya"
                    className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-line bg-canvas text-muted hover:bg-subtle hover:text-ink cursor-pointer"
                  >
                    <ChevronLeft className="size-4" />
                  </button>
                  <input
                    type="month"
                    aria-label="Pilih bulan"
                    value={selectedMonth}
                    onChange={(e) => {
                      if (e.target.value) onSelectMonth(e.target.value);
                    }}
                    className="input h-8 min-w-0 flex-1 px-2 py-1 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onSelectMonth(shiftMonthIso(selectedMonth, 1))
                    }
                    aria-label="Bulan berikutnya"
                    title="Bulan berikutnya"
                    className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-line bg-canvas text-muted hover:bg-subtle hover:text-ink cursor-pointer"
                  >
                    <ChevronRight className="size-4" />
                  </button>
                </div>
                <p className="px-1 text-[11px] font-medium text-ink">
                  {formatMonthLabelId(selectedMonth)}
                  <span className="ml-1.5 font-normal text-muted">
                    ({monthDayCount} hari)
                  </span>
                </p>
              </div>
            )}
          </div>

          <nav>
            <p className="section-label">Status</p>
            <div className="space-y-1">
              {views.map(({ id, label, icon: Icon, count }) => (
                <button
                  type="button"
                  key={id}
                  data-active={activeView === id}
                  onClick={pick(() => onSelectView(id))}
                  className="nav-item"
                >
                  <Icon className="size-4 shrink-0" />
                  <span className="truncate">{label}</span>
                  <span className="nav-count">{count}</span>
                </button>
              ))}
            </div>
          </nav>

          <nav>
            <p className="section-label">Brand</p>
            <div className="space-y-1">
              <button
                type="button"
                data-active={selectedBrand === "Semua"}
                onClick={pick(() => onSelectBrand("Semua"))}
                className="nav-item"
              >
                <span className="size-2.5 shrink-0 rounded-full bg-line-strong" />
                <span className="truncate">Semua brand</span>
                <span className="nav-count">{totalTxCount}</span>
              </button>

              {brands.map((b) => {
                const txCount = b.transaksi?.length || 0;
                const isSold = !b.no_sell && txCount > 0;
                return (
                  <button
                    type="button"
                    key={b.brand_key}
                    data-active={selectedBrand === b.brand_key}
                    onClick={pick(() => onSelectBrand(b.brand_key))}
                    className="nav-item"
                  >
                    <span
                      className={`size-2.5 shrink-0 rounded-full ring-1 ring-black/10 ${
                        isSold ? "bg-success" : "bg-line-strong"
                      }`}
                    />
                    <span className="truncate flex-1 text-left">
                      {b.brand_name}
                    </span>
                    <span className="nav-count">{txCount}</span>
                  </button>
                );
              })}
            </div>
          </nav>

          <nav>
            <p className="section-label">Tools</p>
            <div className="space-y-1">
              <button
                type="button"
                onClick={() => {
                  onCloseMobile();
                  setIsCopyModalOpen(true);
                }}
                className="nav-item"
              >
                <Copy className="size-4 shrink-0" />
                <span className="truncate">Copy Laporan WhatsApp</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onCloseMobile();
                  setIsPdfModalOpen(true);
                }}
                className="nav-item"
              >
                <FileDown className="size-4 shrink-0" />
                <span className="truncate">Buat Laporan PDF</span>
              </button>
            </div>
          </nav>
        </div>

        {/* Footer */}
        <div className="shrink-0 space-y-3 border-t border-line p-3">
          {metrics && (
            <div className="px-2.5 space-y-1">
              <div className="flex items-baseline justify-between">
                <span className="text-xs font-medium text-muted">
                  Unit terjual
                </span>
                <span className="text-xs font-semibold text-ink">
                  {metrics.unit_terjual} unit
                </span>
              </div>
              <div className="flex items-baseline justify-between">
                <span className="text-xs font-medium text-muted">
                  Total payment
                </span>
                <span className="text-xs font-semibold text-ink">
                  {metrics.total_payment}
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[11px] text-faint shrink-0">Periode</span>
                <span className="text-[11px] text-muted truncate text-right">
                  {tanggal || activePeriodLabel}
                </span>
              </div>
            </div>
          )}

          <div className="flex items-center gap-2 px-2.5 py-1 text-xs text-muted select-none">
            {firebaseStatus === "connected" ? (
              <Cloud className="size-4 shrink-0 text-success" />
            ) : (
              <CloudOff className="size-4 shrink-0" />
            )}
            <span className="truncate">Status sinkronisasi</span>
            <span className="ml-auto text-[11px] text-faint">
              {firebaseStatus === "connected"
                ? "Cloud"
                : firebaseStatus === "syncing"
                ? "…"
                : "Lokal"}
            </span>
            {onRefresh && (
              <button
                type="button"
                onClick={onRefresh}
                disabled={isRefreshing}
                title="Muat ulang data dari server"
                aria-label="Muat ulang data dari server"
                className="p-1 -mr-1 rounded-md text-faint hover:text-ink hover:bg-subtle transition-colors cursor-pointer disabled:opacity-50"
              >
                <RefreshCw
                  className={`size-3.5 ${isRefreshing ? "animate-spin" : ""}`}
                />
              </button>
            )}
          </div>
        </div>
      </aside>

      {isCopyModalOpen && (
        <CopyLajulModal
          isOpen={true}
          onClose={() => setIsCopyModalOpen(false)}
          brands={brands}
          metrics={metrics}
          tanggal={activePeriodLabel}
          defaultBrand={selectedBrand}
          activeView={activeView}
        />
      )}

      {isPdfModalOpen && (
        <ExportLajulPdfModal
          isOpen={true}
          onClose={() => setIsPdfModalOpen(false)}
          brands={brands}
          metrics={metrics}
          tanggal={activePeriodLabel}
        />
      )}
    </>
  );
}
