import localforage from 'localforage';

export interface CachedUserSession {
  userId: string;
  email: string;
  fullName?: string;
  accessToken?: string;
  cachedAt: string;
}

export interface QueuedScan {
  client_scan_id: string;
  owner_id?: string;
  farm_id?: string | null;
  field_id?: string | null;
  crop_name: string;
  disease_name: string;
  class_key: string;
  confidence: number;
  low_confidence_warning: boolean;
  inference_mode: 'online' | 'offline_onnx';
  clip_plant_score?: number;
  treatment_summary?: string;
  created_at: string;
  synced?: boolean;
}

export interface LocalFarmRecord {
  id: string;
  name: string;
  state: string;
  district: string;
  total_area_ha: number;
  latitude?: number;
  longitude?: number;
  created_at: string;
}

export interface LocalFieldRecord {
  id: string;
  farm_id: string;
  name: string;
  boundary_geojson: GeoJSON.Polygon | GeoJSON.Feature<GeoJSON.Polygon>;
  area_hectares: number;
  area_acres: number;
  centroid_lat?: number;
  centroid_lng?: number;
  soil_type?: string;
  irrigation_type?: string;
  created_at: string;
}

const KEYS = {
  AUTH_SESSION: 'agronavis_auth_session',
  FARMS: 'agronavis_farms',
  FIELDS: 'agronavis_fields',
  CROPS: 'agronavis_crops',
  EQUIPMENT: 'agronavis_equipment',
  YIELDS: 'agronavis_yields',
  TASKS: 'agronavis_tasks',
  SOIL_DISTRICTS: 'agronavis_soil_districts',
  DISEASE_WIKI: 'agronavis_disease_wiki',
  SCANS_HISTORY: 'agronavis_scans_history',
  PENDING_SCANS: 'agronavis_pending_scans',
  WEATHER_CACHE: 'agronavis_weather_cache',
  LAST_ADVISORY: 'agronavis_last_advisory',
} as const;

let storeConfigured = false;
function getStore(): LocalForage {
  if (!storeConfigured && typeof window !== 'undefined') {
    localforage.config({
      name: 'AgroNavisOfflineDB',
      storeName: 'agronavis_records',
      description: 'IndexedDB offline storage for farms, soil, wiki, weather, and pending scans',
    });
    storeConfigured = true;
  }
  return localforage;
}

async function safeGet<T>(key: string, fallback: T): Promise<T> {
  if (typeof window === 'undefined') return fallback;
  try {
    const val = await getStore().getItem<T>(key);
    return val ?? fallback;
  } catch {
    return fallback;
  }
}

async function safeSet<T>(key: string, value: T): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    await getStore().setItem(key, value);
  } catch {
    // Ignore storage quota errors in restricted test environments
  }
}

async function resolveScope(explicitScope?: string | null): Promise<string> {
  if (explicitScope && explicitScope.trim()) return explicitScope.trim();
  const session = await safeGet<CachedUserSession | null>(KEYS.AUTH_SESSION, null);
  return session?.userId?.trim() || 'guest';
}

function scopedKey(baseKey: string, scope: string): string {
  return `${baseKey}__${scope}`;
}

export const offlineStorage = {
  getCachedSession: () => safeGet<CachedUserSession | null>(KEYS.AUTH_SESSION, null),
  setCachedSession: (session: CachedUserSession | null) => safeSet(KEYS.AUTH_SESSION, session),

  getFarms: async (userId?: string | null) =>
    safeGet<LocalFarmRecord[]>(scopedKey(KEYS.FARMS, await resolveScope(userId)), []),
  setFarms: async (farms: LocalFarmRecord[], userId?: string | null) =>
    safeSet(scopedKey(KEYS.FARMS, await resolveScope(userId)), farms),

  getFields: async (userId?: string | null) =>
    safeGet<LocalFieldRecord[]>(scopedKey(KEYS.FIELDS, await resolveScope(userId)), []),
  setFields: async (fields: LocalFieldRecord[], userId?: string | null) =>
    safeSet(scopedKey(KEYS.FIELDS, await resolveScope(userId)), fields),

  getCrops: async (userId?: string | null) =>
    safeGet<Record<string, unknown>[]>(scopedKey(KEYS.CROPS, await resolveScope(userId)), []),
  setCrops: async (crops: Record<string, unknown>[], userId?: string | null) =>
    safeSet(scopedKey(KEYS.CROPS, await resolveScope(userId)), crops),

  getEquipment: async (userId?: string | null) =>
    safeGet<Record<string, unknown>[]>(scopedKey(KEYS.EQUIPMENT, await resolveScope(userId)), []),
  setEquipment: async (equipment: Record<string, unknown>[], userId?: string | null) =>
    safeSet(scopedKey(KEYS.EQUIPMENT, await resolveScope(userId)), equipment),

  getYields: async (userId?: string | null) =>
    safeGet<Record<string, unknown>[]>(scopedKey(KEYS.YIELDS, await resolveScope(userId)), []),
  setYields: async (yields: Record<string, unknown>[], userId?: string | null) =>
    safeSet(scopedKey(KEYS.YIELDS, await resolveScope(userId)), yields),

  getTasks: async (userId?: string | null) =>
    safeGet<Record<string, unknown>[]>(scopedKey(KEYS.TASKS, await resolveScope(userId)), []),
  setTasks: async (tasks: Record<string, unknown>[], userId?: string | null) =>
    safeSet(scopedKey(KEYS.TASKS, await resolveScope(userId)), tasks),

  getSoilDistricts: () => safeGet<Record<string, unknown>[]>(KEYS.SOIL_DISTRICTS, []),
  setSoilDistricts: (rows: Record<string, unknown>[]) => safeSet(KEYS.SOIL_DISTRICTS, rows),

  getDiseaseWiki: () => safeGet<Record<string, unknown>[]>(KEYS.DISEASE_WIKI, []),
  setDiseaseWiki: (rows: Record<string, unknown>[]) => safeSet(KEYS.DISEASE_WIKI, rows),

  getScanHistory: async (userId?: string | null) => {
    const scope = await resolveScope(userId);
    const rows = await safeGet<QueuedScan[]>(scopedKey(KEYS.SCANS_HISTORY, scope), []);
    return rows.filter((s) => !s.owner_id || s.owner_id === scope);
  },
  addScanToHistory: async (scan: QueuedScan, userId?: string | null) => {
    const scope = await resolveScope(userId);
    const key = scopedKey(KEYS.SCANS_HISTORY, scope);
    const existing = await safeGet<QueuedScan[]>(key, []);
    const tagged: QueuedScan = { ...scan, owner_id: scope };
    const filtered = existing.filter(
      (s) => s.client_scan_id !== tagged.client_scan_id && (!s.owner_id || s.owner_id === scope)
    );
    await safeSet(key, [tagged, ...filtered].slice(0, 100));
  },
  setScanHistory: async (scans: QueuedScan[], userId?: string | null) => {
    const scope = await resolveScope(userId);
    await safeSet(
      scopedKey(KEYS.SCANS_HISTORY, scope),
      scans.map((s) => ({ ...s, owner_id: scope })).slice(0, 100)
    );
  },
  markScansSynced: async (clientScanIds: string[], userId?: string | null) => {
    const scope = await resolveScope(userId);
    const key = scopedKey(KEYS.SCANS_HISTORY, scope);
    const existing = await safeGet<QueuedScan[]>(key, []);
    const idSet = new Set(clientScanIds);
    const updated = existing.map((s) =>
      idSet.has(s.client_scan_id) ? { ...s, synced: true } : s
    );
    await safeSet(key, updated);
  },

  getPendingScans: async (userId?: string | null) => {
    const scope = await resolveScope(userId);
    const rows = await safeGet<QueuedScan[]>(scopedKey(KEYS.PENDING_SCANS, scope), []);
    return rows.filter((s) => !s.owner_id || s.owner_id === scope);
  },
  queuePendingScan: async (scan: QueuedScan, userId?: string | null) => {
    const scope = await resolveScope(userId);
    const key = scopedKey(KEYS.PENDING_SCANS, scope);
    const pending = await safeGet<QueuedScan[]>(key, []);
    const tagged: QueuedScan = { ...scan, owner_id: scope };
    const deduped = pending.filter((s) => s.client_scan_id !== tagged.client_scan_id);
    await safeSet(key, [tagged, ...deduped]);
  },
  clearPendingScans: async (userId?: string | null) => {
    const scope = await resolveScope(userId);
    await safeSet(scopedKey(KEYS.PENDING_SCANS, scope), []);
  },

  getWeatherCache: () => safeGet<Record<string, unknown> | null>(KEYS.WEATHER_CACHE, null),
  setWeatherCache: (weather: Record<string, unknown>) => safeSet(KEYS.WEATHER_CACHE, weather),
};
