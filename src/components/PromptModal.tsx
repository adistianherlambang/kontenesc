"use client";

import React, { useState, useMemo, useRef, useEffect } from "react";
import {
  Copy,
  Check,
  Upload,
  Trash2,
  AlertCircle,
  Loader2,
  Sparkles,
  FilePenLine,
  RotateCcw,
  Save,
} from "lucide-react";
import Modal from "./Modal";
import CustomSelect from "./CustomSelect";
import { copyTextToClipboard } from "@/lib/clipboard";
import { extractHargaFromBuffer, ExtractResult } from "@/lib/extractHarga";
import {
  DEFAULT_CONTENT_PROMPT_TEMPLATE,
  PROMPT_TEMPLATE_PLACEHOLDERS,
  generateContentPrompt,
  getSavedPromptTemplate,
  resetPromptTemplate,
  savePromptTemplate,
} from "@/lib/promptHelper";

interface PromptModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingCategories?: string[];
  nextSuggestedNo?: number;
}

type PromptModalTab = "generate" | "template";

export default function PromptModal({
  isOpen,
  onClose,
  existingCategories = [],
}: PromptModalProps) {
  const [activeTab, setActiveTab] = useState<PromptModalTab>("generate");
  const [kategori, setKategori] = useState("");
  const [format, setFormat] = useState<"json" | "csv">("json");
  const [count, setCount] = useState<number | "">(10);

  const [priceResult, setPriceResult] = useState<ExtractResult | null>(null);
  const [isExtractingPrice, setIsExtractingPrice] = useState(false);
  const [priceError, setPriceError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [savedTemplate, setSavedTemplate] = useState<string>(() =>
    getSavedPromptTemplate()
  );
  const [draftTemplate, setDraftTemplate] = useState<string>(() =>
    getSavedPromptTemplate()
  );
  const templateTextareaRef = useRef<HTMLTextAreaElement>(null);

  const [copyFeedback, setCopyFeedback] = useState<{
    forText: string;
    ok: boolean;
    repeat: boolean;
  } | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [templateNotice, setTemplateNotice] = useState<{
    message: string;
    repeat: boolean;
  } | null>(null);
  const templateTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      if (templateTimerRef.current) clearTimeout(templateTimerRef.current);
    };
  }, []);

  const showTemplateNotice = (message: string) => {
    if (templateTimerRef.current) clearTimeout(templateTimerRef.current);
    setTemplateNotice((prev) => ({
      message,
      repeat: Boolean(prev && prev.message === message && !prev.repeat),
    }));
    templateTimerRef.current = setTimeout(() => {
      setTemplateNotice(null);
    }, 2000);
  };

  const handlePriceFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setPriceError(null);
    setIsExtractingPrice(true);

    try {
      const buffer = await file.arrayBuffer();
      const extracted = await extractHargaFromBuffer(buffer, file.name);
      setPriceResult(extracted);
    } catch (err: unknown) {
      console.error("Extraction error:", err);
      setPriceError(
        err instanceof Error && err.message
          ? err.message
          : "Gagal membaca berkas harga. Pastikan berkas berformat .doc atau .docx daftar harga yang valid."
      );
    } finally {
      setIsExtractingPrice(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleRemovePrice = () => {
    setPriceResult(null);
    setPriceError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const numCount = typeof count === "number" ? count : parseInt(count as string) || 0;
  // Kategori, format, dan jumlah konten wajib; harga terbaru opsional
  const isFormComplete = Boolean(
    kategori.trim().length > 0 && Boolean(format) && numCount > 0
  );

  const promptOutput = useMemo(() => {
    if (!isFormComplete) return "";

    return generateContentPrompt({
      kategori: kategori.trim(),
      format,
      count: numCount,
      priceData: priceResult,
      template: draftTemplate,
    });
  }, [isFormComplete, kategori, format, numCount, priceResult, draftTemplate]);

  const isCopied = Boolean(
    copyFeedback && copyFeedback.ok && copyFeedback.forText === promptOutput
  );

  const copyStatusMessage =
    copyFeedback && copyFeedback.forText === promptOutput
      ? `${copyFeedback.ok ? "Prompt tersalin" : "Gagal menyalin prompt"}${
          copyFeedback.repeat ? "\u00A0" : ""
        }`
      : "";

  const isCustomTemplate = draftTemplate !== DEFAULT_CONTENT_PROMPT_TEMPLATE;
  const hasUnsavedTemplateChanges = draftTemplate !== savedTemplate;

  const handleCopyPrompt = async () => {
    if (!isFormComplete || !promptOutput) return;

    const ok = await copyTextToClipboard(promptOutput);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    setCopyFeedback((prev) => ({
      forText: promptOutput,
      ok,
      repeat: Boolean(
        prev && prev.forText === promptOutput && prev.ok === ok && !prev.repeat
      ),
    }));
    copyTimerRef.current = setTimeout(() => {
      setCopyFeedback(null);
    }, 2000);
  };

  const handleInsertPlaceholder = (token: string) => {
    const textarea = templateTextareaRef.current;
    if (!textarea) {
      setDraftTemplate((prev) => `${prev}${prev.endsWith("\n") || !prev ? "" : "\n"}${token}`);
      return;
    }

    const start = textarea.selectionStart ?? draftTemplate.length;
    const end = textarea.selectionEnd ?? draftTemplate.length;
    const nextValue =
      draftTemplate.slice(0, start) + token + draftTemplate.slice(end);
    setDraftTemplate(nextValue);

    requestAnimationFrame(() => {
      textarea.focus();
      const cursor = start + token.length;
      textarea.setSelectionRange(cursor, cursor);
    });
  };

  const handleSaveTemplate = () => {
    if (!draftTemplate.trim()) return;
    savePromptTemplate(draftTemplate);
    setSavedTemplate(draftTemplate);
    showTemplateNotice("Template tersimpan");
  };

  const handleResetTemplate = () => {
    const defaultTpl = resetPromptTemplate();
    setDraftTemplate(defaultTpl);
    setSavedTemplate(defaultTpl);
    showTemplateNotice("Template direset");
  };

  const footer =
    activeTab === "generate" ? (
      <div className="flex flex-wrap items-center justify-between gap-2 w-full">
        <span
          role="status"
          aria-live="polite"
          className={`text-xs font-medium ${
            copyFeedback && !copyFeedback.ok ? "text-danger" : "text-success"
          }`}
        >
          {copyStatusMessage}
        </span>
        <div className="flex items-center gap-2 ml-auto">
          <button type="button" onClick={onClose} className="btn btn-secondary">
            Batal
          </button>
          <button
            type="button"
            onClick={handleCopyPrompt}
            aria-disabled={!isFormComplete}
            className={`btn btn-primary ${
              !isFormComplete ? "opacity-50 cursor-not-allowed" : ""
            }`}
          >
            {isCopied ? <Check className="size-4" /> : <Copy className="size-4" />}
            <span>{isCopied ? "Tersalin" : "Salin Prompt"}</span>
          </button>
        </div>
      </div>
    ) : (
      <div className="flex flex-wrap items-center justify-between gap-2 w-full">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleResetTemplate}
            disabled={!isCustomTemplate}
            className="btn btn-secondary text-xs"
          >
            <RotateCcw className="size-3.5" />
            <span>Reset Default</span>
          </button>
          {templateNotice && (
            <span
              role="status"
              aria-live="polite"
              className="text-xs font-medium text-success"
            >
              {templateNotice.message}
              {templateNotice.repeat ? "\u00A0" : ""}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 ml-auto">
          <button type="button" onClick={onClose} className="btn btn-secondary">
            Tutup
          </button>
          <button
            type="button"
            onClick={handleSaveTemplate}
            disabled={!draftTemplate.trim() || !hasUnsavedTemplateChanges}
            className="btn btn-primary"
          >
            <Save className="size-4" />
            <span>Simpan Template</span>
          </button>
        </div>
      </div>
    );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="2xl"
      title="Buat Prompt"
      closeButtonAriaLabel="Tutup modal"
      footer={footer}
    >
      <Modal.Body className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            role="tablist"
            aria-label="Mode Buat Prompt"
            className="inline-flex rounded-lg border border-line bg-subtle p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "generate"}
              onClick={() => setActiveTab("generate")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                activeTab === "generate"
                  ? "bg-canvas text-ink shadow-xs"
                  : "text-muted hover:text-ink"
              }`}
            >
              <Sparkles className="size-3.5" />
              <span>Buat Prompt</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "template"}
              onClick={() => setActiveTab("template")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                activeTab === "template"
                  ? "bg-canvas text-ink shadow-xs"
                  : "text-muted hover:text-ink"
              }`}
            >
              <FilePenLine className="size-3.5" />
              <span>Ubah Template</span>
            </button>
          </div>

          {isCustomTemplate && (
            <span className="rounded-md bg-brand-soft px-2 py-0.5 text-[11px] font-medium text-brand">
              Template Custom
            </span>
          )}
        </div>

        {activeTab === "generate" ? (
          <div className="space-y-4">
            {/* Baris 1: [Kategori Target, Format File, Jumlah Target Konten] */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <div className="sm:col-span-6">
                <label className="field-label">
                  Kategori Target <span className="text-danger">*</span>
                </label>
                <input
                  type="text"
                  list="prompt-kategori-options"
                  value={kategori}
                  onChange={(e) => setKategori(e.target.value)}
                  placeholder="Contoh: Edukasi, Tablet, Servis..."
                  className="input"
                  autoComplete="off"
                  required
                />
                {existingCategories.length > 0 && (
                  <datalist id="prompt-kategori-options">
                    {existingCategories.map((cat) => (
                      <option key={cat} value={cat} />
                    ))}
                  </datalist>
                )}
              </div>

              <div className="sm:col-span-3">
                <label className="field-label">
                  Format File <span className="text-danger">*</span>
                </label>
                <CustomSelect
                  value={format}
                  onChange={(val) => setFormat(val as "json" | "csv")}
                  options={[
                    { value: "json", label: "JSON" },
                    { value: "csv", label: "CSV" },
                  ]}
                />
              </div>

              <div className="sm:col-span-3">
                <label className="field-label">
                  Jumlah Konten <span className="text-danger">*</span>
                </label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={count}
                  onChange={(e) => {
                    const val = e.target.value;
                    setCount(val === "" ? "" : Math.max(1, parseInt(val) || 1));
                  }}
                  className="input"
                  placeholder="10"
                  required
                />
              </div>
            </div>

            {/* Baris 2: [Upload Harga Terbaru (Opsional)] */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="field-label mb-0">Harga Terbaru (.doc / .docx)</label>
                <span className="text-xs text-muted">Opsional</span>
              </div>
              <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  {priceResult ? (
                    <>
                      <p className="truncate text-xs font-semibold text-ink">
                        {priceResult.fileName}
                      </p>
                      <p className="text-xs text-success">
                        Terbaca {priceResult.totalUnits} unit dari {priceResult.data.length} merk
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="text-xs font-semibold text-ink">
                        Pilih Dokumen Daftar Harga
                      </p>
                      <p className="text-xs text-muted">
                        Unggah .doc atau .docx untuk disisipkan ke prompt.
                      </p>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {priceResult && (
                    <button
                      type="button"
                      onClick={handleRemovePrice}
                      className="btn btn-secondary text-xs text-danger hover:bg-danger-soft"
                      title="Hapus berkas harga"
                    >
                      <Trash2 className="size-3.5" />
                      <span>Hapus</span>
                    </button>
                  )}
                  <label className="btn btn-secondary cursor-pointer text-xs">
                    {isExtractingPrice ? (
                      <Loader2 className="size-3.5 animate-spin text-brand" />
                    ) : (
                      <Upload className="size-3.5 text-brand" />
                    )}
                    <span>
                      {isExtractingPrice
                        ? "Memproses..."
                        : priceResult
                          ? "Ganti Berkas"
                          : "Pilih Berkas .doc / .docx"}
                    </span>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".docx,.doc,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                      onChange={handlePriceFileChange}
                      disabled={isExtractingPrice}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
            </div>

            {priceError && (
              <div className="notice notice-danger">
                <AlertCircle className="size-4 shrink-0" />
                <span>{priceError}</span>
              </div>
            )}

            {/* Teks Prompt Siap Salin (Hanya muncul setelah semua form diisi) */}
            {isFormComplete && (
              <div>
                <label className="field-label">Teks Prompt Siap Salin</label>
                <textarea
                  rows={10}
                  readOnly
                  value={promptOutput}
                  className="textarea text-xs"
                />
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-medium text-muted mr-1">
                Variabel:
              </span>
              {PROMPT_TEMPLATE_PLACEHOLDERS.map((item) => (
                <button
                  key={item.token}
                  type="button"
                  onClick={() => handleInsertPlaceholder(item.token)}
                  className="rounded-md border border-line bg-surface px-2 py-0.5 font-mono text-[11px] text-ink transition-colors hover:border-line-strong hover:bg-subtle"
                  title={`Sisipkan ${item.token} (${item.label})`}
                >
                  {item.token}
                </button>
              ))}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="prompt-template-editor" className="field-label mb-0">
                  Template Prompt
                </label>
                {hasUnsavedTemplateChanges && (
                  <span className="text-[11px] font-medium text-muted">
                    Belum disimpan
                  </span>
                )}
              </div>
              <textarea
                ref={templateTextareaRef}
                id="prompt-template-editor"
                rows={15}
                value={draftTemplate}
                onChange={(e) => setDraftTemplate(e.target.value)}
                className="textarea w-full font-mono text-xs leading-relaxed"
                placeholder="Masukkan template prompt..."
              />
            </div>
          </div>
        )}
      </Modal.Body>
    </Modal>
  );
}
