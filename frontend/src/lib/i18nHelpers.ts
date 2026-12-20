import type { TFunction } from 'i18next';
import districtNamesRaw from '@/data/district_names_i18n.json';
import type { SupportedLang } from '@/i18n/config';

const DISTRICT_MAP = districtNamesRaw as Record<string, Record<string, string>>;

export function localizeDistrict(district: string, lang: SupportedLang): string {
  const entry = DISTRICT_MAP[district];
  if (entry && entry[lang]) return entry[lang];
  return district;
}

export function localizeState(state: string, t: TFunction): string {
  return t(`states.${state}`, { defaultValue: state });
}

export function localizeCrop(cropName: string, t: TFunction): string {
  return t(`crops.${cropName}`, { defaultValue: cropName });
}

export function localizeDisease(diseaseName: string, t: TFunction): string {
  return t(`diseaseNames.${diseaseName}`, { defaultValue: diseaseName });
}

export function localizePathogen(pathogen: string, t: TFunction): string {
  return t(`pathogens.${pathogen}`, { defaultValue: pathogen });
}

export function localizeSeverity(severity: string, t: TFunction): string {
  return t(`severities.${severity}`, { defaultValue: severity });
}

export function localizeSoilType(soilType: string, t: TFunction): string {
  return t(`soilTypes.${soilType}`, { defaultValue: soilType });
}

export function localizeWeatherCondition(condition: string, t: TFunction): string {
  return t(`chat.weatherConditions.${condition}`, { defaultValue: condition });
}

export function getWeatherSafetyBadge(weather: {
  tip_keys?: string[];
  humidity_pct?: number;
  wind_speed_mps?: number;
  condition?: string;
}): { key: 'avoidSpray' | 'checkLeavesRisk' | 'safeToSpray'; tone: 'danger' | 'warn' | 'safe' } {
  const tips = weather.tip_keys || [];
  const cond = (weather.condition || '').toLowerCase();
  if (
    tips.includes('rain_spray') ||
    tips.includes('windy') ||
    cond.includes('rain') ||
    cond.includes('storm') ||
    cond.includes('drizzle') ||
    (weather.wind_speed_mps ?? 0) >= 6.0
  ) {
    return { key: 'avoidSpray', tone: 'danger' };
  }
  if (tips.includes('high_humidity') || (weather.humidity_pct ?? 0) >= 80) {
    return { key: 'checkLeavesRisk', tone: 'warn' };
  }
  return { key: 'safeToSpray', tone: 'safe' };
}

export function getSoilStatusDotClass(status: string): string {
  const s = (status || '').toLowerCase();
  if (s === 'low' || s === 'acidic') return 'bg-red-500';
  if (s === 'medium' || s === 'alkaline') return 'bg-amber-500';
  return 'bg-emerald-600';
}

const TASK_STAGE_PATTERNS: { index: number; prefix: string }[] = [
  { index: 0, prefix: 'Seedbed prep & sowing (' },
  { index: 1, prefix: 'First critical irrigation (' },
  { index: 2, prefix: 'First Urea split top-dressing (' },
  { index: 3, prefix: 'Mid-vegetative CropScan disease check (' },
  { index: 4, prefix: 'Pre-flowering Urea + Potash split (' },
  { index: 5, prefix: 'Flowering moisture check (' },
  { index: 6, prefix: 'Pre-maturity pest' },
  { index: 7, prefix: 'Harvest & safe grain drying (' },
];

export function localizeTaskTitle(
  task: { title?: unknown; stage_index?: unknown; crop_name?: unknown },
  t: TFunction
): string {
  const titleStr = String(task.title ?? '');
  if (typeof task.stage_index === 'number' && typeof task.crop_name === 'string') {
    return t(`farms.taskStages.${task.stage_index}`, {
      crop: localizeCrop(task.crop_name, t),
      defaultValue: titleStr,
    });
  }
  for (const pat of TASK_STAGE_PATTERNS) {
    if (titleStr.startsWith(pat.prefix)) {
      const openIdx = titleStr.indexOf('(');
      const closeIdx = titleStr.lastIndexOf(')');
      if (openIdx !== -1 && closeIdx > openIdx) {
        const rawCrop = titleStr.slice(openIdx + 1, closeIdx);
        return t(`farms.taskStages.${pat.index}`, {
          crop: localizeCrop(rawCrop, t),
          defaultValue: titleStr,
        });
      }
    }
  }
  return titleStr;
}
