'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import {
  Camera,
  CloudSun,
  Globe,
  Leaf,
  Map as MapIcon,
  ShieldCheck,
  Sprout,
  TrendingUp,
} from 'lucide-react';
import { DisclaimerBanner } from '@/components/common/DisclaimerBanner';
import { offlineStorage, QueuedScan } from '@/lib/offlineStorage';
import { apiFetch } from '@/lib/apiClient';
import { useApp } from '@/components/providers/AppProviders';

interface WeatherSummary {
  location: string;
  temperature_c: number;
  humidity_pct: number;
  condition: string;
  farming_tips: string[];
}

export default function DashboardPage() {
  const { t } = useTranslation();
  const { isOnline } = useApp();
  const [recentScans, setRecentScans] = useState<QueuedScan[]>([]);
  const [tasks, setTasks] = useState<Record<string, unknown>[]>([]);
  const [weather, setWeather] = useState<WeatherSummary | null>(null);

  useEffect(() => {
    void offlineStorage.getScanHistory().then((rows) => setRecentScans(rows.slice(0, 4)));
    void offlineStorage.getTasks().then((rows) => setTasks(rows.slice(0, 4)));
    void offlineStorage.getWeatherCache().then((w) => {
      if (w) setWeather(w as unknown as WeatherSummary);
    });

    if (isOnline) {
      void apiFetch<WeatherSummary>('/api/weather?state=Karnataka&district=Davanagere')
        .then((data) => {
          setWeather(data);
          void offlineStorage.setWeatherCache(data as unknown as Record<string, unknown>);
        })
        .catch(() => undefined);
    }
  }, [isOnline]);

  const stats = [
    { label: t('dashboard.statsClasses'), value: '86', sub: 'PlantVillage + AgroNavis' },
    { label: t('dashboard.statsCrops'), value: '19', sub: 'Field & Orchard Crops' },
    { label: t('dashboard.statsDistricts'), value: '162', sub: 'Across 5 Indian States' },
    { label: t('dashboard.statsLanguages'), value: 'EN / हिं / বাং', sub: 'Full UI + AI Chat' },
  ];

  return (
    <div className="space-y-6">
      {/* Hero Section */}
      <section className="rounded-3xl bg-gradient-to-br from-agro-800 via-agro-700 to-agro-600 p-6 sm:p-8 text-white shadow-lg">
        <div className="max-w-3xl space-y-4">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold backdrop-blur">
            <ShieldCheck className="h-4 w-4 text-harvest-300" />
            {t('dashboard.heroBadge')}
          </span>
          <h1 className="text-2xl sm:text-4xl font-extrabold leading-tight">
            {t('dashboard.heroTitle')}
          </h1>
          <p className="text-sm sm:text-base text-agro-100 leading-relaxed">
            {t('dashboard.heroDesc')}
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              href="/scan"
              className="inline-flex items-center gap-2 rounded-xl bg-harvest-400 px-5 py-3 text-sm font-bold text-earth-900 shadow hover:bg-harvest-300 transition"
            >
              <Camera className="h-4 w-4" />
              {t('dashboard.ctaScan')}
            </Link>
            <Link
              href="/advisory"
              className="inline-flex items-center gap-2 rounded-xl bg-white/15 px-5 py-3 text-sm font-bold text-white hover:bg-white/25 transition"
            >
              <Sprout className="h-4 w-4" />
              {t('dashboard.ctaAdvisory')}
            </Link>
            <Link
              href="/farms"
              className="inline-flex items-center gap-2 rounded-xl bg-white/15 px-5 py-3 text-sm font-bold text-white hover:bg-white/25 transition"
            >
              <MapIcon className="h-4 w-4" />
              {t('dashboard.ctaFarms')}
            </Link>
          </div>
        </div>
      </section>

      {/* KPI Grid */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((item) => (
          <div
            key={item.label}
            className="rounded-2xl border border-agro-200 bg-white p-4 shadow-sm"
          >
            <p className="text-2xl sm:text-3xl font-extrabold text-agro-800">{item.value}</p>
            <p className="mt-1 text-sm font-bold text-earth-900">{item.label}</p>
            <p className="text-xs text-earth-700">{item.sub}</p>
          </div>
        ))}
      </section>

      {/* Weather + Recent Scans + Upcoming Tasks */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="rounded-2xl border border-agro-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h2 className="flex items-center gap-2 text-base font-bold text-agro-900">
              <CloudSun className="h-5 w-5 text-harvest-600" />
              {t('dashboard.quickWeather')}
            </h2>
            <Link href="/chat" className="text-xs font-bold text-agro-700 hover:underline">
              Open →
            </Link>
          </div>
          {weather ? (
            <div className="space-y-2">
              <div className="flex items-baseline justify-between">
                <span className="text-sm font-semibold text-earth-700">{weather.location}</span>
                <span className="text-2xl font-extrabold text-agro-800">
                  {weather.temperature_c}°C
                </span>
              </div>
              <p className="text-xs font-medium text-earth-700">
                {weather.condition} • Humidity {weather.humidity_pct}%
              </p>
              {weather.farming_tips?.[0] && (
                <p className="rounded-xl bg-agro-50 p-3 text-xs text-agro-900 border border-agro-100">
                  {weather.farming_tips[0]}
                </p>
              )}
            </div>
          ) : (
            <p className="text-xs text-earth-700">Loading weather advisory...</p>
          )}
        </div>

        <div className="rounded-2xl border border-agro-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h2 className="flex items-center gap-2 text-base font-bold text-agro-900">
              <Leaf className="h-5 w-5 text-agro-600" />
              {t('dashboard.recentScans')}
            </h2>
            <Link href="/scan" className="text-xs font-bold text-agro-700 hover:underline">
              Scan →
            </Link>
          </div>
          {recentScans.length > 0 ? (
            <ul className="space-y-2">
              {recentScans.map((s) => (
                <li
                  key={s.client_scan_id}
                  className="flex items-center justify-between rounded-xl bg-agro-50 px-3 py-2 text-xs"
                >
                  <div>
                    <p className="font-bold text-agro-900">{s.crop_name}</p>
                    <p className="text-earth-700">{s.disease_name}</p>
                  </div>
                  <span className="rounded-full bg-white px-2 py-0.5 font-bold text-agro-800 border border-agro-200">
                    {Math.round(s.confidence * 100)}%
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-xl bg-earth-50 p-4 text-xs text-earth-700">
              {t('dashboard.noScans')}
            </p>
          )}
        </div>

        <div className="rounded-2xl border border-agro-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h2 className="flex items-center gap-2 text-base font-bold text-agro-900">
              <TrendingUp className="h-5 w-5 text-agro-600" />
              {t('dashboard.upcomingTasks')}
            </h2>
            <Link href="/farms" className="text-xs font-bold text-agro-700 hover:underline">
              Manage →
            </Link>
          </div>
          {tasks.length > 0 ? (
            <ul className="space-y-2">
              {tasks.map((task, idx) => (
                <li
                  key={String(task.id || idx)}
                  className="rounded-xl bg-earth-50 px-3 py-2 text-xs"
                >
                  <p className="font-bold text-agro-900">{String(task.title)}</p>
                  <p className="text-earth-700">
                    {String(task.task_type)} • Due {String(task.due_date)}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-xl bg-earth-50 p-4 text-xs text-earth-700">
              {t('dashboard.noTasks')}
            </p>
          )}
        </div>
      </section>

      {/* UN SDG Alignment */}
      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-lg font-extrabold text-agro-900">
          <Globe className="h-5 w-5 text-agro-700" />
          {t('dashboard.sdgSectionTitle')}
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
            <span className="inline-block rounded-lg bg-amber-600 px-2.5 py-1 text-xs font-extrabold text-white">
              UN SDG 2
            </span>
            <h3 className="mt-2 font-bold text-earth-900">{t('dashboard.sdg2Title')}</h3>
            <p className="mt-1 text-xs text-earth-700 leading-relaxed">{t('dashboard.sdg2Desc')}</p>
          </div>
          <div className="rounded-2xl border border-orange-200 bg-orange-50 p-5">
            <span className="inline-block rounded-lg bg-orange-600 px-2.5 py-1 text-xs font-extrabold text-white">
              UN SDG 9
            </span>
            <h3 className="mt-2 font-bold text-earth-900">{t('dashboard.sdg9Title')}</h3>
            <p className="mt-1 text-xs text-earth-700 leading-relaxed">{t('dashboard.sdg9Desc')}</p>
          </div>
          <div className="rounded-2xl border border-agro-200 bg-white p-5">
            <span className="inline-block rounded-lg bg-agro-700 px-2.5 py-1 text-xs font-extrabold text-white">
              UN SDG 12
            </span>
            <h3 className="mt-2 font-bold text-earth-900">{t('dashboard.sdg12Title')}</h3>
            <p className="mt-1 text-xs text-earth-700 leading-relaxed">
              {t('dashboard.sdg12Desc')}
            </p>
          </div>
        </div>
      </section>

      <DisclaimerBanner />
    </div>
  );
}
