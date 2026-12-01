"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import { Menu, Search, X, LayoutGrid, AlignJustify, Tag } from "lucide-react";
import { HargaDoc, HargaTierId } from "@/lib/firebase";
import { fetchHargaCached } from "@/lib/dataCache";
import { formatRupiahFull } from "@/components/CopyHargaModal";
import HargaSidebar, { HargaStatusView } from "@/components/HargaSidebar";
import StoreSecurityGate from "@/components/StoreSecurityGate";
import LoadingPage from "@/components/LoadingPage";

function formatUpdatedDate(raw: string | undefined): string {
  if (!raw) return "";
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return raw;
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(dt);
}

export default function HargaPage() {
  const [userDoc, setUserDoc] = useState<HargaDoc | null>(null);
  const [konterDoc, setKonterDoc] = useState<HargaDoc | null>(null);
  const [activeTier, setActiveTier] = useState<HargaTierId>("user");

  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [firebaseStatus, setFirebaseStatus] = useState<
    "connected" | "offline" | "syncing"
  >("offline");

  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [activeView, setActiveView] = useState<HargaStatusView>("all");
  const [selectedBrand, setSelectedBrand] = useState<string>("Semua");
  const [viewMode, setViewMode] = useState<"grid" | "table">("table");
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    let isMounted = true;
    const safetyTimer = setTimeout(() => {
      if (isMounted) setIsLoading(false);
    }, 10000);

    const handleOnline = () => {
      setFirebaseStatus((prev) => (prev === "offline" ? "connected" : prev));
    };
    const handleOffline = () => setFirebaseStatus("offline");
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    fetchHargaCached()
      .then(({ user, konter }) => {
        if (!isMounted) return;
        setUserDoc(user);
        setKonterDoc(konter);
        setFirebaseStatus(
          typeof window !== "undefined" && !window.navigator.onLine
            ? "offline"
            : "connected"
        );
      })
      .catch(() => {
        if (!isMounted) return;
        if (typeof window !== "undefined" && !window.navigator.onLine) {
          setFirebaseStatus("offline");
        }
      })
      .finally(() => {
        if (!isMounted) return;
        clearTimeout(safetyTimer);
        setIsLoading(false);
      });

    return () => {
      isMounted = false;
      clearTimeout(safetyTimer);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    setFirebaseStatus("syncing");
    try {
      const { user, konter } = await fetchHargaCached(true);
      setUserDoc(user);
      setKonterDoc(konter);
      setFirebaseStatus(
        typeof window !== "undefined" && !window.navigator.onLine
          ? "offline"
          : "connected"
      );
    } catch {
      if (typeof window !== "undefined" && !window.navigator.onLine) {
        setFirebaseStatus("offline");
      }
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  const activeDoc = activeTier === "konter" ? konterDoc : userDoc;

  const totalCount = useMemo(() => {
    if (!activeDoc) return 0;
    return activeDoc.brands.reduce((sum, b) => sum + b.detail.length, 0);
  }, [activeDoc]);

  const cashbackCount = useMemo(() => {
    if (!activeDoc) return 0;
    return activeDoc.brands.reduce(
      (sum, b) => sum + b.detail.filter((d) => d.cashback > 0).length,
      0
    );
  }, [activeDoc]);

  const normalCount = totalCount - cashbackCount;

  const filteredBrands = useMemo(() => {
    const allBrands = activeDoc?.brands || [];
    const q = searchQuery.toLowerCase().trim();

    return allBrands
      .filter((brand) => {
        if (
          selectedBrand !== "Semua" &&
          brand.merk.toLowerCase() !== selectedBrand.toLowerCase()
        ) {
          return false;
        }
        return true;
      })
      .map((brand) => {
        const filteredDetail = brand.detail.filter((item) => {
          if (activeView === "cashback" && item.cashback <= 0) return false;
          if (activeView === "normal" && item.cashback > 0) return false;
          if (!q) return true;
          return (
            brand.merk.toLowerCase().includes(q) ||
            item.tipe.toLowerCase().includes(q) ||
            (item.nama || "").toLowerCase().includes(q) ||
            item.ram.toLowerCase().includes(q)
          );
        });
        return {
          ...brand,
          detail: filteredDetail,
        };
      })
      .filter((brand) => brand.detail.length > 0);
  }, [activeDoc, activeView, selectedBrand, searchQuery]);

  const viewTitle = useMemo(() => {
    if (selectedBrand !== "Semua") {
      const found = activeDoc?.brands.find(
        (b) => b.merk.toLowerCase() === selectedBrand.toLowerCase()
      );
      if (found) return found.merk;
    }
    switch (activeView) {
      case "cashback":
        return "Promo Cashback";
      case "normal":
        return "Harga Normal";
      default:
        return "Semua Daftar Harga";
    }
  }, [activeView, selectedBrand, activeDoc]);

  const updatedLabel = useMemo(
    () => formatUpdatedDate(activeDoc?.updated_at),
    [activeDoc?.updated_at]
  );

  const resetFilters = () => {
    setSearchQuery("");
    setSelectedBrand("Semua");
    setActiveView("all");
  };

  return (
    <StoreSecurityGate pageTitle="Daftar Harga">
      {isLoading ? (
        <LoadingPage />
      ) : (
        <div className="h-dvh w-full overflow-hidden flex bg-white text-[#18181B] font-sans">
          <HargaSidebar
            activeTier={activeTier}
            onSelectTier={setActiveTier}
            userDoc={userDoc}
            konterDoc={konterDoc}
            activeView={activeView}
            onSelectView={setActiveView}
            totalCount={totalCount}
            cashbackCount={cashbackCount}
            normalCount={normalCount}
            brands={activeDoc?.brands || []}
            selectedBrand={selectedBrand}
            onSelectBrand={setSelectedBrand}
            sourceFile={activeDoc?.source_file}
            updatedLabel={updatedLabel}
            firebaseStatus={firebaseStatus}
            onRefresh={handleRefresh}
            isRefreshing={isRefreshing}
            isOpenMobile={isMobileSidebarOpen}
            onCloseMobile={() => setIsMobileSidebarOpen(false)}
          />

          <main className="flex-1 min-w-0 flex flex-col h-full overflow-hidden bg-white">
            {/* Top Header — matches /lajul and /konten */}
            <header className="min-h-[60px] sm:min-h-[62px] px-4 sm:px-8 py-2.5 border-b border-[#ECEBE8] flex flex-wrap items-center justify-between gap-2.5 sm:gap-4 shrink-0 bg-white">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setIsMobileSidebarOpen(true)}
                  aria-label="Buka menu navigasi"
                  className="md:hidden -ml-1 p-2.5 min-w-[42px] min-h-[42px] flex items-center justify-center text-gray-700 hover:text-gray-900 rounded-xl hover:bg-gray-100 active:bg-gray-200 cursor-pointer transition-colors"
                >
                  <Menu className="w-5 h-5" />
                </button>

                <div className="min-w-0">
                  <h2 className="text-sm sm:text-base font-bold text-[#18181B] truncate">
                    {viewTitle}
                  </h2>
                  <p className="text-[11px] font-medium text-muted truncate">
                    Harga {activeTier === "konter" ? "Konter" : "User"}
                    {updatedLabel ? ` · ${updatedLabel}` : ""}
                  </p>
                </div>
              </div>

              {/* Center Search Input (Desktop) */}
              <div className="relative flex-1 max-w-sm hidden sm:block">
                <Search className="w-4 h-4 text-[#A1A1AA] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari tipe, RAM, brand..."
                  className="w-full pl-10 pr-9 py-2 rounded-xl text-xs bg-[#F4F4F6] border border-transparent focus:border-[#D4D4D8] focus:bg-white text-[#18181B] placeholder-[#A1A1AA] outline-none transition-all"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label="Hapus pencarian"
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[#A1A1AA] hover:text-[#18181B] hover:bg-black/5 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Right Actions: View switch */}
              <div className="flex items-center gap-2 shrink-0">
                <div className="flex items-center p-1 bg-[#F0F0F2] rounded-xl border border-[#E4E4E7]">
                  <button
                    type="button"
                    onClick={() => setViewMode("table")}
                    className={`p-2 sm:p-1.5 min-w-[38px] min-h-[36px] sm:min-w-[32px] sm:min-h-[32px] flex items-center justify-center rounded-lg text-xs transition-colors cursor-pointer ${
                      viewMode === "table"
                        ? "bg-white text-[#18181B] shadow-2xs font-semibold"
                        : "text-[#71717A] hover:text-[#18181B]"
                    }`}
                    title="Tampilan Tabel"
                    aria-label="Tampilan Tabel"
                  >
                    <AlignJustify className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("grid")}
                    className={`p-2 sm:p-1.5 min-w-[38px] min-h-[36px] sm:min-w-[32px] sm:min-h-[32px] flex items-center justify-center rounded-lg text-xs transition-colors cursor-pointer ${
                      viewMode === "grid"
                        ? "bg-white text-[#18181B] shadow-2xs font-semibold"
                        : "text-[#71717A] hover:text-[#18181B]"
                    }`}
                    title="Tampilan Kartu"
                    aria-label="Tampilan Kartu"
                  >
                    <LayoutGrid className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Mobile Tier + Status Bar */}
              <div className="flex items-center gap-2 w-full md:hidden">
                <div className="inline-flex rounded-xl bg-[#F4F4F6] p-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setActiveTier("user")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      activeTier === "user"
                        ? "bg-white text-[#18181B] shadow-2xs"
                        : "text-[#71717A]"
                    }`}
                  >
                    User
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTier("konter")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      activeTier === "konter"
                        ? "bg-white text-[#18181B] shadow-2xs"
                        : "text-[#71717A]"
                    }`}
                  >
                    Konter
                  </button>
                </div>

                <div className="relative flex-1 min-w-0 sm:hidden">
                  <Search className="w-4 h-4 text-[#A1A1AA] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari tipe, RAM..."
                    className="w-full pl-9 pr-8 py-2 rounded-xl text-base bg-[#F4F4F6] border border-transparent focus:border-[#D4D4D8] focus:bg-white text-[#18181B] placeholder-[#A1A1AA] outline-none transition-all"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => setSearchQuery("")}
                      aria-label="Hapus pencarian"
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[#71717A] hover:text-[#18181B] cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Mobile Quick Status Filter Pills */}
              <div className="flex items-center gap-1.5 w-full md:hidden overflow-x-auto pb-0.5">
                <button
                  type="button"
                  onClick={() => setActiveView("all")}
                  className={`flex-1 min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer select-none ${
                    activeView === "all"
                      ? "bg-[#18181B] text-white"
                      : "bg-[#F4F4F6] text-[#71717A] active:bg-[#E4E4E7]"
                  }`}
                >
                  Semua ({totalCount})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveView("cashback")}
                  className={`flex-1 min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer select-none ${
                    activeView === "cashback"
                      ? "bg-emerald-600 text-white"
                      : "bg-[#F4F4F6] text-[#71717A] active:bg-[#E4E4E7]"
                  }`}
                >
                  Cashback ({cashbackCount})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveView("normal")}
                  className={`flex-1 min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer select-none ${
                    activeView === "normal"
                      ? "bg-[#1F6FB6] text-white"
                      : "bg-[#F4F4F6] text-[#71717A] active:bg-[#E4E4E7]"
                  }`}
                >
                  Normal ({normalCount})
                </button>
              </div>
            </header>

            {/* Scrollable Content Body */}
            <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-4 sm:py-6 space-y-6">
              {/* Summary Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl border border-line bg-surface px-4 py-3">
                  <p className="text-[11px] font-medium text-muted">
                    Jenis Harga
                  </p>
                  <p className="text-sm sm:text-[15px] font-bold text-ink mt-0.5 truncate">
                    {activeTier === "konter" ? "Konter" : "User"}
                  </p>
                </div>
                <div className="rounded-xl border border-line bg-surface px-4 py-3">
                  <p className="text-[11px] font-medium text-muted">
                    Total Tipe
                  </p>
                  <p className="text-sm sm:text-[15px] font-bold text-ink mt-0.5 truncate">
                    {totalCount} unit
                  </p>
                </div>
                <div className="rounded-xl border border-line bg-surface px-4 py-3">
                  <p className="text-[11px] font-medium text-muted">
                    Promo Cashback
                  </p>
                  <p className="text-sm sm:text-[15px] font-bold text-success mt-0.5 truncate">
                    {cashbackCount} tipe
                  </p>
                </div>
                <div className="rounded-xl border border-line bg-surface px-4 py-3">
                  <p className="text-[11px] font-medium text-muted">
                    Brand Aktif
                  </p>
                  <p className="text-sm sm:text-[15px] font-bold text-ink mt-0.5 truncate">
                    {activeDoc?.brands.length || 0} brand
                  </p>
                </div>
              </div>

              {/* Main Content */}
              {filteredBrands.length === 0 ? (
                <div className="flex flex-col items-center justify-center text-center p-8 sm:p-12 text-gray-400">
                  <div className="w-16 h-16 rounded-2xl bg-[#FAFAFA] border border-gray-200 flex items-center justify-center text-muted mb-4 shadow-xs">
                    <Tag className="size-6" />
                  </div>
                  <h3 className="text-sm font-bold text-[#18181B] mb-1.5">
                    Tidak ada daftar harga ditemukan
                  </h3>
                  <p className="text-xs max-w-sm text-[#71717A] mb-5">
                    Ubah kata kunci pencarian atau reset filter untuk menampilkan daftar harga kembali.
                  </p>
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="px-5 py-2.5 min-h-[42px] rounded-xl bg-[#18181B] text-white text-xs font-semibold hover:bg-black cursor-pointer"
                  >
                    Tampilkan Semua Harga
                  </button>
                </div>
              ) : viewMode === "grid" ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6 pb-24">
                  {filteredBrands.map((brand) => (
                    <article
                      key={brand.merk}
                      className="flex flex-col rounded-2xl border border-line bg-surface p-2 sm:p-1.5 transition-all duration-200 hover:shadow-sm"
                    >
                      <header className="flex min-h-10 items-center justify-between gap-2 pl-3 pr-1 pb-2">
                        <span className="truncate text-[13px] font-semibold text-ink">
                          {brand.merk}
                        </span>
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg border border-line bg-white text-xs font-semibold text-muted shadow-2xs shrink-0">
                          {brand.detail.length} tipe
                        </span>
                      </header>

                      <div className="flex flex-1 flex-col rounded-xl border border-black/[0.04] bg-canvas p-4">
                        <div className="divide-y divide-line">
                          {brand.detail.map((item, idx) => {
                            const hasCashback = item.cashback > 0;
                            const net = Math.max(0, item.harga - item.cashback);
                            return (
                              <div
                                key={`${brand.merk}-${item.tipe}-${item.ram}-${idx}`}
                                className="py-2 first:pt-0 last:pb-0 flex items-start justify-between gap-3 text-xs"
                              >
                                <div className="min-w-0">
                                  <p className="font-medium text-ink truncate">
                                    {item.tipe || item.nama || "-"}
                                  </p>
                                  <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[11px] text-muted">
                                    {item.ram && (
                                      <span className="rounded bg-subtle px-1.5 py-0.5 font-medium text-ink">
                                        {item.ram}
                                      </span>
                                    )}
                                    {item.nama && item.tipe && (
                                      <span className="truncate">{item.nama}</span>
                                    )}
                                    {hasCashback && (
                                      <span className="rounded bg-success-soft px-1.5 py-0.5 font-semibold text-success">
                                        CB {formatRupiahFull(item.cashback)}
                                      </span>
                                    )}
                                  </div>
                                </div>
                                <div className="text-right shrink-0">
                                  <p className="font-semibold text-ink tabular-nums">
                                    {formatRupiahFull(hasCashback ? net : item.harga)}
                                  </p>
                                  {hasCashback && (
                                    <p className="text-[11px] text-faint line-through tabular-nums">
                                      {formatRupiahFull(item.harga)}
                                    </p>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="space-y-6 pb-24">
                  {filteredBrands.map((brand) => (
                    <section key={brand.merk} className="space-y-2">
                      <div className="flex items-center justify-between px-0.5">
                        <h3 className="text-xs font-semibold text-ink">
                          {brand.merk}
                        </h3>
                        <span className="text-[11px] font-medium text-muted">
                          {brand.detail.length} tipe
                        </span>
                      </div>

                      <div
                        tabIndex={0}
                        role="region"
                        aria-label={`Tabel harga ${brand.merk}`}
                        className="rounded-xl border border-line bg-canvas overflow-hidden shadow-xs"
                      >
                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead>
                              <tr>
                                <th className="th w-12 text-center">No</th>
                                <th className="th min-w-[200px]">Tipe</th>
                                <th className="th w-28">RAM / ROM</th>
                                <th className="th w-32 text-right">Harga</th>
                                <th className="th w-32 text-right">Cashback</th>
                                <th className="th w-32 text-right">Harga Net</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-line">
                              {brand.detail.map((item, idx) => {
                                const hasCashback = item.cashback > 0;
                                const net = Math.max(
                                  0,
                                  item.harga - item.cashback
                                );
                                return (
                                  <tr
                                    key={`${brand.merk}-${item.tipe}-${item.ram}-${idx}`}
                                    className="hover:bg-subtle/50 transition-colors"
                                  >
                                    <td className="td text-center text-muted">
                                      {idx + 1}
                                    </td>
                                    <td className="td font-medium text-ink">
                                      <p>{item.tipe || item.nama || "-"}</p>
                                      {item.nama && item.tipe && (
                                        <p className="text-[11px] font-normal text-muted mt-0.5">
                                          {item.nama}
                                        </p>
                                      )}
                                    </td>
                                    <td className="td">
                                      {item.ram ? (
                                        <span className="inline-flex rounded-md border border-line bg-surface px-2 py-0.5 text-[11px] font-medium text-ink">
                                          {item.ram}
                                        </span>
                                      ) : (
                                        <span className="text-faint">-</span>
                                      )}
                                    </td>
                                    <td
                                      className={`td text-right tabular-nums ${
                                        hasCashback
                                          ? "text-faint line-through"
                                          : "font-medium text-ink"
                                      }`}
                                    >
                                      {formatRupiahFull(item.harga)}
                                    </td>
                                    <td className="td text-right tabular-nums">
                                      {hasCashback ? (
                                        <span className="inline-flex rounded-md bg-success-soft px-2 py-0.5 text-[11px] font-semibold text-success">
                                          -{formatRupiahFull(item.cashback)}
                                        </span>
                                      ) : (
                                        <span className="text-faint">-</span>
                                      )}
                                    </td>
                                    <td className="td text-right font-semibold text-ink tabular-nums">
                                      {formatRupiahFull(
                                        hasCashback ? net : item.harga
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </section>
                  ))}
                </div>
              )}
            </div>
          </main>
        </div>
      )}
    </StoreSecurityGate>
  );
}
