import area from '@turf/area';
import centroid from '@turf/centroid';
import { polygon } from '@turf/helpers';

export interface DiseaseItem {
  id: number;
  class_index: number;
  class_key: string;
  crop_name: string;
  disease_name: string;
  is_healthy: boolean;
  severity: string;
  pathogen_type: string;
  symptoms: string;
  treatment: string;
  prevention: string;
  organic_remedy: string;
  chemical_remedy: string;
}

export interface DistrictSoilItem {
  id: number;
  state: string;
  district: string;
  nitrogen_kg_ha: number;
  phosphorus_kg_ha: number;
  potassium_kg_ha: number;
  ph: number;
  soil_type: string;
  n_status: string;
  p_status: string;
  k_status: string;
  ph_status: string;
  latitude: number;
  longitude: number;
}

export interface CropAdvisoryBaseline {
  crop_name: string;
  base_yield_t_ha: number;
  target_n: number;
  target_p: number;
  target_k: number;
  optimal_ph: [number, number];
  duration_days: number;
}

export function computePolygonMetrics(latLngPoints: [number, number][]) {
  if (latLngPoints.length < 3) {
    return { areaHectares: 0, areaAcres: 0, centroidLat: null, centroidLng: null, geojson: null };
  }
  // GeoJSON uses [lng, lat] order and closed ring
  const ring = latLngPoints.map(([lat, lng]) => [lng, lat]);
  ring.push([...ring[0]]);
  const poly = polygon([ring]);
  const sqMeters = area(poly);
  const areaHectares = Number((sqMeters / 10000).toFixed(4));
  const areaAcres = Number((areaHectares * 2.47105).toFixed(4));
  const center = centroid(poly);
  return {
    areaHectares,
    areaAcres,
    centroidLng: Number(center.geometry.coordinates[0].toFixed(6)),
    centroidLat: Number(center.geometry.coordinates[1].toFixed(6)),
    geojson: poly.geometry,
  };
}

export function calculateFertilizerLocal(params: {
  crop: CropAdvisoryBaseline;
  areaHectares: number;
  nitrogen: number;
  phosphorus: number;
  potassium: number;
  ph: number;
}) {
  const nMult = params.nitrogen < 240 ? 1.2 : params.nitrogen > 480 ? 0.8 : 1.0;
  const pMult = params.phosphorus < 12 ? 1.2 : params.phosphorus > 25 ? 0.8 : 1.0;
  const kMult = params.potassium < 120 ? 1.2 : params.potassium > 280 ? 0.8 : 1.0;

  const totalN = params.crop.target_n * nMult * params.areaHectares;
  const totalP = params.crop.target_p * pMult * params.areaHectares;
  const totalK = params.crop.target_k * kMult * params.areaHectares;

  const ureaKg = Number((totalN / 0.46).toFixed(2));
  const sspKg = Number((totalP / 0.16).toFixed(2));
  const mopKg = Number((totalK / 0.6).toFixed(2));

  return {
    ureaKg,
    ureaBags: Number((ureaKg / 50).toFixed(2)),
    sspKg,
    sspBags: Number((sspKg / 50).toFixed(2)),
    mopKg,
    mopBags: Number((mopKg / 50).toFixed(2)),
  };
}

export function calculateYieldLocal(params: {
  crop: CropAdvisoryBaseline;
  areaHectares: number;
  nitrogen: number;
  phosphorus: number;
  potassium: number;
  ph: number;
}) {
  const score = (val: number, low: number, high: number) =>
    val >= low && val <= high
      ? 1.05
      : val < low
      ? Number(Math.min(1.0, 0.72 + 0.28 * Math.max(0.65, val / Math.max(low, 1e-6))).toFixed(3))
      : 1.0;
  const [phLow, phHigh] = params.crop.optimal_ph;
  const phFactor =
    params.ph >= phLow && params.ph <= phHigh
      ? 1.05
      : Number(Math.max(0.7, 1.0 - (params.ph < phLow ? phLow - params.ph : params.ph - phHigh) * 0.12).toFixed(3));

  const nFactor = score(params.nitrogen, 240, 480);
  const pFactor = score(params.phosphorus, 14, 30);
  const kFactor = score(params.potassium, 140, 300);

  const raw = 0.35 * nFactor + 0.25 * pFactor + 0.2 * kFactor + 0.2 * phFactor;
  const soilQualityFactor = Number(Math.min(1.15, Math.max(0.7, raw)).toFixed(3));
  const estimatedTonnes = Number(
    (params.areaHectares * params.crop.base_yield_t_ha * soilQualityFactor).toFixed(2)
  );

  return {
    soilQualityFactor,
    estimatedTonnes,
    estimatedQuintals: Number((estimatedTonnes * 10).toFixed(1)),
    factors: { nFactor, pFactor, kFactor, phFactor },
  };
}
