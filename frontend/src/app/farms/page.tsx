'use client';

import React, { useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { useTranslation } from 'react-i18next';
import { CheckSquare, MapPin, Plus, Square, Tractor, Trash2, Undo2 } from 'lucide-react';
import { computePolygonMetrics } from '@/lib/agriculture';
import { LocalFarmRecord, LocalFieldRecord, offlineStorage } from '@/lib/offlineStorage';
import { apiFetch } from '@/lib/apiClient';
import { useApp } from '@/components/providers/AppProviders';
import {
  localizeCrop,
  localizeDistrict,
  localizeState,
  localizeTaskTitle,
} from '@/lib/i18nHelpers';
import cropAdvisory from '@/data/crop_advisory.json';
import soilDistricts from '@/data/district_soil.json';

function MapLoadingFallback() {
  const { t } = useTranslation();
  return (
    <div className="flex h-[340px] items-center justify-center rounded-2xl border border-agro-200 bg-agro-50 text-xs font-semibold text-agro-900">
      {t('farms.mapLoading')}
    </div>
  );
}

const LeafletFieldMapper = dynamic(
  () => import('@/components/map/LeafletFieldMapper').then((m) => m.LeafletFieldMapper),
  {
    ssr: false,
    loading: () => <MapLoadingFallback />,
  }
);

const SAMPLE_POLYGON: [number, number][] = [
  [14.4655, 75.9205],
  [14.4655, 75.9232],
  [14.4636, 75.9232],
  [14.4636, 75.9205],
];

interface TaskItem {
  id: string;
  farm_id: string;
  title: string;
  task_type: string;
  due_date: string;
  status: string;
  priority: string;
  description?: string;
  stage_index?: number;
  crop_name?: string;
}

function buildLocalTaskTimeline(farmId: string, cropName: string, sowingDateStr: string): TaskItem[] {
  const baseDate = new Date(sowingDateStr || new Date().toISOString().slice(0, 10));
  const stages = [
    { offset: 0, type: 'sowing', title: `Seedbed prep & sowing (${cropName})`, priority: 'high' },
    { offset: 18, type: 'irrigation', title: `First critical irrigation (${cropName})`, priority: 'high' },
    { offset: 28, type: 'fertilizer', title: `First Urea split top-dressing (${cropName})`, priority: 'high' },
    { offset: 42, type: 'scouting', title: `Mid-vegetative CropScan disease check (${cropName})`, priority: 'medium' },
    { offset: 58, type: 'fertilizer', title: `Pre-flowering Urea + Potash split (${cropName})`, priority: 'medium' },
    { offset: 75, type: 'irrigation', title: `Flowering moisture check (${cropName})`, priority: 'high' },
    { offset: 92, type: 'scouting', title: `Pre-maturity pest/disease check (${cropName})`, priority: 'medium' },
    { offset: 120, type: 'harvesting', title: `Harvest & safe grain drying (${cropName})`, priority: 'high' },
  ];
  return stages.map((st, idx) => {
    const d = new Date(baseDate.getTime() + st.offset * 86400000);
    return {
      id: `local-task-${Date.now()}-${idx}`,
      farm_id: farmId,
      title: st.title,
      task_type: st.type,
      due_date: d.toISOString().slice(0, 10),
      status: 'pending',
      priority: st.priority,
      stage_index: idx,
      crop_name: cropName,
    };
  });
}

export default function FarmsPage() {
  const { t } = useTranslation();
  const { isOnline, language, sessionUser } = useApp();
  const ownerScope = sessionUser?.userId || 'guest';

  const states = useMemo(() => Array.from(new Set(soilDistricts.map((d) => d.state))).sort(), []);

  const [farms, setFarms] = useState<LocalFarmRecord[]>([]);
  const [fields, setFields] = useState<LocalFieldRecord[]>([]);
  const [crops, setCrops] = useState<Record<string, unknown>[]>([]);
  const [equipment, setEquipment] = useState<Record<string, unknown>[]>([]);
  const [yields, setYields] = useState<Record<string, unknown>[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [activeTab, setActiveTab] = useState<'crops' | 'equipment' | 'yields' | 'tasks'>('crops');

  // Farm form
  const [farmName, setFarmName] = useState('');
  const [farmState, setFarmState] = useState('Karnataka');
  const [farmDistrict, setFarmDistrict] = useState('Davanagere');
  const [farmArea, setFarmArea] = useState('1.5');

  // Field polygon state
  const [selectedFarmId, setSelectedFarmId] = useState('');
  const [fieldName, setFieldName] = useState('');
  const [polygonPts, setPolygonPts] = useState<[number, number][]>(SAMPLE_POLYGON);

  // Crop/Equipment/Yield forms
  const [cropName, setCropName] = useState(cropAdvisory[0].crop_name);
  const [sowingDate, setSowingDate] = useState('2026-06-20');
  const [equipName, setEquipName] = useState('');
  const [equipCat, setEquipCat] = useState('Sprayer');
  const [yieldCrop, setYieldCrop] = useState(cropAdvisory[0].crop_name);
  const [yieldTonnes, setYieldTonnes] = useState('4.5');

  const districtsForSelectedState = useMemo(
    () => soilDistricts.filter((d) => d.state === farmState).map((d) => d.district),
    [farmState]
  );

  useEffect(() => {
    if (!districtsForSelectedState.includes(farmDistrict) && districtsForSelectedState.length > 0) {
      setFarmDistrict(districtsForSelectedState[0]);
    }
  }, [districtsForSelectedState, farmDistrict]);

  useEffect(() => {
    void Promise.all([
      offlineStorage.getFarms(ownerScope),
      offlineStorage.getFields(ownerScope),
      offlineStorage.getCrops(ownerScope),
      offlineStorage.getEquipment(ownerScope),
      offlineStorage.getYields(ownerScope),
      offlineStorage.getTasks(ownerScope),
    ]).then(([f, fl, c, eq, y, tk]) => {
      setFarms(f);
      setFields(fl);
      setCrops(c);
      setEquipment(eq);
      setYields(y);
      setTasks(tk as unknown as TaskItem[]);
      setSelectedFarmId(f[0]?.id || '');
    });
  }, [ownerScope]);

  const polyMetrics = useMemo(() => computePolygonMetrics(polygonPts), [polygonPts]);

  const handleSaveFarm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!farmName.trim()) return;
    const newFarm: LocalFarmRecord = {
      id: `farm-${Date.now()}`,
      name: farmName.trim(),
      state: farmState,
      district: farmDistrict,
      total_area_ha: Number(farmArea) || 1.0,
      created_at: new Date().toISOString(),
    };
    if (isOnline && sessionUser?.accessToken) {
      try {
        const res = await apiFetch<{ item: LocalFarmRecord }>('/api/farms', {
          method: 'POST',
          body: JSON.stringify({
            name: newFarm.name,
            state: newFarm.state,
            district: newFarm.district,
            total_area_ha: newFarm.total_area_ha,
          }),
        });
        newFarm.id = res.item.id;
      } catch {
        // Keep offline local record
      }
    }
    const next = [newFarm, ...farms];
    setFarms(next);
    setSelectedFarmId(newFarm.id);
    await offlineStorage.setFarms(next);
    setFarmName('');
  };

  const handleSaveField = async () => {
    if (!fieldName.trim() || polygonPts.length < 3 || !polyMetrics.geojson) return;
    const targetFarm = selectedFarmId || farms[0]?.id || 'default-farm';
    const newField: LocalFieldRecord = {
      id: `field-${Date.now()}`,
      farm_id: targetFarm,
      name: fieldName.trim(),
      boundary_geojson: polyMetrics.geojson,
      area_hectares: polyMetrics.areaHectares,
      area_acres: polyMetrics.areaAcres,
      centroid_lat: polyMetrics.centroidLat ?? undefined,
      centroid_lng: polyMetrics.centroidLng ?? undefined,
      created_at: new Date().toISOString(),
    };
    if (isOnline && sessionUser?.accessToken) {
      try {
        const res = await apiFetch<{ item: LocalFieldRecord }>('/api/fields', {
          method: 'POST',
          body: JSON.stringify(newField),
        });
        newField.id = res.item.id;
      } catch {
        // Local storage kept
      }
    }
    const next = [newField, ...fields];
    setFields(next);
    await offlineStorage.setFields(next);
    setFieldName('');
  };

  const handleAddCropAndTasks = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetFarm = selectedFarmId || farms[0]?.id || 'local-farm';
    const cropObj = {
      id: `crop-${Date.now()}`,
      farm_id: targetFarm,
      crop_name: cropName,
      sowing_date: sowingDate,
      area_hectares: polyMetrics.areaHectares || 1.0,
    };
    let generated = buildLocalTaskTimeline(targetFarm, cropName, sowingDate);
    if (isOnline && sessionUser?.accessToken) {
      try {
        const res = await apiFetch<{ item: Record<string, unknown>; tasks: TaskItem[] }>(
          '/api/crops',
          {
            method: 'POST',
            body: JSON.stringify({
              farm_id: targetFarm,
              crop_name: cropName,
              sowing_date: sowingDate,
              area_hectares: polyMetrics.areaHectares || 1.0,
            }),
          }
        );
        cropObj.id = String(res.item.id);
        if (res.tasks?.length) generated = res.tasks;
      } catch {
        // Keep generated local timeline
      }
    }
    const nextCrops = [cropObj, ...crops];
    const nextTasks = [...generated, ...tasks];
    setCrops(nextCrops);
    setTasks(nextTasks);
    await offlineStorage.setCrops(nextCrops);
    await offlineStorage.setTasks(nextTasks as unknown as Record<string, unknown>[]);
  };

  const handleToggleTask = async (taskId: string) => {
    const nextTasks = tasks.map((tk) =>
      tk.id === taskId
        ? { ...tk, status: tk.status === 'completed' ? 'pending' : 'completed' }
        : tk
    );
    setTasks(nextTasks);
    await offlineStorage.setTasks(nextTasks as unknown as Record<string, unknown>[]);
    if (isOnline && sessionUser?.accessToken) {
      const target = nextTasks.find((tk) => tk.id === taskId);
      if (target) {
        void apiFetch(`/api/tasks/${taskId}`, {
          method: 'PATCH',
          body: JSON.stringify({ status: target.status }),
        }).catch(() => undefined);
      }
    }
  };

  const handleAddEquipment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!equipName.trim()) return;
    const item = {
      id: `eq-${Date.now()}`,
      farm_id: selectedFarmId || farms[0]?.id || 'local-farm',
      name: equipName.trim(),
      category: equipCat,
      condition: 'good',
    };
    const next = [item, ...equipment];
    setEquipment(next);
    await offlineStorage.setEquipment(next);
    setEquipName('');
  };

  const handleAddYield = async (e: React.FormEvent) => {
    e.preventDefault();
    const item = {
      id: `yld-${Date.now()}`,
      farm_id: selectedFarmId || farms[0]?.id || 'local-farm',
      crop_name: yieldCrop,
      harvest_year: new Date().getFullYear(),
      actual_yield_tonnes: Number(yieldTonnes) || 0,
    };
    const next = [item, ...yields];
    setYields(next);
    await offlineStorage.setYields(next);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-agro-900">{t('farms.title')}</h1>
        <p className="text-sm text-earth-700">{t('farms.subtitle')}</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Create Farm & Saved Farms */}
        <div className="lg:col-span-4 space-y-5">
          <form
            onSubmit={(e) => void handleSaveFarm(e)}
            className="rounded-3xl border border-agro-200 bg-white p-5 shadow-sm space-y-3"
          >
            <h2 className="flex items-center gap-2 text-base font-bold text-agro-900">
              <Plus className="h-4 w-4 text-agro-700" />
              {t('farms.addFarm')}
            </h2>
            <input
              type="text"
              required
              placeholder={t('farms.farmName')}
              value={farmName}
              onChange={(e) => setFarmName(e.target.value)}
              className="w-full rounded-xl border border-agro-200 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={farmState}
                onChange={(e) => setFarmState(e.target.value)}
                className="rounded-xl border border-agro-200 px-2.5 py-2 text-xs font-semibold"
              >
                {states.map((s) => (
                  <option key={s} value={s}>
                    {localizeState(s, t)}
                  </option>
                ))}
              </select>
              <select
                value={farmDistrict}
                onChange={(e) => setFarmDistrict(e.target.value)}
                className="rounded-xl border border-agro-200 px-2.5 py-2 text-xs font-semibold"
              >
                {districtsForSelectedState.map((d) => (
                  <option key={d} value={d}>
                    {localizeDistrict(d, language)}
                  </option>
                ))}
              </select>
            </div>
            <input
              type="number"
              step="0.1"
              min="0.1"
              value={farmArea}
              onChange={(e) => setFarmArea(e.target.value)}
              placeholder={t('farms.areaHa')}
              className="w-full rounded-xl border border-agro-200 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="w-full rounded-xl bg-agro-700 py-2.5 text-xs font-bold text-white hover:bg-agro-800"
            >
              {t('farms.saveFarm')}
            </button>
          </form>

          <div className="rounded-3xl border border-agro-200 bg-white p-5 shadow-sm space-y-3">
            <h3 className="text-sm font-bold text-agro-900">
              {t('farms.yourFarms', { count: farms.length })}
            </h3>
            {farms.length === 0 ? (
              <p className="text-xs text-earth-700">{t('farms.emptyFarms')}</p>
            ) : (
              <div className="space-y-2">
                {farms.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setSelectedFarmId(f.id)}
                    className={`w-full text-left rounded-xl p-3 border text-xs transition ${
                      selectedFarmId === f.id
                        ? 'border-agro-600 bg-agro-50'
                        : 'border-agro-100 bg-earth-50'
                    }`}
                  >
                    <p className="font-bold text-agro-900">{f.name}</p>
                    <p className="text-earth-700">
                      {localizeDistrict(f.district, language)}, {localizeState(f.state, t)} •{' '}
                      {f.total_area_ha} {t('common.ha')}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Leaflet Polygon Field Mapper */}
        <div className="lg:col-span-8 rounded-3xl border border-agro-200 bg-white p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-base font-bold text-agro-900">
                <MapPin className="h-4 w-4 text-agro-700" />
                {t('farms.mapTitle')}
              </h2>
              <p className="text-xs text-earth-700">{t('farms.mapHint')}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setPolygonPts(SAMPLE_POLYGON)}
                className="rounded-lg border border-agro-200 bg-agro-50 px-2.5 py-1.5 text-xs font-semibold text-agro-900"
              >
                {t('farms.samplePolygon')}
              </button>
              <button
                type="button"
                onClick={() => setPolygonPts((pts) => pts.slice(0, -1))}
                className="inline-flex items-center gap-1 rounded-lg border border-agro-200 px-2.5 py-1.5 text-xs font-semibold text-earth-800"
              >
                <Undo2 className="h-3.5 w-3.5" />
                {t('farms.undoPoint')}
              </button>
              <button
                type="button"
                onClick={() => setPolygonPts([])}
                className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-800"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {t('farms.clearPolygon')}
              </button>
            </div>
          </div>

          <LeafletFieldMapper points={polygonPts} onChangePoints={setPolygonPts} />

          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              placeholder={t('farms.fieldName')}
              value={fieldName}
              onChange={(e) => setFieldName(e.target.value)}
              className="flex-1 min-w-[200px] rounded-xl border border-agro-200 px-3 py-2 text-sm"
            />
            <button
              type="button"
              disabled={polygonPts.length < 3 || !fieldName.trim()}
              onClick={() => void handleSaveField()}
              className="rounded-xl bg-agro-700 px-4 py-2 text-xs font-bold text-white hover:bg-agro-800 disabled:opacity-50"
            >
              {t('farms.saveField')} ({polyMetrics.areaHectares} {t('common.ha')})
            </button>
          </div>

          {fields.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              {fields.map((fl) => (
                <div
                  key={fl.id}
                  className="rounded-xl border border-agro-100 bg-agro-50 px-3 py-2 text-xs flex justify-between items-center"
                >
                  <div>
                    <p className="font-bold text-agro-900">{fl.name}</p>
                    <p className="text-earth-700">
                      {fl.area_hectares} {t('common.ha')} ({fl.area_acres} {t('common.acres')})
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Tabs: Crops & Auto-Task Timeline, Equipment, Yields */}
      <section className="rounded-3xl border border-agro-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap gap-2 border-b border-agro-100 pb-3">
          {(['crops', 'tasks', 'equipment', 'yields'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
                activeTab === tab
                  ? 'bg-agro-700 text-white'
                  : 'bg-agro-50 text-agro-900 hover:bg-agro-100'
              }`}
            >
              {t(`farms.${tab}Tab`)}
            </button>
          ))}
        </div>

        {activeTab === 'crops' && (
          <div className="space-y-4">
            <form
              onSubmit={(e) => void handleAddCropAndTasks(e)}
              className="flex flex-wrap items-end gap-3"
            >
              <div>
                <label className="block text-xs font-bold text-earth-800 mb-1">
                  {t('common.crop')}
                </label>
                <select
                  value={cropName}
                  onChange={(e) => setCropName(e.target.value)}
                  className="rounded-xl border border-agro-200 px-3 py-2 text-sm"
                >
                  {cropAdvisory.map((c) => (
                    <option key={c.crop_name} value={c.crop_name}>
                      {localizeCrop(c.crop_name, t)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-earth-800 mb-1">
                  {t('farms.sowingDate')}
                </label>
                <input
                  type="date"
                  value={sowingDate}
                  onChange={(e) => setSowingDate(e.target.value)}
                  className="rounded-xl border border-agro-200 px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                className="rounded-xl bg-agro-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-agro-800"
              >
                {t('farms.addCropBtn')}
              </button>
            </form>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {crops.map((c, idx) => (
                <div key={String(c.id || idx)} className="rounded-xl bg-agro-50 p-3 text-xs">
                  <p className="font-bold text-agro-900">{localizeCrop(String(c.crop_name), t)}</p>
                  <p className="text-earth-700">
                    {t('common.sown')}: {String(c.sowing_date)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'tasks' && (
          <div className="space-y-2">
            {tasks.length === 0 ? (
              <p className="text-xs text-earth-700">{t('farms.emptyTasks')}</p>
            ) : (
              tasks.map((tk) => (
                <button
                  key={tk.id}
                  type="button"
                  onClick={() => void handleToggleTask(tk.id)}
                  className="flex w-full items-center justify-between rounded-xl border border-agro-100 bg-earth-50 px-3.5 py-2.5 text-left text-xs hover:bg-agro-50"
                >
                  <div className="flex items-center gap-2.5">
                    {tk.status === 'completed' ? (
                      <CheckSquare className="h-4 w-4 text-agro-700" />
                    ) : (
                      <Square className="h-4 w-4 text-earth-700" />
                    )}
                    <div>
                      <p
                        className={`font-bold ${
                          tk.status === 'completed' ? 'line-through text-earth-700' : 'text-agro-900'
                        }`}
                      >
                        {localizeTaskTitle(tk, t)}
                      </p>
                      <p className="text-[11px] text-earth-700">
                        {t(`farms.taskTypes.${tk.task_type}`, { defaultValue: tk.task_type })} •{' '}
                        {t('common.due')} {tk.due_date}
                      </p>
                    </div>
                  </div>
                  <span className="rounded-full bg-white px-2.5 py-0.5 font-semibold text-agro-800 border border-agro-200">
                    {t(`farms.taskStatus.${tk.status}`, { defaultValue: tk.status })}
                  </span>
                </button>
              ))
            )}
          </div>
        )}

        {activeTab === 'equipment' && (
          <div className="space-y-4">
            <form onSubmit={(e) => void handleAddEquipment(e)} className="flex flex-wrap gap-2">
              <input
                type="text"
                placeholder={t('farms.equipPlaceholder')}
                value={equipName}
                onChange={(e) => setEquipName(e.target.value)}
                className="flex-1 min-w-[220px] rounded-xl border border-agro-200 px-3 py-2 text-sm"
              />
              <select
                value={equipCat}
                onChange={(e) => setEquipCat(e.target.value)}
                className="rounded-xl border border-agro-200 px-3 py-2 text-sm"
              >
                <option value="Sprayer">{t('farms.categories.Sprayer')}</option>
                <option value="Tractor">{t('farms.categories.Tractor')}</option>
                <option value="Irrigation">{t('farms.categories.Irrigation')}</option>
                <option value="Tillage">{t('farms.categories.Tillage')}</option>
              </select>
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-xl bg-agro-700 px-4 py-2 text-xs font-bold text-white"
              >
                <Tractor className="h-4 w-4" />
                {t('farms.addEquipmentBtn')}
              </button>
            </form>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {equipment.map((eq, idx) => (
                <div key={String(eq.id || idx)} className="rounded-xl bg-earth-50 p-3 text-xs">
                  <p className="font-bold text-agro-900">{String(eq.name)}</p>
                  <p className="text-earth-700">
                    {t(`farms.categories.${String(eq.category)}`, {
                      defaultValue: String(eq.category),
                    })}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'yields' && (
          <div className="space-y-4">
            <form onSubmit={(e) => void handleAddYield(e)} className="flex flex-wrap gap-2">
              <select
                value={yieldCrop}
                onChange={(e) => setYieldCrop(e.target.value)}
                className="rounded-xl border border-agro-200 px-3 py-2 text-sm"
              >
                {cropAdvisory.map((c) => (
                  <option key={c.crop_name} value={c.crop_name}>
                    {localizeCrop(c.crop_name, t)}
                  </option>
                ))}
              </select>
              <input
                type="number"
                step="0.1"
                value={yieldTonnes}
                onChange={(e) => setYieldTonnes(e.target.value)}
                placeholder={t('farms.yieldPlaceholder')}
                className="w-36 rounded-xl border border-agro-200 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="rounded-xl bg-agro-700 px-4 py-2 text-xs font-bold text-white"
              >
                {t('farms.addYieldBtn')}
              </button>
            </form>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {yields.map((y, idx) => (
                <div key={String(y.id || idx)} className="rounded-xl bg-agro-50 p-3 text-xs">
                  <p className="font-bold text-agro-900">{localizeCrop(String(y.crop_name), t)}</p>
                  <p className="text-earth-700">
                    {String(y.actual_yield_tonnes)} {t('common.tonnes')} ({String(y.harvest_year)})
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
