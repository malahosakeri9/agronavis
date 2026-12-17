'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BookOpen, Search } from 'lucide-react';
import diseasesRaw from '@/data/diseases_86.json';
import { DiseaseItem } from '@/lib/agriculture';
import { offlineStorage } from '@/lib/offlineStorage';

const ALL_DISEASES = diseasesRaw as DiseaseItem[];

export default function DiseaseWikiPage() {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [selectedCrop, setSelectedCrop] = useState('All');
  const [showHealthy, setShowHealthy] = useState(true);
  const [expandedKey, setExpandedKey] = useState<string | null>(null);

  useEffect(() => {
    void offlineStorage.setDiseaseWiki(ALL_DISEASES as unknown as Record<string, unknown>[]);
  }, []);

  const crops = useMemo(
    () => Array.from(new Set(ALL_DISEASES.map((d) => d.crop_name))).sort(),
    []
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ALL_DISEASES.filter((item) => {
      if (selectedCrop !== 'All' && item.crop_name !== selectedCrop) return false;
      if (!showHealthy && item.is_healthy) return false;
      if (!q) return true;
      return (
        item.crop_name.toLowerCase().includes(q) ||
        item.disease_name.toLowerCase().includes(q) ||
        item.symptoms.toLowerCase().includes(q) ||
        item.treatment.toLowerCase().includes(q)
      );
    });
  }, [query, selectedCrop, showHealthy]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-extrabold text-agro-900">
          <BookOpen className="h-6 w-6 text-agro-700" />
          {t('wiki.title')}
        </h1>
        <p className="text-sm text-earth-700">{t('wiki.subtitle')}</p>
      </div>

      {/* Filters */}
      <section className="rounded-3xl border border-agro-200 bg-white p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap gap-3 items-center">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-earth-700" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('wiki.searchPlaceholder')}
              aria-label={t('wiki.searchPlaceholder')}
              className="w-full rounded-xl border border-agro-200 pl-9 pr-3 py-2 text-sm focus:border-agro-600 focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by crop"
            value={selectedCrop}
            onChange={(e) => setSelectedCrop(e.target.value)}
            className="rounded-xl border border-agro-200 px-3 py-2 text-sm font-semibold"
          >
            <option value="All">{t('wiki.allCrops')}</option>
            {crops.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <label className="inline-flex items-center gap-2 text-xs font-bold text-agro-900 cursor-pointer">
            <input
              type="checkbox"
              checked={showHealthy}
              onChange={(e) => setShowHealthy(e.target.checked)}
              className="h-4 w-4 accent-agro-700"
            />
            {t('wiki.healthyOnly')}
          </label>
        </div>

        <p className="text-xs font-semibold text-earth-700">
          {t('wiki.resultsCount', { count: filtered.length, total: ALL_DISEASES.length })} •{' '}
          {crops.length} Crops
        </p>
      </section>

      {/* Searchable Table / Cards */}
      <div className="overflow-x-auto rounded-3xl border border-agro-200 bg-white shadow-sm">
        <table className="w-full text-left text-xs">
          <thead className="bg-agro-50 text-agro-900 border-b border-agro-200">
            <tr>
              <th className="px-4 py-3 font-extrabold">Crop</th>
              <th className="px-4 py-3 font-extrabold">Class / Condition</th>
              <th className="px-4 py-3 font-extrabold">Pathogen</th>
              <th className="px-4 py-3 font-extrabold">Severity</th>
              <th className="px-4 py-3 font-extrabold">Key Symptoms & Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-agro-100">
            {filtered.map((item) => {
              const isExpanded = expandedKey === item.class_key;
              return (
                <React.Fragment key={item.class_key}>
                  <tr
                    onClick={() => setExpandedKey(isExpanded ? null : item.class_key)}
                    className="hover:bg-agro-50/70 cursor-pointer"
                  >
                    <td className="px-4 py-3 font-bold text-agro-900 whitespace-nowrap">
                      {item.crop_name}
                    </td>
                    <td className="px-4 py-3 font-semibold text-earth-900">{item.disease_name}</td>
                    <td className="px-4 py-3 text-earth-700">{item.pathogen_type}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          item.is_healthy
                            ? 'bg-agro-100 text-agro-800'
                            : item.severity === 'Critical'
                            ? 'bg-red-100 text-red-900'
                            : item.severity === 'High'
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-earth-100 text-earth-900'
                        }`}
                      >
                        {item.severity}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-earth-800 max-w-md">
                      <p className="line-clamp-2">{item.symptoms}</p>
                    </td>
                  </tr>
                  {isExpanded && (
                    <tr className="bg-agro-50/40">
                      <td colSpan={5} className="px-4 py-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                          <div>
                            <p className="font-bold text-agro-900">Symptoms</p>
                            <p className="text-earth-800">{item.symptoms}</p>
                          </div>
                          <div>
                            <p className="font-bold text-agro-900">Recommended Treatment</p>
                            <p className="text-earth-800">{item.treatment}</p>
                          </div>
                          <div>
                            <p className="font-bold text-agro-900">Organic / Bio-Control</p>
                            <p className="text-earth-800">{item.organic_remedy}</p>
                          </div>
                          <div>
                            <p className="font-bold text-agro-900">Chemical Guidance & Prevention</p>
                            <p className="text-earth-800">
                              {item.chemical_remedy} • {item.prevention}
                            </p>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
