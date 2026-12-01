"use client";

import React, { useState, useRef, useEffect, useMemo } from "react";
import { DayPicker } from "react-day-picker";
import { id as idLocale } from "react-day-picker/locale";
import "react-day-picker/style.css";
import {
  Calendar,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
} from "lucide-react";
import {
  formatMonthLabelId,
  formatShortDayLabelId,
  getLocalDateIso,
  getLocalMonthIso,
  shiftDateIso,
  shiftMonthIso,
} from "@/lib/lajulMetricsHelper";

interface HistoryPeriodPickerProps {
  mode: "day" | "month";
  selectedDate: string;
  selectedMonth: string;
  onSelectDate: (dateIso: string) => void;
  onSelectMonth: (monthIso: string) => void;
  compact?: boolean;
}

const MONTH_LABELS_ID = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

function parseDateIsoToLocalDate(dateIso: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateIso.trim());
  if (!m) return new Date();
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0);
}

interface PopoverCoords {
  top: number;
  left: number;
}

function computePopoverCoords(
  triggerEl: HTMLElement,
  panelWidth: number,
  estimatedHeight: number
): PopoverCoords {
  const rect = triggerEl.getBoundingClientRect();
  const padding = 12;

  const spaceBelow = window.innerHeight - rect.bottom;
  const openAbove = spaceBelow < estimatedHeight && rect.top > spaceBelow;

  const rawTop = openAbove
    ? rect.top - estimatedHeight - 6
    : rect.bottom + 6;
  const top = Math.max(
    padding,
    Math.min(rawTop, window.innerHeight - estimatedHeight - padding)
  );

  const rawLeft = rect.left;
  const left = Math.max(
    padding,
    Math.min(rawLeft, window.innerWidth - panelWidth - padding)
  );

  return { top, left };
}

export default function HistoryPeriodPicker({
  mode,
  selectedDate,
  selectedMonth,
  onSelectDate,
  onSelectMonth,
  compact = false,
}: HistoryPeriodPickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [coords, setCoords] = useState<PopoverCoords>({ top: 0, left: 0 });
  const [calendarMonth, setCalendarMonth] = useState<Date>(() =>
    parseDateIsoToLocalDate(selectedDate)
  );
  const [pickerYear, setPickerYear] = useState<number>(
    () => Number(selectedMonth.slice(0, 4)) || new Date().getFullYear()
  );

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const selectedDateObj = useMemo(
    () => parseDateIsoToLocalDate(selectedDate),
    [selectedDate]
  );

  const currentMonthIso = useMemo(() => getLocalMonthIso(), []);

  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (
        containerRef.current?.contains(target) ||
        panelRef.current?.contains(target)
      ) {
        return;
      }
      setIsOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };

    const handleResize = () => {
      if (!triggerRef.current) return;
      const width = mode === "day" ? 296 : 264;
      const height = mode === "day" ? 344 : 260;
      setCoords(computePopoverCoords(triggerRef.current, width, height));
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleResize);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleResize);
    };
  }, [isOpen, mode]);

  const handleToggle = () => {
    if (isOpen) {
      setIsOpen(false);
      return;
    }

    if (mode === "day") {
      setCalendarMonth(parseDateIsoToLocalDate(selectedDate));
    } else {
      setPickerYear(Number(selectedMonth.slice(0, 4)) || new Date().getFullYear());
    }

    if (triggerRef.current) {
      const width = mode === "day" ? 296 : 264;
      const height = mode === "day" ? 344 : 260;
      setCoords(computePopoverCoords(triggerRef.current, width, height));
    }

    setIsOpen(true);
  };

  const handleStepPrev = () => {
    if (mode === "day") {
      onSelectDate(shiftDateIso(selectedDate, -1));
    } else {
      onSelectMonth(shiftMonthIso(selectedMonth, -1));
    }
  };

  const handleStepNext = () => {
    if (mode === "day") {
      onSelectDate(shiftDateIso(selectedDate, 1));
    } else {
      onSelectMonth(shiftMonthIso(selectedMonth, 1));
    }
  };

  const triggerLabel =
    mode === "day"
      ? formatShortDayLabelId(selectedDate)
      : formatMonthLabelId(selectedMonth);

  const btnHeightClass = compact ? "h-9" : "h-8";

  return (
    <div ref={containerRef} className="relative flex items-center gap-1 min-w-0 flex-1">
      <button
        type="button"
        onClick={handleStepPrev}
        aria-label={mode === "day" ? "Hari sebelumnya" : "Bulan sebelumnya"}
        title={mode === "day" ? "Hari sebelumnya" : "Bulan sebelumnya"}
        className={`flex ${compact ? "size-9" : "size-8"} shrink-0 items-center justify-center rounded-lg border border-line bg-canvas text-muted hover:bg-subtle hover:text-ink cursor-pointer transition-colors`}
      >
        <ChevronLeft className="size-4" />
      </button>

      <button
        ref={triggerRef}
        type="button"
        onClick={handleToggle}
        aria-expanded={isOpen}
        aria-label={
          mode === "day" ? "Buka kalender tanggal" : "Buka pemilih bulan"
        }
        className={`flex ${btnHeightClass} min-w-0 flex-1 items-center justify-between gap-1.5 rounded-lg border border-line bg-canvas px-2.5 text-xs font-medium text-ink hover:bg-subtle transition-colors cursor-pointer ${
          isOpen ? "border-brand ring-2 ring-brand/15" : ""
        }`}
      >
        <span className="flex items-center gap-1.5 min-w-0">
          {mode === "day" ? (
            <Calendar className="size-3.5 shrink-0 text-muted" />
          ) : (
            <CalendarDays className="size-3.5 shrink-0 text-muted" />
          )}
          <span className="truncate">{triggerLabel}</span>
        </span>
        <ChevronDown
          className={`size-3.5 shrink-0 text-faint transition-transform duration-150 ${
            isOpen ? "rotate-180 text-brand" : ""
          }`}
        />
      </button>

      <button
        type="button"
        onClick={handleStepNext}
        aria-label={mode === "day" ? "Hari berikutnya" : "Bulan berikutnya"}
        title={mode === "day" ? "Hari berikutnya" : "Bulan berikutnya"}
        className={`flex ${compact ? "size-9" : "size-8"} shrink-0 items-center justify-center rounded-lg border border-line bg-canvas text-muted hover:bg-subtle hover:text-ink cursor-pointer transition-colors`}
      >
        <ChevronRight className="size-4" />
      </button>

      {isOpen && (
        <div
          ref={panelRef}
          role="dialog"
          aria-label={mode === "day" ? "Kalender Tanggal" : "Pemilih Bulan"}
          style={{
            position: "fixed",
            top: coords.top,
            left: coords.left,
            width: mode === "day" ? 296 : 264,
          }}
          className="z-[70] rounded-2xl border border-line bg-canvas p-3 shadow-[0_18px_48px_rgba(28,25,23,0.16)]"
        >
          {mode === "day" ? (
            <div>
              <DayPicker
                mode="single"
                locale={idLocale}
                captionLayout="dropdown"
                startMonth={new Date(2024, 0)}
                endMonth={new Date(new Date().getFullYear() + 1, 11)}
                month={calendarMonth}
                onMonthChange={setCalendarMonth}
                selected={selectedDateObj}
                onSelect={(date) => {
                  if (!date) return;
                  onSelectDate(getLocalDateIso(date));
                  setIsOpen(false);
                }}
                className="rdp-semarang"
              />
              <div className="mt-2 flex items-center justify-between border-t border-line pt-2.5 px-1">
                <button
                  type="button"
                  onClick={() => {
                    const today = getLocalDateIso();
                    onSelectDate(today);
                    setIsOpen(false);
                  }}
                  className="text-xs font-semibold text-brand hover:text-brand-hover cursor-pointer"
                >
                  Hari Ini
                </button>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="text-xs text-muted hover:text-ink cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <button
                  type="button"
                  onClick={() => setPickerYear((y) => y - 1)}
                  aria-label="Tahun sebelumnya"
                  className="flex size-7 items-center justify-center rounded-lg border border-line bg-canvas text-muted hover:bg-subtle hover:text-ink cursor-pointer"
                >
                  <ChevronLeft className="size-4" />
                </button>
                <span className="text-xs font-semibold text-ink tabular-nums">
                  {pickerYear}
                </span>
                <button
                  type="button"
                  onClick={() => setPickerYear((y) => y + 1)}
                  aria-label="Tahun berikutnya"
                  className="flex size-7 items-center justify-center rounded-lg border border-line bg-canvas text-muted hover:bg-subtle hover:text-ink cursor-pointer"
                >
                  <ChevronRight className="size-4" />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {MONTH_LABELS_ID.map((label, idx) => {
                  const monthVal = `${pickerYear}-${String(idx + 1).padStart(
                    2,
                    "0"
                  )}`;
                  const isSelected = monthVal === selectedMonth;
                  const isCurrentMonth = monthVal === currentMonthIso;
                  return (
                    <button
                      key={monthVal}
                      type="button"
                      onClick={() => {
                        onSelectMonth(monthVal);
                        setIsOpen(false);
                      }}
                      className={`h-9 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                        isSelected
                          ? "bg-brand text-white font-semibold"
                          : isCurrentMonth
                            ? "border border-brand/40 bg-brand-soft/60 text-brand hover:bg-brand-soft"
                            : "bg-surface text-ink hover:bg-subtle"
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between border-t border-line pt-2.5 px-1">
                <button
                  type="button"
                  onClick={() => {
                    onSelectMonth(currentMonthIso);
                    setIsOpen(false);
                  }}
                  className="text-xs font-semibold text-brand hover:text-brand-hover cursor-pointer"
                >
                  Bulan Ini
                </button>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="text-xs text-muted hover:text-ink cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
