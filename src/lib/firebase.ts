import { initializeApp, getApps, getApp } from "firebase/app";
import { 
  getFirestore, 
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  collection, 
  getDocs, 
  getDocsFromServer,
  doc, 
  getDoc,
  getDocFromServer,
  setDoc, 
  deleteDoc, 
  writeBatch,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  Query,
  QuerySnapshot,
  DocumentData,
  Firestore
} from "firebase/firestore";

export const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "AIzaSyCBvSxFrZ6OU3bqx36mGfKnXqPEz864ceg",
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "konten-semarang.firebaseapp.com",
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "konten-semarang",
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || "konten-semarang.firebasestorage.app",
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "415979779793",
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || "1:415979779793:web:fff1bde05dd36c36d5f7f0",
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID || "G-CV23917167"
};

// Initialize Firebase safely for Next.js SSR / Fast Refresh
export const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

// Initialize Cloud Firestore with offline persistence enabled for seamless, offline-ready & online-first operation
let dbInstance: Firestore;
if (typeof window !== "undefined") {
  try {
    dbInstance = initializeFirestore(app, {
      localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() })
    });
  } catch {
    dbInstance = getFirestore(app);
  }
} else {
  dbInstance = getFirestore(app);
}

export const db = dbInstance;

export interface ContentItem {
  id?: string;
  no: number;
  kategori: string;
  judul: string;
  copywriting: string;
  ambience: string;
  caption: string;
  executed?: boolean; // Notion-style checkbox: true = konten sudah dieksekusi/tayang
  priority?: boolean; // Status prioritas (true = konten prioritas)
  platform?: "Instagram Feed" | "Instagram Carousel" | "Instagram Reels" | "Instagram Story";
  targetDate?: string;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

const COLLECTION_NAME = "contents";

/**
 * Sanitizes a ContentItem to ensure no undefined values are sent to Firestore,
 * preventing any runtime write exceptions.
 */
export function sanitizeContentItem(item: ContentItem, docId?: string): ContentItem & { id: string } {
  const finalId = item.id || docId || `konten-${item.no}`;
  const now = new Date().toISOString();
  return {
    id: finalId,
    no: typeof item.no === "number" ? item.no : Number(item.no) || 0,
    kategori: item.kategori || "Lainnya",
    judul: item.judul || "",
    copywriting: item.copywriting || "",
    ambience: item.ambience || "",
    caption: item.caption || "",
    executed: Boolean(item.executed),
    priority: Boolean(item.priority),
    platform: item.platform || "Instagram Feed",
    targetDate: item.targetDate || "",
    notes: item.notes || "",
    createdAt: item.createdAt || item.updatedAt || now,
    updatedAt: item.updatedAt || now
  };
}

export interface SnapshotMetadataInfo {
  isFromCache: boolean;
  hasPendingWrites: boolean;
}

/**
 * Real-time listener for Firestore contents collection.
 * Delivers instantaneous updates whenever online or offline, and reports
 * whether pending writes exist waiting to upload to the server.
 */
export function subscribeToContents(
  onUpdate: (items: ContentItem[], info: SnapshotMetadataInfo) => void,
  onError?: (error: Error) => void
): () => void {
  const q = query(collection(db, COLLECTION_NAME));
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snapshot) => {
      const items: ContentItem[] = snapshot.docs.map((docSnap) => ({
        id: docSnap.id,
        ...(docSnap.data() as Omit<ContentItem, "id">)
      }));
      onUpdate(items, {
        isFromCache: snapshot.metadata.fromCache,
        hasPendingWrites: snapshot.metadata.hasPendingWrites
      });
    },
    (err) => {
      console.warn("Firestore snapshot listener error:", err);
      if (onError) onError(err);
    }
  );
}

// Test connection health
export async function checkFirestoreHealth(): Promise<{ ok: boolean; count?: number; error?: string }> {
  try {
    const q = query(collection(db, COLLECTION_NAME));
    const snapshot = await getDocs(q);
    return { ok: true, count: snapshot.size };
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Gagal menghubungkan ke Firestore";
    return { ok: false, error: msg };
  }
}

async function fetchCollectionReliable(
  q: Query<DocumentData>
): Promise<QuerySnapshot<DocumentData>> {
  try {
    const serverSnap = await getDocsFromServer(q);
    if (!serverSnap.empty) return serverSnap;
  } catch {
    // Fall through to local cache / snapshot listener
  }

  try {
    const localSnap = await getDocs(q);
    if (!localSnap.empty) return localSnap;
  } catch {
    // Fall through to snapshot listener
  }

  return new Promise<QuerySnapshot<DocumentData>>((resolve, reject) => {
    let settled = false;
    let unsub: (() => void) | null = null;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      unsub?.();
      reject(new Error("Firestore fetch timed out"));
    }, 8000);

    unsub = onSnapshot(
      q,
      { includeMetadataChanges: true },
      (snapshot) => {
        if (settled) return;
        if (!snapshot.empty || !snapshot.metadata.fromCache) {
          settled = true;
          clearTimeout(timer);
          unsub?.();
          resolve(snapshot);
        }
      },
      (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        unsub?.();
        reject(err);
      }
    );
  });
}

// Fetch all contents from Firestore
export async function getContentsFromDb(): Promise<ContentItem[]> {
  try {
    const q = query(collection(db, COLLECTION_NAME));
    const snapshot = await fetchCollectionReliable(q);
    if (snapshot.empty) return [];
    
    return snapshot.docs.map(docSnap => ({
      id: docSnap.id,
      ...(docSnap.data() as Omit<ContentItem, "id">)
    }));
  } catch (err) {
    console.warn("Firestore fetch error:", err);
    throw err;
  }
}

// Save or Update a single content immediately
export async function saveContentToDb(item: ContentItem): Promise<string> {
  const docId = item.id || `konten-${item.no}`;
  const docRef = doc(db, COLLECTION_NAME, docId);
  const dataToSave = sanitizeContentItem(item, docId);

  try {
    // When offline, Firestore automatically writes to local cache and queues the upload.
    // We use a short timeout race so UI handlers never hang waiting for server ack.
    const writePromise = setDoc(docRef, dataToSave, { merge: true });
    await Promise.race([
      writePromise,
      new Promise((resolve) => setTimeout(resolve, 300))
    ]);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.debug("Firestore write deferred to offline queue:", msg);
  }

  return docId;
}

// Delete a single content immediately
export async function deleteContentFromDb(id: string): Promise<void> {
  try {
    const docRef = doc(db, COLLECTION_NAME, id);
    const deletePromise = deleteDoc(docRef);
    await Promise.race([
      deletePromise,
      new Promise((resolve) => setTimeout(resolve, 300))
    ]);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.debug("Firestore delete deferred to offline queue:", msg);
  }
}

// Batch Seed or Sync (handles Firestore 500 items limit gracefully)
export async function seedContentsToDb(
  items: ContentItem[], 
  onProgress?: (current: number, total: number) => void
): Promise<number> {
  const CHUNK_SIZE = 400; // Well within 500 operations batch limit
  let count = 0;

  for (let i = 0; i < items.length; i += CHUNK_SIZE) {
    const chunk = items.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);

    for (const item of chunk) {
      const docId = item.id || `konten-${item.no}`;
      const docRef = doc(db, COLLECTION_NAME, docId);
      const cleanData = sanitizeContentItem(item, docId);
      batch.set(docRef, cleanData, { merge: true });
      count++;
    }

    await batch.commit();
    if (onProgress) onProgress(count, items.length);
  }

  return count;
}


// ============================================================================
// STOK HANDPHONE & LAPORAN PENJUALAN (LAJUL) TYPES & HELPERS
// ============================================================================

export interface StokColorVariant {
  warna: string;
  qty: number;
}

export interface StokItem {
  id: string;
  brand: string;
  tipe: string;
  kategori?: string;
  total_stok: number;
  tanggal: string;
  rincian_warna: StokColorVariant[];
}

export interface StokSummary {
  tanggal: string;
  total_units: number;
  total_units_acc?: number;
  brand_totals: Record<string, number>;
  acc_brand_totals?: Record<string, number>;
  updated_at?: string;
}

export interface LajulTransaksi {
  no: number;
  rincian: string;
  komentar?: string;
  user: string;
  metode: string;
  harga: number;
}

export interface LajulBrandDoc {
  brand_key: string;
  brand_name: string;
  tanggal: string;
  no_sell: boolean;
  total_transaksi: number;
  transaksi: LajulTransaksi[];
}

export interface LajulMetrics {
  cash: string;
  debit: string;
  debit_bca?: string;
  debit_bri?: string;
  transfer: string;
  transfer_bca?: string;
  transfer_bri?: string;
  total_payment: string;
  unit_terjual: number;
}

export interface LajulSummary {
  tanggal: string;
  metrics: LajulMetrics;
  total_rows?: number;
  updated_at?: string;
}

export interface AllHistoryDoc {
  id: string;
  date_iso: string;
  tanggal: string;
  month: string;
  total_rows: number;
  updated_at: string;
  metrics: LajulMetrics;
  brands: LajulBrandDoc[];
}

export const ALL_HISTORY_COLLECTION = "allHistory";

const HISTORY_BRAND_ORDER = [
  "samsung",
  "apple",
  "xiaomi",
  "vivo",
  "oppo",
  "infinix",
  "realme",
  "tecno",
  "nokia",
  "acc",
];

// Matches branded accessory items stored under phone brands (e.g. "SAMSUNG TA 25W BLACK",
// "TA SAMSUNG 25W BLACK", "XIAOMI EARPHONE TYPE C", "REDMI BUDS 6 PLAY", "INFINIX XWATCH H5 PRO").
const ACCESSORY_RINCIAN_REGEX =
  /\b(?:ta\.?\s*\d+\s*w|ta\b[^\n]*\b(?:\d+\s*w|type\s*c|usb|cable|kabel|mobil|adapter|adaptor|charger)|adapter|adaptor|charger|power\s*bank|powerbank|kabel|cable|buds|galaxy\s*buds|xbuds|tws|earphone|earbuds|headset|headphone|airpods|watch|xwatch|smartwatch|smart\s*band|fit\s*3|mi\s*band|silicone\s*case|kindsuit\s*case|clear\s*case|case|casing|cover|tempered\s*glass|hydrogel|anti\s*gores|antigores|screen\s*protector|holder|stylus|pencil)\b/i;

export function isAccessoryTransactionRincian(rincian: string): boolean {
  return ACCESSORY_RINCIAN_REGEX.test(rincian || "");
}

function normalizeHistoryMetrics(raw: unknown): LajulMetrics {
  const m = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    unit_terjual: Number(m.unit_terjual) || 0,
    cash: typeof m.cash === "string" ? m.cash : String(m.cash ?? "0"),
    debit: typeof m.debit === "string" ? m.debit : String(m.debit ?? "0"),
    ...(typeof m.debit_bca === "string" ? { debit_bca: m.debit_bca } : {}),
    ...(typeof m.debit_bri === "string" ? { debit_bri: m.debit_bri } : {}),
    transfer: typeof m.transfer === "string" ? m.transfer : String(m.transfer ?? "0"),
    ...(typeof m.transfer_bca === "string" ? { transfer_bca: m.transfer_bca } : {}),
    ...(typeof m.transfer_bri === "string" ? { transfer_bri: m.transfer_bri } : {}),
    total_payment:
      typeof m.total_payment === "string"
        ? m.total_payment
        : String(m.total_payment ?? "0"),
  };
}

function normalizeHistoryBrands(
  rawBrands: unknown,
  tanggal: string
): LajulBrandDoc[] {
  if (!rawBrands || typeof rawBrands !== "object") return [];

  const movedAccTx: LajulTransaksi[] = [];
  let accBrandEntry: LajulBrandDoc | null = null;
  const nonAccEntries: LajulBrandDoc[] = [];

  for (const [brandKey, val] of Object.entries(
    rawBrands as Record<string, unknown>
  )) {
    const entry = (val && typeof val === "object" ? val : {}) as Record<
      string,
      unknown
    >;
    const rawTx = Array.isArray(entry.transaksi) ? entry.transaksi : [];
    const parsedTx: LajulTransaksi[] = rawTx.map((item, idx) => {
      const tx = (item && typeof item === "object" ? item : {}) as Record<
        string,
        unknown
      >;
      return {
        no: typeof tx.no === "number" ? tx.no : Number(tx.no) || idx + 1,
        rincian: typeof tx.rincian === "string" ? tx.rincian : "",
        ...(typeof tx.komentar === "string" && tx.komentar.trim()
          ? { komentar: tx.komentar }
          : {}),
        user: typeof tx.user === "string" ? tx.user : "",
        metode: typeof tx.metode === "string" ? tx.metode : "",
        harga: Number(tx.harga) || 0,
      };
    });

    const keyLower = brandKey.toLowerCase();
    const brandName =
      typeof entry.brand_name === "string" && entry.brand_name.trim()
        ? entry.brand_name
        : brandKey.toUpperCase();

    if (keyLower === "acc") {
      accBrandEntry = {
        brand_key: "acc",
        brand_name: brandName,
        tanggal,
        no_sell: parsedTx.length === 0,
        total_transaksi: parsedTx.length,
        transaksi: parsedTx,
      };
      continue;
    }

    const hpTx: LajulTransaksi[] = [];
    for (const tx of parsedTx) {
      if (isAccessoryTransactionRincian(tx.rincian)) {
        movedAccTx.push(tx);
      } else {
        hpTx.push(tx);
      }
    }

    const renumberedHpTx = hpTx.map((tx, idx) => ({ ...tx, no: idx + 1 }));
    nonAccEntries.push({
      brand_key: keyLower,
      brand_name: brandName,
      tanggal,
      no_sell: renumberedHpTx.length === 0,
      total_transaksi: renumberedHpTx.length,
      transaksi: renumberedHpTx,
    });
  }

  const combinedAccTx = [
    ...(movedAccTx),
    ...(accBrandEntry?.transaksi || []),
  ].map((tx, idx) => ({ ...tx, no: idx + 1 }));

  if (accBrandEntry || combinedAccTx.length > 0) {
    nonAccEntries.push({
      brand_key: "acc",
      brand_name: accBrandEntry?.brand_name || "ACC",
      tanggal,
      no_sell: combinedAccTx.length === 0,
      total_transaksi: combinedAccTx.length,
      transaksi: combinedAccTx,
    });
  }

  nonAccEntries.sort((a, b) => {
    const idxA = HISTORY_BRAND_ORDER.indexOf(a.brand_key);
    const idxB = HISTORY_BRAND_ORDER.indexOf(b.brand_key);
    return (idxA === -1 ? 99 : idxA) - (idxB === -1 ? 99 : idxB);
  });

  return nonAccEntries;
}

function parseAllHistorySnapshot(
  docId: string,
  data: Record<string, unknown>
): AllHistoryDoc {
  const dateIso =
    typeof data.date_iso === "string" && data.date_iso.trim()
      ? data.date_iso.trim()
      : docId;
  const tanggal =
    typeof data.tanggal === "string" ? data.tanggal : dateIso;
  const month =
    typeof data.month === "string" && data.month.trim()
      ? data.month.trim()
      : dateIso.slice(0, 7);

  return {
    id: docId,
    date_iso: dateIso,
    tanggal,
    month,
    total_rows: Number(data.total_rows) || 0,
    updated_at: typeof data.updated_at === "string" ? data.updated_at : "",
    metrics: normalizeHistoryMetrics(data.metrics),
    brands: normalizeHistoryBrands(data.brands, tanggal),
  };
}

export async function getStokFromDb(
  throwOnError = false
): Promise<{ items: StokItem[]; summary: StokSummary | null }> {
  try {
    const q = query(collection(db, "stok"));
    const snapshot = throwOnError
      ? await fetchCollectionReliable(q)
      : await getDocs(q);
    let summary: StokSummary | null = null;
    const items: StokItem[] = [];

    snapshot.docs.forEach((docSnap) => {
      if (docSnap.id === "ringkasan") {
        summary = docSnap.data() as StokSummary;
      } else {
        const d = docSnap.data();
        items.push({
          id: docSnap.id,
          brand: d.brand || "Lainnya",
          tipe: d.tipe || "",
          kategori: typeof d.kategori === "string" && d.kategori.trim() ? d.kategori.trim().toLowerCase() : "handphone",
          total_stok: Number(d.total_stok) || 0,
          tanggal: d.tanggal || "",
          rincian_warna: Array.isArray(d.rincian_warna) ? d.rincian_warna : [],
        });
      }
    });

    items.sort((a, b) =>
      a.tipe.localeCompare(b.tipe, undefined, { numeric: true, sensitivity: "base" })
    );

    return { items, summary };
  } catch (err) {
    console.warn("Error fetching stok:", err);
    if (throwOnError) throw err;
    return { items: [], summary: null };
  }
}

export function subscribeToStok(
  onUpdate: (data: { items: StokItem[]; summary: StokSummary | null }) => void,
  onError?: (error: Error) => void
): () => void {
  const q = query(collection(db, "stok"));
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snapshot) => {
      let summary: StokSummary | null = null;
      const items: StokItem[] = [];

      snapshot.docs.forEach((docSnap) => {
        if (docSnap.id === "ringkasan") {
          summary = docSnap.data() as StokSummary;
        } else {
          const d = docSnap.data();
          items.push({
            id: docSnap.id,
            brand: d.brand || "Lainnya",
            tipe: d.tipe || "",
            kategori: typeof d.kategori === "string" && d.kategori.trim() ? d.kategori.trim().toLowerCase() : "handphone",
            total_stok: Number(d.total_stok) || 0,
            tanggal: d.tanggal || "",
            rincian_warna: Array.isArray(d.rincian_warna) ? d.rincian_warna : [],
          });
        }
      });

      items.sort((a, b) =>
        a.tipe.localeCompare(b.tipe, undefined, { numeric: true, sensitivity: "base" })
      );

      onUpdate({ items, summary });
    },
    (err) => {
      console.warn("Firestore stok snapshot listener error:", err);
      if (onError) onError(err);
    }
  );
}

// Fetch history documents for a specific month (YYYY-MM), sorted descending by date_iso client-side
export async function getHistoryByMonthFromDb(
  month: string
): Promise<AllHistoryDoc[]> {
  const q = query(
    collection(db, ALL_HISTORY_COLLECTION),
    where("month", "==", month)
  );

  let snapshot: QuerySnapshot<DocumentData>;
  try {
    snapshot = await getDocsFromServer(q);
  } catch {
    snapshot = await getDocs(q);
  }

  const docs = snapshot.docs.map((docSnap) =>
    parseAllHistorySnapshot(docSnap.id, docSnap.data() as Record<string, unknown>)
  );

  docs.sort((a, b) => b.date_iso.localeCompare(a.date_iso));
  return docs;
}

// Fetch a single day's history document by document ID (YYYY-MM-DD) — 1 document read
export async function getHistoryByDateFromDb(
  dateIso: string
): Promise<AllHistoryDoc | null> {
  const docRef = doc(db, ALL_HISTORY_COLLECTION, dateIso);

  let docSnap;
  try {
    docSnap = await getDocFromServer(docRef);
  } catch {
    docSnap = await getDoc(docRef);
  }

  if (!docSnap.exists()) return null;
  return parseAllHistorySnapshot(
    docSnap.id,
    docSnap.data() as Record<string, unknown>
  );
}

// Fetch only the most recent 1 history document (1 read) to discover latest active month
export async function getLatestHistoryDocFromDb(): Promise<AllHistoryDoc | null> {
  const q = query(
    collection(db, ALL_HISTORY_COLLECTION),
    orderBy("date_iso", "desc"),
    limit(1)
  );

  let snapshot: QuerySnapshot<DocumentData>;
  try {
    snapshot = await getDocsFromServer(q);
  } catch {
    snapshot = await getDocs(q);
  }

  if (snapshot.empty) return null;
  const first = snapshot.docs[0];
  return parseAllHistorySnapshot(
    first.id,
    first.data() as Record<string, unknown>
  );
}

// ============================================================================
// HARGA (PRICE LIST) COLLECTION
// ============================================================================

export type HargaTierId = "user" | "konter";

export interface HargaDbItem {
  tipe: string;
  nama?: string;
  ram: string;
  harga: number;
  cashback: number;
}

export interface HargaBrandGroup {
  merk: string;
  detail: HargaDbItem[];
}

export interface HargaDoc {
  id: string;
  source_file: string;
  total_units: number;
  updated_at: string;
  file_hash?: string;
  brands: HargaBrandGroup[];
}

export const HARGA_COLLECTION = "harga";

function normalizeHargaBrands(raw: unknown): HargaBrandGroup[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((b): b is Record<string, unknown> => Boolean(b && typeof b === "object"))
    .map((b) => {
      const merk =
        typeof b.merk === "string" && b.merk.trim() ? b.merk.trim() : "LAINNYA";
      const rawDetail = Array.isArray(b.detail) ? b.detail : [];
      const detail: HargaDbItem[] = rawDetail
        .filter(
          (item): item is Record<string, unknown> =>
            Boolean(item && typeof item === "object")
        )
        .map((item) => ({
          tipe: typeof item.tipe === "string" ? item.tipe.trim() : "",
          ...(typeof item.nama === "string" && item.nama.trim()
            ? { nama: item.nama.trim() }
            : {}),
          ram: typeof item.ram === "string" ? item.ram.trim() : "",
          harga: Number(item.harga) || 0,
          cashback: Number(item.cashback) || 0,
        }));
      return { merk, detail };
    });
}

export async function getHargaFromDb(
  throwOnError = false
): Promise<{ user: HargaDoc | null; konter: HargaDoc | null }> {
  try {
    const q = query(collection(db, HARGA_COLLECTION));
    const snapshot = throwOnError
      ? await fetchCollectionReliable(q)
      : await getDocs(q);

    let user: HargaDoc | null = null;
    let konter: HargaDoc | null = null;

    snapshot.docs.forEach((docSnap) => {
      const d = docSnap.data() as Record<string, unknown>;
      const parsed: HargaDoc = {
        id: docSnap.id,
        source_file:
          typeof d.source_file === "string" ? d.source_file : "",
        total_units: Number(d.total_units) || 0,
        updated_at:
          typeof d.updated_at === "string" ? d.updated_at : "",
        ...(typeof d.file_hash === "string" ? { file_hash: d.file_hash } : {}),
        brands: normalizeHargaBrands(d.brands),
      };

      if (docSnap.id.toLowerCase() === "user") {
        user = parsed;
      } else if (docSnap.id.toLowerCase() === "konter") {
        konter = parsed;
      }
    });

    return { user, konter };
  } catch (err) {
    console.warn("Error fetching harga:", err);
    if (throwOnError) throw err;
    return { user: null, konter: null };
  }
}

// ============================================================================
// PROMPT TEMPLATES COLLECTION
// ============================================================================

export const PROMPT_TEMPLATES_COLLECTION = "prompt_templates";
export const CONTENT_PROMPT_DOC_ID = "content_prompt";

export interface PromptTemplateDoc {
  id: string;
  template: string;
  updatedAt: string;
  createdAt?: string;
}

export interface PromptTemplateSnapshotInfo {
  exists: boolean;
  isFromCache: boolean;
  hasPendingWrites: boolean;
}

export function subscribeToPromptTemplate(
  docId: string,
  onUpdate: (data: PromptTemplateDoc | null, info: PromptTemplateSnapshotInfo) => void,
  onError?: (error: Error) => void
): () => void {
  const docRef = doc(db, PROMPT_TEMPLATES_COLLECTION, docId);
  return onSnapshot(
    docRef,
    { includeMetadataChanges: true },
    (docSnap) => {
      const info: PromptTemplateSnapshotInfo = {
        exists: docSnap.exists(),
        isFromCache: docSnap.metadata.fromCache,
        hasPendingWrites: docSnap.metadata.hasPendingWrites,
      };

      if (!docSnap.exists()) {
        onUpdate(null, info);
        return;
      }

      const raw = docSnap.data();
      const template = typeof raw.template === "string" ? raw.template : "";
      onUpdate(
        {
          id: docSnap.id,
          template,
          updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : "",
          ...(typeof raw.createdAt === "string" ? { createdAt: raw.createdAt } : {}),
        },
        info
      );
    },
    (err) => {
      console.warn("Firestore prompt template listener error:", err);
      if (onError) onError(err);
    }
  );
}

export async function savePromptTemplateToDb(
  template: string,
  docId = CONTENT_PROMPT_DOC_ID,
  options?: { isInitialSeed?: boolean }
): Promise<{ synced: boolean }> {
  const docRef = doc(db, PROMPT_TEMPLATES_COLLECTION, docId);
  const now = new Date().toISOString();
  const payload: PromptTemplateDoc = {
    id: docId,
    template,
    updatedAt: now,
    ...(options?.isInitialSeed ? { createdAt: now } : {}),
  };

  // Race against timeout so offline writes resolve to queued state instead of hanging,
  // while fast permission-denied errors surface immediately.
  const writePromise = setDoc(docRef, payload, { merge: true }).then(() => true);
  const synced = await Promise.race([
    writePromise,
    new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 4000)),
  ]);
  return { synced };
}
