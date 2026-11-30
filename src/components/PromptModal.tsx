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
  Cloud,
} from "lucide-react";
import Modal from "./Modal";
import CustomSelect from "./CustomSelect";
import { copyTextToClipboard } from "@/lib/clipboard";
import { extractHargaFromBuffer, ExtractResult } from "@/lib/extractHarga";
import {
  CONTENT_PROMPT_DOC_ID,
  savePromptTemplateToDb,
  subscribeToPromptTemplate,
} from "@/lib/firebase";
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

function formatFirestoreError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes("permission-denied") || raw.includes("insufficient permissions")) {
    return "Akses Firestore ditolak. Deploy firestore.rules agar collection prompt_templates aktif.";
  }
  return raw || "Gagal menyinkronkan template dengan Firebase.";
}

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
  const [isSyncingFirebase, setIsSyncingFirebase] = useState(true);
  const [isSavingTemplate, setIsSavingTemplate] = useState(false);
  const [templateError, setTemplateError] = useState<string | null>(null);

  const savedTemplateRef = useRef(savedTemplate);
  const autoSeededRef = useRef(false);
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
    savedTemplateRef.current = savedTemplate;
  }, [savedTemplate]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      if (templateTimerRef.current) clearTimeout(templateTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    const unsubscribe = subscribeToPromptTemplate(
      CONTENT_PROMPT_DOC_ID,
      (record, info) => {
        setIsSyncingFirebase(false);
        setTemplateError(null);

        if (record && record.template.trim().length > 0) {
          const prevSaved = savedTemplateRef.current;
          savePromptTemplate(record.template);
          savedTemplateRef.current = record.template;
          setSavedTemplate(record.template);
          setDraftTemplate((prevDraft) =>
            prevDraft === prevSaved ? record.template : prevDraft
          );
        } else if (!info.isFromCache && !info.exists && !autoSeededRef.current) {
          autoSeededRef.current = true;
          const seedValue =
            savedTemplateRef.current.trim().length > 0
              ? savedTemplateRef.current
              : DEFAULT_CONTENT_PROMPT_TEMPLATE;
          savePromptTemplateToDb(seedValue, CONTENT_PROMPT_DOC_ID, {
            isInitialSeed: true,
          }).catch((err: unknown) => {
            setTemplateError(formatFirestoreError(err));
          });
        }
      },
      (err) => {
        setIsSyncingFirebase(false);
        setTemplateError(formatFirestoreError(err));
      }
    );

    return () => {
      unsubscribe();
    };
  }, [isOpen]);

  const showTemplateNotice = (message: string) => {
    if (templateTimerRef.current) clearTimeout(templateTimerRef.current);
    setTemplateNotice((prev) => ({
      message,
      repeat: Boolean(prev && prev.message === message && !prev.repeat),
    }));
    templateTimerRef.current = setTimeout(() => {
      setTemplateNotice(null);
    }, 2500);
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
  const isSavedCustomTemplate = savedTemplate !== DEFAULT_CONTENT_PROMPT_TEMPLATE;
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

  const handleSaveTemplate = async () => {
    if (!draftTemplate.trim() || isSavingTemplate) return;
    setIsSavingTemplate(true);
    setTemplateError(null);
    try {
      const { synced } = await savePromptTemplateToDb(
        draftTemplate,
        CONTENT_PROMPT_DOC_ID
      );
      savePromptTemplate(draftTemplate);
      savedTemplateRef.current = draftTemplate;
      setSavedTemplate(draftTemplate);
      showTemplateNotice(
        synced ? "Tersimpan ke Firebase" : "Tersimpan (antrean sinkronisasi)"
      );
    } catch (err: unknown) {
      setTemplateError(formatFirestoreError(err));
    } finally {
      setIsSavingTemplate(false);
    }
  };

  const handleResetTemplate = async () => {
    if (isSavingTemplate) return;
    setIsSavingTemplate(true);
    setTemplateError(null);
    try {
      const { synced } = await savePromptTemplateToDb(
        DEFAULT_CONTENT_PROMPT_TEMPLATE,
        CONTENT_PROMPT_DOC_ID
      );
      const defaultTpl = resetPromptTemplate();
      savedTemplateRef.current = defaultTpl;
      setDraftTemplate(defaultTpl);
      setSavedTemplate(defaultTpl);
      showTemplateNotice(
        synced ? "Direset ke default di Firebase" : "Direset (antrean sinkronisasi)"
      );
    } catch (err: unknown) {
      setTemplateError(formatFirestoreError(err));
    } finally {
      setIsSavingTemplate(false);
    }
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
            disabled={(!isCustomTemplate && !isSavedCustomTemplate) || isSavingTemplate}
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
          <button
            type="button"
            onClick={onClose}
            disabled={isSavingTemplate}
            className="btn btn-secondary"
          >
            Tutup
          </button>
          <button
            type="button"
            onClick={handleSaveTemplate}
            disabled={
              !draftTemplate.trim() || !hasUnsavedTemplateChanges || isSavingTemplate
            }
            className="btn btn-primary"
          >
            {isSavingTemplate ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Save className="size-4" />
            )}
            <span>{isSavingTemplate ? "Menyimpan..." : "Simpan Template"}</span>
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

          <div className="flex items-center gap-1.5">
            {isSyncingFirebase && (
              <span className="inline-flex items-center gap-1 rounded-md bg-subtle px-2 py-0.5 text-[11px] text-muted">
                <Loader2 className="size-3 animate-spin" />
                <span>Sinkron...</span>
              </span>
            )}
            {!isSyncingFirebase && !templateError && (
              <span className="inline-flex items-center gap-1 rounded-md bg-subtle px-2 py-0.5 text-[11px] text-muted">
                <Cloud className="size-3 text-brand" />
                <span>Firebase</span>
              </span>
            )}
            {isCustomTemplate && (
              <span className="rounded-md bg-brand-soft px-2 py-0.5 text-[11px] font-medium text-brand">
                Template Custom
              </span>
            )}
          </div>
        </div>

        {templateError && (
          <div role="alert" className="notice notice-danger text-xs">
            <AlertCircle className="size-4 shrink-0" />
            <span>{templateError}</span>
          </div>
        )}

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
                onChange={(e) => {
                  setDraftTemplate(e.target.value);
                  setTemplateError(null);
                }}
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
