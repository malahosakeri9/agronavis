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

export const offlineStorage = {
  getCachedSession: () => safeGet<CachedUserSession | null>(KEYS.AUTH_SESSION, null),
  setCachedSession: (session: CachedUserSession | null) => safeSet(KEYS.AUTH_SESSION, session),

  getFarms: () => safeGet<LocalFarmRecord[]>(KEYS.FARMS, []),
  setFarms: (farms: LocalFarmRecord[]) => safeSet(KEYS.FARMS, farms),

  getFields: () => safeGet<LocalFieldRecord[]>(KEYS.FIELDS, []),
  setFields: (fields: LocalFieldRecord[]) => safeSet(KEYS.FIELDS, fields),

  getCrops: () => safeGet<Record<string, unknown>[]>(KEYS.CROPS, []),
  setCrops: (crops: Record<string, unknown>[]) => safeSet(KEYS.CROPS, crops),

  getEquipment: () => safeGet<Record<string, unknown>[]>(KEYS.EQUIPMENT, []),
  setEquipment: (equipment: Record<string, unknown>[]) => safeSet(KEYS.EQUIPMENT, equipment),

  getYields: () => safeGet<Record<string, unknown>[]>(KEYS.YIELDS, []),
  setYields: (yields: Record<string, unknown>[]) => safeSet(KEYS.YIELDS, yields),

  getTasks: () => safeGet<Record<string, unknown>[]>(KEYS.TASKS, []),
  setTasks: (tasks: Record<string, unknown>[]) => safeSet(KEYS.TASKS, tasks),

  getSoilDistricts: () => safeGet<Record<string, unknown>[]>(KEYS.SOIL_DISTRICTS, []),
  setSoilDistricts: (rows: Record<string, unknown>[]) => safeSet(KEYS.SOIL_DISTRICTS, rows),

  getDiseaseWiki: () => safeGet<Record<string, unknown>[]>(KEYS.DISEASE_WIKI, []),
  setDiseaseWiki: (rows: Record<string, unknown>[]) => safeSet(KEYS.DISEASE_WIKI, rows),

  getScanHistory: () => safeGet<QueuedScan[]>(KEYS.SCANS_HISTORY, []),
  addScanToHistory: async (scan: QueuedScan) => {
    const existing = await safeGet<QueuedScan[]>(KEYS.SCANS_HISTORY, []);
    await safeSet(KEYS.SCANS_HISTORY, [scan, ...existing].slice(0, 100));
  },

  getPendingScans: () => safeGet<QueuedScan[]>(KEYS.PENDING_SCANS, []),
  queuePendingScan: async (scan: QueuedScan) => {
    const pending = await safeGet<QueuedScan[]>(KEYS.PENDING_SCANS, []);
    await safeSet(KEYS.PENDING_SCANS, [scan, ...pending]);
  },
  clearPendingScans: () => safeSet(KEYS.PENDING_SCANS, []),

  getWeatherCache: () => safeGet<Record<string, unknown> | null>(KEYS.WEATHER_CACHE, null),
  setWeatherCache: (weather: Record<string, unknown>) => safeSet(KEYS.WEATHER_CACHE, weather),
};
