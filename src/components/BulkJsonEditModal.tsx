"use client";

import { useState, useMemo, useRef, useEffect } from "react";
import { Braces, Copy, Check, Upload, AlertCircle, Loader2 } from "lucide-react";
import { ContentItem } from "@/lib/firebase";
import { copyTextToClipboard } from "@/lib/clipboard";
import Modal from "./Modal";

interface BulkJsonEditModalProps {
  isOpen: boolean;
  onClose: () => void;
  items: ContentItem[];
  onBulkUpdate: (items: ContentItem[]) => Promise<void>;
}

type ModalMode = "copy" | "paste";

interface ParseResult {
  items: ContentItem[];
  updateCount: number;
  newCount: number;
  error: string | null;
}

const VALID_PLATFORMS = new Set<NonNullable<ContentItem["platform"]>>([
  "Instagram Feed",
  "Instagram Carousel",
  "Instagram Reels",
  "Instagram Story",
]);

function stripMarkdownFences(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = /^```(?:json)?\s*\n?([\s\S]*?)\n?```$/i.exec(trimmed);
  return fenceMatch ? fenceMatch[1].trim() : trimmed;
}

function toExportShape(item: ContentItem): Record<string, unknown> {
  const obj: Record<string, unknown> = {
    ...(item.id ? { id: item.id } : {}),
    no: item.no,
    kategori: item.kategori,
    judul: item.judul,
    copywriting: item.copywriting,
    ambience: item.ambience,
    caption: item.caption,
    platform: item.platform || "Instagram Feed",
    executed: Boolean(item.executed),
    priority: Boolean(item.priority),
  };
  if (item.targetDate) obj.targetDate = item.targetDate;
  if (item.notes) obj.notes = item.notes;
  return obj;
}

function readOptionalString(value: unknown, fallback: string): string {
  return typeof value === "string" ? value : fallback;
}

function normalizePastedItems(
  rawText: string,
  existingItems: ContentItem[]
): ParseResult {
  const cleaned = stripMarkdownFences(rawText);
  if (!cleaned) {
    return { items: [], updateCount: 0, newCount: 0, error: null };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Format JSON tidak valid";
    return { items: [], updateCount: 0, newCount: 0, error: `JSON tidak valid: ${message}` };
  }

  const rawArray = Array.isArray(parsed) ? parsed : [parsed];
  if (rawArray.length === 0) {
    return { items: [], updateCount: 0, newCount: 0, error: "Array JSON kosong." };
  }

  const byId = new Map<string, ContentItem>();
  const byNo = new Map<number, ContentItem>();
  let maxNo = 0;
  for (const existing of existingItems) {
    if (existing.id) byId.set(existing.id, existing);
    byNo.set(existing.no, existing);
    if (existing.no > maxNo) maxNo = existing.no;
  }

  const normalized: ContentItem[] = [];
  let updateCount = 0;
  let newCount = 0;

  for (let i = 0; i < rawArray.length; i++) {
    const entry = rawArray[i];
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      return {
        items: [],
        updateCount: 0,
        newCount: 0,
        error: `Item #${i + 1} harus berupa objek JSON.`,
      };
    }

    const record = entry as Record<string, unknown>;
    const rawId = typeof record.id === "string" ? record.id.trim() : "";
    const rawNo =
      typeof record.no === "number" && Number.isFinite(record.no)
        ? Math.trunc(record.no)
        : typeof record.no === "string" &&
            record.no.trim() !== "" &&
            Number.isFinite(Number(record.no))
          ? Math.trunc(Number(record.no))
          : undefined;

    const existing =
      (rawId ? byId.get(rawId) : undefined) ??
      (rawNo !== undefined ? byNo.get(rawNo) : undefined);

    const judul = readOptionalString(record.judul, existing?.judul || "").trim();
    if (!judul) {
      return {
        items: [],
        updateCount: 0,
        newCount: 0,
        error: `Item #${i + 1} wajib memiliki field "judul".`,
      };
    }

    const no = rawNo ?? existing?.no ?? ++maxNo;
    if (no > maxNo) maxNo = no;

    const rawPlatform = typeof record.platform === "string" ? record.platform : undefined;
    const platform =
      rawPlatform && VALID_PLATFORMS.has(rawPlatform as NonNullable<ContentItem["platform"]>)
        ? (rawPlatform as NonNullable<ContentItem["platform"]>)
        : existing?.platform || "Instagram Feed";

    if (existing) updateCount++;
    else newCount++;

    normalized.push({
      ...(existing?.id || rawId ? { id: existing?.id || rawId } : {}),
      no,
      kategori: readOptionalString(record.kategori, existing?.kategori || "LAINNYA"),
      judul,
      copywriting: readOptionalString(record.copywriting, existing?.copywriting || ""),
      ambience: readOptionalString(record.ambience, existing?.ambience || ""),
      caption: readOptionalString(record.caption, existing?.caption || ""),
      platform,
      executed:
        typeof record.executed === "boolean"
          ? record.executed
          : Boolean(existing?.executed),
      priority:
        typeof record.priority === "boolean"
          ? record.priority
          : Boolean(existing?.priority),
      ...(typeof record.targetDate === "string"
        ? { targetDate: record.targetDate }
        : existing?.targetDate
          ? { targetDate: existing.targetDate }
          : {}),
      ...(typeof record.notes === "string"
        ? { notes: record.notes }
        : existing?.notes
          ? { notes: existing.notes }
          : {}),
      ...(existing?.createdAt ? { createdAt: existing.createdAt } : {}),
    });
  }

  return { items: normalized, updateCount, newCount, error: null };
}

export default function BulkJsonEditModal({
  isOpen,
  onClose,
  items,
  onBulkUpdate,
}: BulkJsonEditModalProps) {
  const [mode, setMode] = useState<ModalMode>("copy");

  // Status filter checkboxes (all checked by default)
  const [includePending, setIncludePending] = useState(true);
  const [includePriority, setIncludePriority] = useState(true);
  const [includeExecuted, setIncludeExecuted] = useState(true);

  // Copy feedback state (coupled to exported text so changing filter resets stale feedback)
  const [copyFeedback, setCopyFeedback] = useState<{
    forText: string;
    ok: boolean;
    repeat: boolean;
  } | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Paste & update state
  const [pasteInput, setPasteInput] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSummary, setSaveSummary] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const counts = useMemo(() => {
    let pending = 0;
    let priority = 0;
    let executed = 0;
    for (const item of items) {
      if (!item.executed) pending++;
      if (item.priority) priority++;
      if (item.executed) executed++;
    }
    return { pending, priority, executed };
  }, [items]);

  const filteredExportItems = useMemo(() => {
    return items
      .filter(
        (item) =>
          (includePending && !item.executed) ||
          (includePriority && Boolean(item.priority)) ||
          (includeExecuted && Boolean(item.executed))
      )
      .slice()
      .sort((a, b) => a.no - b.no);
  }, [items, includePending, includePriority, includeExecuted]);

  const exportJson = useMemo(() => {
    return JSON.stringify(filteredExportItems.map(toExportShape), null, 2);
  }, [filteredExportItems]);

  const parseResult = useMemo(
    () => normalizePastedItems(pasteInput, items),
    [pasteInput, items]
  );

  const isCopied = Boolean(
    copyFeedback && copyFeedback.ok && copyFeedback.forText === exportJson
  );

  const copyStatusMessage =
    copyFeedback && copyFeedback.forText === exportJson
      ? `${copyFeedback.ok ? `JSON tersalin (${filteredExportItems.length} item)` : "Gagal menyalin JSON"}${copyFeedback.repeat ? "\u00A0" : ""}`
      : "";

  const handleCopy = async () => {
    if (!exportJson || filteredExportItems.length === 0) return;

    const ok = await copyTextToClipboard(exportJson);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    setCopyFeedback((prev) => ({
      forText: exportJson,
      ok,
      repeat: Boolean(prev && prev.forText === exportJson && prev.ok === ok && !prev.repeat),
    }));
    copyTimerRef.current = setTimeout(() => {
      setCopyFeedback(null);
    }, 2000);
  };

  const handleApplyUpdate = async () => {
    if (parseResult.error || parseResult.items.length === 0 || isSaving) return;
    setIsSaving(true);
    setSaveError(null);
    setSaveSummary(null);
    try {
      await onBulkUpdate(parseResult.items);
      const parts: string[] = [];
      if (parseResult.updateCount > 0) parts.push(`${parseResult.updateCount} diperbarui`);
      if (parseResult.newCount > 0) parts.push(`${parseResult.newCount} ditambahkan`);
      setSaveSummary(`Berhasil menyimpan (${parts.join(", ")}).`);
      setPasteInput("");
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Gagal menyimpan perubahan.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleClose = () => {
    if (isSaving) return;
    setSaveError(null);
    setSaveSummary(null);
    onClose();
  };

  const footer =
    mode === "copy" ? (
      <div className="flex flex-col gap-2 w-full sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[12px] text-muted">
            {filteredExportItems.length} konten dipilih
          </span>
          <span
            role="status"
            aria-live="polite"
            className={`text-[12px] font-medium ${
              copyFeedback && !copyFeedback.ok ? "text-danger" : "text-success"
            }`}
          >
            {copyStatusMessage}
          </span>
        </div>
        <div className="flex items-center justify-end gap-2">
          <button type="button" onClick={handleClose} className="btn btn-secondary">
            Tutup
          </button>
          <button
            type="button"
            onClick={handleCopy}
            aria-disabled={filteredExportItems.length === 0}
            className={`btn btn-primary ${
              filteredExportItems.length === 0 ? "opacity-50 cursor-not-allowed" : ""
            }`}
          >
            {isCopied ? (
              <>
                <Check className="size-4" />
                <span>Tersalin</span>
              </>
            ) : (
              <>
                <Copy className="size-4" />
                <span>Copy JSON ({filteredExportItems.length})</span>
              </>
            )}
          </button>
        </div>
      </div>
    ) : (
      <div className="flex flex-col gap-2 w-full sm:flex-row sm:items-center sm:justify-between">
        <span className="text-[12px] text-muted">
          Cocokkan otomatis lewat <code className="font-mono">id</code> / <code className="font-mono">no</code>
        </span>
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={handleClose}
            disabled={isSaving}
            className="btn btn-secondary"
          >
            Tutup
          </button>
          <button
            type="button"
            onClick={handleApplyUpdate}
            disabled={Boolean(parseResult.error) || parseResult.items.length === 0 || isSaving}
            className="btn btn-primary"
          >
            {isSaving ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                <span>Menyimpan...</span>
              </>
            ) : (
              <>
                <Upload className="size-4" />
                <span>Update Konten</span>
              </>
            )}
          </button>
        </div>
      </div>
    );

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      maxWidth="3xl"
      title="Edit Massal JSON"
      titleIcon={<Braces className="size-4 text-brand" />}
      ariaLabel="Edit Massal JSON Konten"
      closeButtonAriaLabel="Tutup Edit Massal JSON"
      footer={footer}
    >
      <Modal.Body className="flex flex-col gap-4">
        <div
          role="tablist"
          aria-label="Mode edit massal JSON"
          className="inline-flex rounded-lg border border-line bg-subtle p-1 self-start"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === "copy"}
            onClick={() => setMode("copy")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[12px] font-medium transition-colors ${
              mode === "copy"
                ? "bg-canvas text-ink shadow-xs"
                : "text-muted hover:text-ink"
            }`}
          >
            <Copy className="size-3.5" />
            <span>1. Copy JSON</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "paste"}
            onClick={() => {
              setMode("paste");
              setSaveError(null);
            }}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[12px] font-medium transition-colors ${
              mode === "paste"
                ? "bg-canvas text-ink shadow-xs"
                : "text-muted hover:text-ink"
            }`}
          >
            <Upload className="size-3.5" />
            <span>2. Paste &amp; Update</span>
          </button>
        </div>

        {mode === "copy" ? (
          <div className="flex flex-col gap-3">
            <fieldset className="flex flex-col gap-2">
              <legend className="field-label mb-1">Pilih Status Konten</legend>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <label className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-line bg-canvas px-3 py-2 text-[13px] transition-colors hover:bg-subtle">
                  <span className="flex items-center gap-2 text-ink">
                    <input
                      type="checkbox"
                      className="checkbox"
                      checked={includePending}
                      onChange={(e) => setIncludePending(e.target.checked)}
                    />
                    <span>Belum di eksekusi</span>
                  </span>
                  <span className="font-mono text-[11px] text-faint">
                    {counts.pending}
                  </span>
                </label>

                <label className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-line bg-canvas px-3 py-2 text-[13px] transition-colors hover:bg-subtle">
                  <span className="flex items-center gap-2 text-ink">
                    <input
                      type="checkbox"
                      className="checkbox"
                      checked={includePriority}
                      onChange={(e) => setIncludePriority(e.target.checked)}
                    />
                    <span>Prioritas</span>
                  </span>
                  <span className="font-mono text-[11px] text-faint">
                    {counts.priority}
                  </span>
                </label>

                <label className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-line bg-canvas px-3 py-2 text-[13px] transition-colors hover:bg-subtle">
                  <span className="flex items-center gap-2 text-ink">
                    <input
                      type="checkbox"
                      className="checkbox"
                      checked={includeExecuted}
                      onChange={(e) => setIncludeExecuted(e.target.checked)}
                    />
                    <span>Sudah di eksekusi</span>
                  </span>
                  <span className="font-mono text-[11px] text-faint">
                    {counts.executed}
                  </span>
                </label>
              </div>
            </fieldset>

            <div>
              <label htmlFor="bulk-json-export" className="field-label mb-1.5 block">
                JSON Konten
              </label>
              <textarea
                id="bulk-json-export"
                readOnly
                value={exportJson}
                onFocus={(e) => e.currentTarget.select()}
                rows={13}
                className="textarea w-full font-mono text-[12px] leading-relaxed"
              />
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <div>
              <label htmlFor="bulk-json-import" className="field-label mb-1.5 block">
                Tempel JSON Hasil Edit
              </label>
              <textarea
                id="bulk-json-import"
                value={pasteInput}
                onChange={(e) => {
                  setPasteInput(e.target.value);
                  setSaveError(null);
                  setSaveSummary(null);
                }}
                placeholder='[{"no": 1, "judul": "...", "kategori": "PROMO", ...}]'
                rows={13}
                className="textarea w-full font-mono text-[12px] leading-relaxed"
              />
            </div>

            {parseResult.error && (
              <div role="alert" className="notice notice-danger text-[12.5px]">
                <AlertCircle className="size-4 shrink-0 mt-0.5" />
                <span>{parseResult.error}</span>
              </div>
            )}

            {!parseResult.error && parseResult.items.length > 0 && (
              <div className="notice notice-info text-[12.5px]">
                <Braces className="size-4 shrink-0 mt-0.5" />
                <span>
                  Siap diproses: {parseResult.updateCount} update, {parseResult.newCount} baru.
                </span>
              </div>
            )}

            {saveError && (
              <div role="alert" className="notice notice-danger text-[12.5px]">
                <AlertCircle className="size-4 shrink-0 mt-0.5" />
                <span>{saveError}</span>
              </div>
            )}

            {saveSummary && (
              <div role="status" className="notice notice-success text-[12.5px]">
                <Check className="size-4 shrink-0 mt-0.5" />
                <span>{saveSummary}</span>
              </div>
            )}
          </div>
        )}
      </Modal.Body>
    </Modal>
  );
}
