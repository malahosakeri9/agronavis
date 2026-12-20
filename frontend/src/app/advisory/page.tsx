'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Calculator, FlaskConical, Minus, Package, Plus, Sprout, TrendingUp } from 'lucide-react';
import soilDistrictsRaw from '@/data/district_soil.json';
import cropAdvisoryRaw from '@/data/crop_advisory.json';
import {
  calculateFertilizerLocal,
  calculateYieldLocal,
  CropAdvisoryBaseline,
  DistrictSoilItem,
} from '@/lib/agriculture';
import { offlineStorage } from '@/lib/offlineStorage';
import { FertilizerBagChart, SoilNpkChart } from '@/components/charts/AdvisoryCharts';
import { DisclaimerBanner } from '@/components/common/DisclaimerBanner';
import { SpeakButton } from '@/components/common/SpeakButton';
import { useApp } from '@/components/providers/AppProviders';
import {
  getSoilStatusDotClass,
  localizeCrop,
  localizeDistrict,
  localizeSoilType,
  localizeState,
} from '@/lib/i18nHelpers';

const DISTRICTS = soilDistrictsRaw as DistrictSoilItem[];
const CROPS = cropAdvisoryRaw as CropAdvisoryBaseline[];

export default function AdvisoryPage() {
  const { t } = useTranslation();
  const { language } = useApp();

  const states = useMemo(() => Array.from(new Set(DISTRICTS.map((d) => d.state))).sort(), []);
  const [selectedState, setSelectedState] = useState('Karnataka');
  const districtsInState = useMemo(
    () => DISTRICTS.filter((d) => d.state === selectedState),
    [selectedState]
  );

  const [selectedDistrict, setSelectedDistrict] = useState('Davanagere');
  const [selectedCropName, setSelectedCropName] = useState(CROPS[0].crop_name);
  const [areaHa, setAreaHa] = useState(1.5);

  useEffect(() => {
    void offlineStorage.setSoilDistricts(DISTRICTS as unknown as Record<string, unknown>[]);
  }, []);

  useEffect(() => {
    if (!districtsInState.some((d) => d.district === selectedDistrict) && districtsInState[0]) {
      setSelectedDistrict(districtsInState[0].district);
    }
  }, [districtsInState, selectedDistrict]);

  const activeSoil = useMemo(
    () =>
      districtsInState.find((d) => d.district === selectedDistrict) ||
      districtsInState[0] ||
      DISTRICTS[0],
    [districtsInState, selectedDistrict]
  );

  const activeCrop = useMemo(
    () => CROPS.find((c) => c.crop_name === selectedCropName) || CROPS[0],
    [selectedCropName]
  );

  const safeArea = Math.max(0.1, Number(areaHa) || 1.0);

  const fertilizer = useMemo(
    () =>
      calculateFertilizerLocal({
        crop: activeCrop,
        areaHectares: safeArea,
        nitrogen: activeSoil.nitrogen_kg_ha,
        phosphorus: activeSoil.phosphorus_kg_ha,
        potassium: activeSoil.potassium_kg_ha,
        ph: activeSoil.ph,
      }),
    [activeCrop, safeArea, activeSoil]
  );

  const yieldEst = useMemo(
    () =>
      calculateYieldLocal({
        crop: activeCrop,
        areaHectares: safeArea,
        nitrogen: activeSoil.nitrogen_kg_ha,
        phosphorus: activeSoil.phosphorus_kg_ha,
        potassium: activeSoil.potassium_kg_ha,
        ph: activeSoil.ph,
      }),
    [activeCrop, safeArea, activeSoil]
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-agro-900">{t('advisory.title')}</h1>
        <p className="text-sm text-earth-700">{t('advisory.subtitle')}</p>
      </div>

      {/* Controls */}
      <section className="rounded-3xl border border-agro-200 bg-white p-5 shadow-sm">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label htmlFor="state-select" className="block text-xs font-bold text-earth-800 mb-1">
              {t('advisory.selectState')}
            </label>
            <select
              id="state-select"
              value={selectedState}
              onChange={(e) => setSelectedState(e.target.value)}
              className="w-full rounded-xl border border-agro-200 px-3 py-2.5 text-sm font-semibold"
            >
              {states.map((st) => (
                <option key={st} value={st}>
                  {localizeState(st, t)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="district-select" className="block text-xs font-bold text-earth-800 mb-1">
              {t('advisory.selectDistrict')}
            </label>
            <select
              id="district-select"
              value={selectedDistrict}
              onChange={(e) => setSelectedDistrict(e.target.value)}
              className="w-full rounded-xl border border-agro-200 px-3 py-2.5 text-sm font-semibold"
            >
              {districtsInState.map((d) => (
                <option key={d.district} value={d.district}>
                  {localizeDistrict(d.district, language)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="crop-select" className="block text-xs font-bold text-earth-800 mb-1">
              {t('advisory.selectCrop')}
            </label>
            <select
              id="crop-select"
              value={selectedCropName}
              onChange={(e) => setSelectedCropName(e.target.value)}
              className="w-full rounded-xl border border-agro-200 px-3 py-2.5 text-sm font-semibold"
            >
              {CROPS.map((c) => (
                <option key={c.crop_name} value={c.crop_name}>
                  {localizeCrop(c.crop_name, t)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="area-input" className="block text-xs font-bold text-earth-800 mb-1">
              {t('advisory.fieldAreaHa')}
            </label>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label={t('voice.decreaseArea')}
                onClick={() => setAreaHa((prev) => Math.max(0.5, Number((prev - 0.5).toFixed(1))))}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-agro-300 bg-agro-50 text-agro-900 hover:bg-agro-100"
              >
                <Minus className="h-4 w-4" />
              </button>
              <input
                id="area-input"
                type="number"
                step="0.1"
                min="0.1"
                value={areaHa}
                onChange={(e) => setAreaHa(Number(e.target.value))}
                className="w-full rounded-xl border border-agro-200 px-3 py-2 text-center text-sm font-bold"
              />
              <button
                type="button"
                aria-label={t('voice.increaseArea')}
                onClick={() => setAreaHa((prev) => Number(((Number(prev) || 0) + 0.5).toFixed(1)))}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-agro-300 bg-agro-50 text-agro-900 hover:bg-agro-100"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Soil Profile + Fertilizer + Yield Cards */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="rounded-3xl border border-agro-200 bg-white p-5 shadow-sm space-y-3">
          <h2 className="flex items-center gap-2 text-base font-bold text-agro-900">
            <FlaskConical className="h-5 w-5 text-agro-700" />
            {t('advisory.soilHealthTitle')}
          </h2>
          <p className="text-xs text-earth-700">
            {localizeDistrict(activeSoil.district, language)}, {localizeState(activeSoil.state, t)} •{' '}
            {localizeSoilType(activeSoil.soil_type, t)}
          </p>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-xl bg-agro-50 p-3">
              <p className="text-earth-700">{t('advisory.nitrogen')}</p>
              <p className="text-lg font-extrabold text-agro-900">
                {activeSoil.nitrogen_kg_ha} {t('common.kgHa')}
              </p>
              <span className="inline-flex items-center gap-1.5 font-semibold text-agro-700">
                <span className={`h-2.5 w-2.5 rounded-full ${getSoilStatusDotClass(activeSoil.n_status)}`} />
                {t(`advisory.soilStatuses.${activeSoil.n_status}`, {
                  defaultValue: activeSoil.n_status,
                })}
              </span>
            </div>
            <div className="rounded-xl bg-agro-50 p-3">
              <p className="text-earth-700">{t('advisory.phosphorus')}</p>
              <p className="text-lg font-extrabold text-agro-900">
                {activeSoil.phosphorus_kg_ha} {t('common.kgHa')}
              </p>
              <span className="inline-flex items-center gap-1.5 font-semibold text-agro-700">
                <span className={`h-2.5 w-2.5 rounded-full ${getSoilStatusDotClass(activeSoil.p_status)}`} />
                {t(`advisory.soilStatuses.${activeSoil.p_status}`, {
                  defaultValue: activeSoil.p_status,
                })}
              </span>
            </div>
            <div className="rounded-xl bg-agro-50 p-3">
              <p className="text-earth-700">{t('advisory.potassium')}</p>
              <p className="text-lg font-extrabold text-agro-900">
                {activeSoil.potassium_kg_ha} {t('common.kgHa')}
              </p>
              <span className="inline-flex items-center gap-1.5 font-semibold text-agro-700">
                <span className={`h-2.5 w-2.5 rounded-full ${getSoilStatusDotClass(activeSoil.k_status)}`} />
                {t(`advisory.soilStatuses.${activeSoil.k_status}`, {
                  defaultValue: activeSoil.k_status,
                })}
              </span>
            </div>
            <div className="rounded-xl bg-harvest-50 p-3">
              <p className="text-earth-700">{t('advisory.soilPh')}</p>
              <p className="text-lg font-extrabold text-earth-900">{activeSoil.ph}</p>
              <span className="inline-flex items-center gap-1.5 font-semibold text-harvest-700">
                <span className={`h-2.5 w-2.5 rounded-full ${getSoilStatusDotClass(activeSoil.ph_status)}`} />
                {t(`advisory.soilStatuses.${activeSoil.ph_status}`, {
                  defaultValue: activeSoil.ph_status,
                })}
              </span>
            </div>
          </div>
        </div>

        <div className="rounded-3xl border border-agro-200 bg-white p-5 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-bold text-agro-900">
              <Calculator className="h-5 w-5 text-agro-700" />
              {t('advisory.fertilizerTitle')}
            </h2>
            <SpeakButton
              text={`${localizeCrop(activeCrop.crop_name, t)}, ${safeArea} ${t('common.ha')}. ${t(
                'advisory.urea'
              )}: ${fertilizer.ureaKg} ${t('common.kg')}, ${fertilizer.ureaBags} ${t(
                'advisory.bags'
              )}. ${t('advisory.ssp')}: ${fertilizer.sspKg} ${t('common.kg')}, ${
                fertilizer.sspBags
              } ${t('advisory.bags')}. ${t('advisory.mop')}: ${fertilizer.mopKg} ${t(
                'common.kg'
              )}, ${fertilizer.mopBags} ${t('advisory.bags')}.`}
              label={t('voice.listenAdvice')}
              size="xs"
            />
          </div>
          <div className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between rounded-xl bg-agro-50 p-3">
              <div>
                <p className="font-bold text-agro-900 flex items-center gap-1.5">
                  <Package className="h-3.5 w-3.5 text-agro-700" />
                  {t('advisory.urea')}
                </p>
                <p className="text-earth-700">{t('advisory.ureaSplit')}</p>
              </div>
              <div className="text-right">
                <p className="text-base font-extrabold text-agro-800">
                  {fertilizer.ureaKg} {t('common.kg')}
                </p>
                <p className="font-semibold text-agro-700">
                  {fertilizer.ureaBags} {t('advisory.bags')}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl bg-harvest-50 p-3">
              <div>
                <p className="font-bold text-earth-900 flex items-center gap-1.5">
                  <Package className="h-3.5 w-3.5 text-harvest-700" />
                  {t('advisory.ssp')}
                </p>
                <p className="text-earth-700">{t('advisory.sspSplit')}</p>
              </div>
              <div className="text-right">
                <p className="text-base font-extrabold text-earth-900">
                  {fertilizer.sspKg} {t('common.kg')}
                </p>
                <p className="font-semibold text-harvest-700">
                  {fertilizer.sspBags} {t('advisory.bags')}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl bg-earth-50 p-3">
              <div>
                <p className="font-bold text-earth-900 flex items-center gap-1.5">
                  <Package className="h-3.5 w-3.5 text-earth-700" />
                  {t('advisory.mop')}
                </p>
                <p className="text-earth-700">{t('advisory.mopSplit')}</p>
              </div>
              <div className="text-right">
                <p className="text-base font-extrabold text-earth-900">
                  {fertilizer.mopKg} {t('common.kg')}
                </p>
                <p className="font-semibold text-earth-700">
                  {fertilizer.mopBags} {t('advisory.bags')}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-3xl border border-agro-200 bg-white p-5 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-bold text-agro-900">
              <TrendingUp className="h-5 w-5 text-agro-700" />
              {t('advisory.yieldTitle')}
            </h2>
            <SpeakButton
              text={`${t('advisory.yieldTitle')}: ${localizeCrop(
                activeCrop.crop_name,
                t
              )}, ${safeArea} ${t('common.ha')}, ${yieldEst.estimatedTonnes} ${t(
                'common.tonnes'
              )}, ${yieldEst.estimatedQuintals} ${t('common.quintals')}.`}
              size="xs"
            />
          </div>
          <div className="rounded-2xl bg-agro-700 p-4 text-white">
            <p className="text-xs text-agro-100">
              {localizeCrop(activeCrop.crop_name, t)} • {safeArea} {t('common.ha')}
            </p>
            <p className="mt-1 text-3xl font-extrabold">
              {yieldEst.estimatedTonnes} {t('common.tonnes')}
            </p>
            <p className="text-xs text-agro-100">
              ({yieldEst.estimatedQuintals} {t('common.quintals')})
            </p>
          </div>
          <div className="rounded-xl bg-agro-50 p-3 text-xs space-y-1">
            <p className="font-bold text-agro-900 flex items-center gap-1">
              <Sprout className="h-3.5 w-3.5" />
              {t('advisory.formulaLabel')}
            </p>
            <p className="text-earth-800">
              {safeArea} {t('common.ha')} × {activeCrop.base_yield_t_ha} {t('common.tonnes')}/
              {t('common.ha')} × {yieldEst.soilQualityFactor} ({t('advisory.soilFactor')})
            </p>
            <p className="text-[11px] text-earth-700">
              N: {yieldEst.factors.nFactor} • P: {yieldEst.factors.pFactor} • K:{' '}
              {yieldEst.factors.kFactor} • pH: {yieldEst.factors.phFactor}
            </p>
          </div>
        </div>
      </section>

      {/* Advisory Charts */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <SoilNpkChart
          nitrogen={activeSoil.nitrogen_kg_ha}
          phosphorus={activeSoil.phosphorus_kg_ha}
          potassium={activeSoil.potassium_kg_ha}
          targetN={activeCrop.target_n}
          targetP={activeCrop.target_p}
          targetK={activeCrop.target_k}
        />
        <FertilizerBagChart
          ureaKg={fertilizer.ureaKg}
          sspKg={fertilizer.sspKg}
          mopKg={fertilizer.mopKg}
          ureaBags={fertilizer.ureaBags}
          sspBags={fertilizer.sspBags}
          mopBags={fertilizer.mopBags}
        />
      </section>

      <DisclaimerBanner />
    </div>
  );
}
