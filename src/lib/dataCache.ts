import {
  AllHistoryDoc,
  ContentItem,
  HargaDoc,
  StokItem,
  StokSummary,
  getContentsFromDb,
  getHargaFromDb,
  getHistoryByDateFromDb,
  getHistoryByMonthFromDb,
  getLatestHistoryDocFromDb,
  getStokFromDb,
  seedContentsToDb,
} from "@/lib/firebase";
import { INITIAL_BRIEF_DATA } from "@/lib/initialData";

const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const CACHE_KEY_CONTENTS = "semarang_cell_cache_contents_v2";
const CACHE_KEY_STOK = "semarang_cell_cache_stok_v3";
const CACHE_KEY_HARGA = "semarang_cell_cache_harga_v1";
const CACHE_KEY_HISTORY_MONTH_PREFIX = "semarang_cell_cache_history_month_v3_";
const CACHE_KEY_HISTORY_DAY_PREFIX = "semarang_cell_cache_history_day_v3_";
const CACHE_KEY_HISTORY_LATEST = "semarang_cell_cache_history_latest_v3";

interface CacheEntry<T> {
  timestamp: number;
  data: T;
}

export interface StokCachePayload {
  items: StokItem[];
  summary: StokSummary | null;
}

export interface HargaCachePayload {
  user: HargaDoc | null;
  konter: HargaDoc | null;
}

const memoryCache = new Map<string, CacheEntry<unknown>>();
const inFlightRequests = new Map<string, Promise<unknown>>();

function isBrowser(): boolean {
  return typeof window !== "undefined";
}

function isOffline(): boolean {
  return typeof navigator !== "undefined" && !navigator.onLine;
}

function removeCache(key: string): void {
  memoryCache.delete(key);
  if (!isBrowser()) return;
  try {
    localStorage.removeItem(key);
  } catch {
    // Ignore storage errors
  }
}

function readCache<T>(
  key: string,
  allowStale = false,
  isValid?: (data: T) => boolean
): T | null {
  const now = Date.now();
  const mem = memoryCache.get(key) as CacheEntry<T> | undefined;
  if (mem) {
    if (isValid && !isValid(mem.data)) {
      removeCache(key);
    } else if (allowStale || now - mem.timestamp < CACHE_TTL_MS) {
      return mem.data;
    }
  }

  if (!isBrowser()) return null;

  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEntry<T>;
    if (
      parsed &&
      typeof parsed.timestamp === "number" &&
      "data" in parsed
    ) {
      if (isValid && !isValid(parsed.data)) {
        removeCache(key);
        return null;
      }
      if (allowStale || now - parsed.timestamp < CACHE_TTL_MS) {
        memoryCache.set(key, parsed);
        return parsed.data;
      }
    }
  } catch {
    // Ignore storage read errors
  }

  return null;
}

function writeCache<T>(key: string, data: T): void {
  const entry: CacheEntry<T> = {
    timestamp: Date.now(),
    data,
  };
  memoryCache.set(key, entry);

  if (!isBrowser()) return;
  try {
    localStorage.setItem(key, JSON.stringify(entry));
  } catch {
    // Ignore storage quota errors
  }
}

async function fetchWithCache<T>(
  key: string,
  fetcher: () => Promise<T>,
  options: {
    force?: boolean;
    isValid?: (data: T) => boolean;
  } = {}
): Promise<{ data: T; fromCache: boolean }> {
  const { force = false, isValid } = options;

  if (!force) {
    const fresh = readCache<T>(key, false, isValid);
    if (fresh !== null) {
      return { data: fresh, fromCache: true };
    }
  }

  if (isOffline()) {
    const stale = readCache<T>(key, true, isValid);
    if (stale !== null) {
      return { data: stale, fromCache: true };
    }
  }

  if (!force) {
    const existing = inFlightRequests.get(key) as Promise<T> | undefined;
    if (existing) {
      const data = await existing;
      return { data, fromCache: false };
    }
  }

  const requestPromise = (async () => {
    const data = await fetcher();
    // Never cache empty payloads so transient offline/cache misses self-heal
    if (!isValid || isValid(data)) {
      writeCache(key, data);
    }
    return data;
  })();

  inFlightRequests.set(key, requestPromise);

  try {
    const data = await requestPromise;
    return { data, fromCache: false };
  } catch (err) {
    const stale = readCache<T>(key, true, isValid);
    if (stale !== null) {
      return { data: stale, fromCache: true };
    }
    throw err;
  } finally {
    if (inFlightRequests.get(key) === requestPromise) {
      inFlightRequests.delete(key);
    }
  }
}

export async function fetchStokCached(
  force = false
): Promise<StokCachePayload & { fromCache: boolean }> {
  const { data, fromCache } = await fetchWithCache<StokCachePayload>(
    CACHE_KEY_STOK,
    () => getStokFromDb(true),
    {
      force,
      isValid: (d) => Array.isArray(d.items) && d.items.length > 0,
    }
  );
  return { ...data, fromCache };
}

export async function fetchHistoryMonthCached(
  month: string,
  force = false
): Promise<{ docs: AllHistoryDoc[]; fromCache: boolean }> {
  const key = `${CACHE_KEY_HISTORY_MONTH_PREFIX}${month}`;
  const { data, fromCache } = await fetchWithCache<AllHistoryDoc[]>(
    key,
    async () => {
      const docs = await getHistoryByMonthFromDb(month);
      // Warm per-day cache from month query so switching to a day costs 0 reads
      docs.forEach((docItem) => {
        writeCache(`${CACHE_KEY_HISTORY_DAY_PREFIX}${docItem.date_iso}`, docItem);
      });
      return docs;
    },
    {
      force,
      isValid: (d) => Array.isArray(d),
    }
  );
  return { docs: data, fromCache };
}

export async function fetchHistoryDateCached(
  dateIso: string,
  force = false
): Promise<{ doc: AllHistoryDoc | null; fromCache: boolean }> {
  const monthKey = `${CACHE_KEY_HISTORY_MONTH_PREFIX}${dateIso.slice(0, 7)}`;

  if (!force) {
    const cachedMonth = readCache<AllHistoryDoc[]>(monthKey, false, (d) =>
      Array.isArray(d)
    );
    if (cachedMonth !== null) {
      const found = cachedMonth.find((item) => item.date_iso === dateIso) ?? null;
      return { doc: found, fromCache: true };
    }
  }

  const dayKey = `${CACHE_KEY_HISTORY_DAY_PREFIX}${dateIso}`;
  const { data, fromCache } = await fetchWithCache<AllHistoryDoc | null>(
    dayKey,
    () => getHistoryByDateFromDb(dateIso),
    {
      force,
      isValid: (d) => d === null || typeof d.date_iso === "string",
    }
  );
  return { doc: data, fromCache };
}

export async function fetchLatestHistoryDocCached(
  force = false
): Promise<{ doc: AllHistoryDoc | null; fromCache: boolean }> {
  const { data, fromCache } = await fetchWithCache<AllHistoryDoc | null>(
    CACHE_KEY_HISTORY_LATEST,
    () => getLatestHistoryDocFromDb(),
    {
      force,
      isValid: (d) => d !== null && typeof d.date_iso === "string",
    }
  );
  return { doc: data, fromCache };
}

export async function fetchContentsCached(
  force = false
): Promise<{ items: ContentItem[]; fromCache: boolean }> {
  try {
    const { data, fromCache } = await fetchWithCache<ContentItem[]>(
      CACHE_KEY_CONTENTS,
      async () => {
        const remote = await getContentsFromDb();
        if (remote.length > 0) return remote;
        // Empty database on server: seed INITIAL_BRIEF_DATA once
        await seedContentsToDb(INITIAL_BRIEF_DATA).catch(console.error);
        return INITIAL_BRIEF_DATA;
      },
      {
        force,
        isValid: (d) => Array.isArray(d) && d.length > 0,
      }
    );
    return { items: data, fromCache };
  } catch {
    return { items: INITIAL_BRIEF_DATA, fromCache: true };
  }
}

export async function fetchHargaCached(
  force = false
): Promise<HargaCachePayload & { fromCache: boolean }> {
  const { data, fromCache } = await fetchWithCache<HargaCachePayload>(
    CACHE_KEY_HARGA,
    () => getHargaFromDb(true),
    {
      force,
      isValid: (d) => Boolean(d.user || d.konter),
    }
  );
  return { ...data, fromCache };
}

export function setContentsCache(items: ContentItem[]): void {
  writeCache(CACHE_KEY_CONTENTS, items);
}
