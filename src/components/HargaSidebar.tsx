"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Layers,
  Tag,
  Circle,
  Cloud,
  CloudOff,
  X,
  Copy,
  RefreshCw,
  Users,
  Store,
  Image as ImageIcon,
} from "lucide-react";
import { HargaBrandGroup, HargaDoc, HargaTierId } from "@/lib/firebase";
import CopyHargaModal from "@/components/CopyHargaModal";
import HargaPosterModal from "@/components/HargaPosterModal";

export type HargaStatusView = "all" | "cashback" | "normal";

interface HargaSidebarProps {
  activeTier: HargaTierId;
  onSelectTier: (tier: HargaTierId) => void;
  userDoc: HargaDoc | null;
  konterDoc: HargaDoc | null;
  activeView: HargaStatusView;
  onSelectView: (view: HargaStatusView) => void;
  totalCount: number;
  cashbackCount: number;
  normalCount: number;
  brands: HargaBrandGroup[];
  selectedBrand: string;
  onSelectBrand: (brandName: string) => void;
  sourceFile?: string;
  updatedLabel?: string;
  firebaseStatus: "connected" | "offline" | "syncing";
  onRefresh?: () => void;
  isRefreshing?: boolean;
  isOpenMobile: boolean;
  onCloseMobile: () => void;
}

export default function HargaSidebar({
  activeTier,
  onSelectTier,
  userDoc,
  konterDoc,
  activeView,
  onSelectView,
  totalCount,
  cashbackCount,
  normalCount,
  brands,
  selectedBrand,
  onSelectBrand,
  sourceFile,
  updatedLabel,
  firebaseStatus,
  onRefresh,
  isRefreshing = false,
  isOpenMobile,
  onCloseMobile,
}: HargaSidebarProps) {
  const [isCopyModalOpen, setIsCopyModalOpen] = useState(false);
  const [isPosterModalOpen, setIsPosterModalOpen] = useState(false);

  const views: {
    id: HargaStatusView;
    label: string;
    icon: typeof Layers;
    count: number;
  }[] = [
    { id: "all", label: "Semua tipe", icon: Layers, count: totalCount },
    { id: "cashback", label: "Ada cashback", icon: Tag, count: cashbackCount },
    { id: "normal", label: "Harga normal", icon: Circle, count: normalCount },
  ];

  const pick = (fn: () => void) => () => {
    fn();
    onCloseMobile();
  };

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
              <p className="truncate text-xs text-muted">Daftar Harga</p>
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
          {/* Jenis Harga */}
          <div className="space-y-2">
            <p className="section-label">Jenis Harga</p>
            <div
              role="tablist"
              aria-label="Jenis daftar harga"
              className="grid grid-cols-2 rounded-xl border border-line bg-canvas p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTier === "user"}
                onClick={pick(() => onSelectTier("user"))}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  activeTier === "user"
                    ? "bg-subtle text-ink font-semibold"
                    : "text-muted hover:text-ink"
                }`}
              >
                <Users className="size-3.5 shrink-0" />
                <span>User</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTier === "konter"}
                onClick={pick(() => onSelectTier("konter"))}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  activeTier === "konter"
                    ? "bg-subtle text-ink font-semibold"
                    : "text-muted hover:text-ink"
                }`}
              >
                <Store className="size-3.5 shrink-0" />
                <span>Konter</span>
              </button>
            </div>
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
                <span className="nav-count">{totalCount}</span>
              </button>

              {brands.map((b) => {
                const count = b.detail.length;
                const key = b.merk.toLowerCase();
                return (
                  <button
                    type="button"
                    key={key}
                    data-active={selectedBrand.toLowerCase() === key}
                    onClick={pick(() => onSelectBrand(key))}
                    className="nav-item"
                  >
                    <span
                      className={`size-2.5 shrink-0 rounded-full ring-1 ring-black/10 ${
                        count > 0 ? "bg-success" : "bg-line-strong"
                      }`}
                    />
                    <span className="truncate flex-1 text-left">
                      {b.merk}
                    </span>
                    <span className="nav-count">{count}</span>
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
                  setIsPosterModalOpen(true);
                }}
                className="nav-item"
              >
                <ImageIcon className="size-4 shrink-0" />
                <span className="truncate">Buat Poster</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onCloseMobile();
                  setIsCopyModalOpen(true);
                }}
                className="nav-item"
              >
                <Copy className="size-4 shrink-0" />
                <span className="truncate">Copy Daftar Harga WA</span>
              </button>
            </div>
          </nav>
        </div>

        {/* Footer */}
        <div className="shrink-0 space-y-3 border-t border-line p-3">
          <div className="px-2.5 space-y-1">
            <div className="flex items-baseline justify-between">
              <span className="text-xs font-medium text-muted">Total tipe</span>
              <span className="text-xs font-semibold text-ink">
                {totalCount} unit
              </span>
            </div>
            {sourceFile && (
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[11px] text-faint shrink-0">Sumber</span>
                <span className="text-[11px] text-muted truncate text-right">
                  {sourceFile}
                </span>
              </div>
            )}
            {updatedLabel && (
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[11px] text-faint shrink-0">Update</span>
                <span className="text-[11px] text-muted truncate text-right">
                  {updatedLabel}
                </span>
              </div>
            )}
          </div>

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
        <CopyHargaModal
          isOpen={true}
          onClose={() => setIsCopyModalOpen(false)}
          brands={brands}
          tier={activeTier}
          updatedLabel={updatedLabel}
          defaultBrand={selectedBrand}
        />
      )}

      {isPosterModalOpen && (
        <HargaPosterModal
          isOpen={true}
          onClose={() => setIsPosterModalOpen(false)}
          userDoc={userDoc}
          konterDoc={konterDoc}
          defaultTier={activeTier}
          defaultBrand={selectedBrand}
        />
      )}
    </>
  );
}
