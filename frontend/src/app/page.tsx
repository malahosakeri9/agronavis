'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import {
  Camera,
  CloudSun,
  Leaf,
  Map as MapIcon,
  Mic,
  Package,
  RefreshCw,
  ShieldCheck,
  Sprout,
  TrendingUp,
} from 'lucide-react';
import { SpeakButton } from '@/components/common/SpeakButton';
import { offlineStorage, QueuedScan } from '@/lib/offlineStorage';
import { apiFetch } from '@/lib/apiClient';
import { useApp } from '@/components/providers/AppProviders';
import {
  getWeatherSafetyBadge,
  localizeCrop,
  localizeDisease,
  localizeDistrict,
  localizeState,
  localizeTaskTitle,
  localizeWeatherCondition,
} from '@/lib/i18nHelpers';

interface WeatherSummary {
  location: string;
  state?: string;
  temperature_c: number;
  humidity_pct: number;
  wind_speed_mps?: number;
  condition: string;
  farming_tips: string[];
  tip_keys?: string[];
  updated_at?: string;
}

export default function DashboardPage() {
  const { t } = useTranslation();
  const { isOnline, language, sessionUser, scanSyncVersion } = useApp();
  const ownerScope = sessionUser?.userId || 'guest';

  const [recentScans, setRecentScans] = useState<QueuedScan[]>([]);
  const [tasks, setTasks] = useState<Record<string, unknown>[]>([]);
  const [weather, setWeather] = useState<WeatherSummary | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [weatherLocation, setWeatherLocation] = useState({
    state: 'Karnataka',
    district: 'Davanagere',
  });

  const refreshWeather = useCallback(
    async (targetState?: string, targetDistrict?: string) => {
      if (!isOnline) return;
      const st = targetState || weatherLocation.state;
      const dt = targetDistrict || weatherLocation.district;
      setWeatherLoading(true);
      try {
        const data = await apiFetch<WeatherSummary>(
          `/api/weather?state=${encodeURIComponent(st)}&district=${encodeURIComponent(dt)}&_t=${Date.now()}`,
          { cache: 'no-store' }
        );
        setWeather(data);
        await offlineStorage.setWeatherCache(data as unknown as Record<string, unknown>);
      } catch {
        // Keep cached weather if offline or unreachable
      } finally {
        setWeatherLoading(false);
      }
    },
    [isOnline, weatherLocation.district, weatherLocation.state]
  );

  useEffect(() => {
    let active = true;
    void offlineStorage.getScanHistory(ownerScope).then((rows) => {
      if (active) setRecentScans(rows.slice(0, 4));
    });
    void offlineStorage.getTasks(ownerScope).then((rows) => {
      if (active) setTasks(rows.slice(0, 4));
    });
    void offlineStorage.getWeatherCache().then((w) => {
      if (active && w) setWeather(w as unknown as WeatherSummary);
    });

    if (isOnline && sessionUser?.accessToken) {
      void apiFetch<{ items: QueuedScan[] }>('/api/scans')
        .then((res) => {
          if (active && Array.isArray(res.items)) {
            setRecentScans((prev) => {
              const seen = new Set(res.items.map((x) => x.client_scan_id));
              return [...res.items, ...prev.filter((x) => !seen.has(x.client_scan_id))].slice(0, 4);
            });
          }
        })
        .catch(() => undefined);
    }

    void offlineStorage.getFarms(ownerScope).then((farms) => {
      if (!active) return;
      const st = farms[0]?.state || 'Karnataka';
      const dt = farms[0]?.district || 'Davanagere';
      setWeatherLocation({ state: st, district: dt });
      if (isOnline) {
        void refreshWeather(st, dt);
      }
    });

    return () => {
      active = false;
    };
  }, [isOnline, ownerScope, sessionUser?.accessToken, scanSyncVersion, refreshWeather]);

  const localizedWeatherLocation = weather?.location
    ? weather.location
        .split(',')
        .map((part, idx) => {
          const trimmed = part.trim();
          return idx === 0 ? localizeDistrict(trimmed, language) : localizeState(trimmed, t);
        })
        .join(', ')
    : '';

  const primaryWeatherTip = weather
    ? weather.tip_keys?.[0]
      ? t(`chat.weatherTips.${weather.tip_keys[0]}`, {
          defaultValue: weather.farming_tips?.[0] || '',
        })
      : weather.farming_tips?.[0] || ''
    : '';

  const weatherBadge = weather ? getWeatherSafetyBadge(weather) : null;
  const weatherSpeech = weather
    ? `${localizedWeatherLocation}. ${weather.temperature_c}°C, ${localizeWeatherCondition(
        weather.condition,
        t
      )}. ${weatherBadge ? t(`voice.${weatherBadge.key}`) : ''}. ${primaryWeatherTip}`
    : '';

  const easyTiles = [
    {
      href: '/scan',
      title: t('voice.step1Title'),
      desc: t('voice.step1Desc'),
      icon: Camera,
      iconBg: 'bg-agro-700 text-white',
      cardBg: 'border-agro-300 bg-white hover:border-agro-600',
    },
    {
      href: '/advisory',
      title: t('voice.step2Title'),
      desc: t('voice.step2Desc'),
      icon: Package,
      iconBg: 'bg-harvest-500 text-earth-900',
      cardBg: 'border-harvest-300 bg-white hover:border-harvest-600',
    },
    {
      href: '/chat',
      title: t('voice.step3Title'),
      desc: t('voice.step3Desc'),
      icon: Mic,
      iconBg: 'bg-sky-600 text-white',
      cardBg: 'border-sky-200 bg-white hover:border-sky-500',
    },
    {
      href: '/farms',
      title: t('voice.step4Title'),
      desc: t('voice.step4Desc'),
      icon: MapIcon,
      iconBg: 'bg-earth-700 text-white',
      cardBg: 'border-earth-200 bg-white hover:border-earth-500',
    },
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
          <div className="flex flex-wrap items-center gap-3 pt-2">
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
            <SpeakButton
              text={t('voice.welcomeGuideSpeech')}
              label={t('voice.welcomeGuideBtn')}
              size="md"
              className="border-white/40 bg-white text-agro-900"
            />
          </div>
        </div>
      </section>

      {/* Simple Picture & Voice Quick-Start Tiles for All Farmers */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-extrabold text-agro-900">{t('voice.easyTitle')}</h2>
          <SpeakButton text={t('voice.welcomeGuideSpeech')} label={t('voice.welcomeGuideBtn')} />
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          {easyTiles.map(({ href, title, desc, icon: TileIcon, iconBg, cardBg }) => (
            <Link
              key={href}
              href={href}
              className={`group flex flex-col justify-between rounded-3xl border-2 p-4 shadow-sm transition ${cardBg}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div
                  className={`flex h-12 w-12 items-center justify-center rounded-2xl shadow-sm ${iconBg}`}
                >
                  <TileIcon className="h-6 w-6" />
                </div>
                <SpeakButton text={`${title}. ${desc}`} size="xs" />
              </div>
              <div className="mt-3">
                <p className="text-sm font-extrabold text-agro-900">{title}</p>
                <p className="text-xs text-earth-700 mt-0.5">{desc}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Weather + Recent Scans + Upcoming Tasks */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="rounded-2xl border border-agro-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h2 className="flex items-center gap-2 text-base font-bold text-agro-900">
              <CloudSun className="h-5 w-5 text-harvest-600" />
              {t('dashboard.quickWeather')}
            </h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={weatherLoading || !isOnline}
                onClick={() => void refreshWeather()}
                aria-label={t('chat.refreshWeather')}
                title={t('chat.refreshWeather')}
                className="inline-flex items-center gap-1 rounded-lg border border-agro-200 bg-agro-50 px-2 py-1 text-[11px] font-bold text-agro-800 hover:bg-agro-100 disabled:opacity-50"
              >
                <RefreshCw className={`h-3 w-3 ${weatherLoading ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">{t('chat.refreshWeather')}</span>
              </button>
              <Link href="/chat" className="text-xs font-bold text-agro-700 hover:underline">
                {t('common.open')}
              </Link>
            </div>
          </div>
          {weather ? (
            <div className="space-y-2">
              <div className="flex items-baseline justify-between">
                <span className="text-sm font-semibold text-earth-700">{localizedWeatherLocation}</span>
                <span className="text-2xl font-extrabold text-agro-800">
                  {weather.temperature_c}°C
                </span>
              </div>
              <p className="text-xs font-medium text-earth-700">
                {localizeWeatherCondition(weather.condition, t)} • {t('dashboard.humidityLabel')}{' '}
                {weather.humidity_pct}%
                {weather.updated_at
                  ? ` • ${t('chat.updatedAt', {
                      time: new Date(weather.updated_at).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      }),
                    })}`
                  : ''}
              </p>
              {weatherBadge && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                      weatherBadge.tone === 'danger'
                        ? 'bg-red-100 text-red-900'
                        : weatherBadge.tone === 'warn'
                          ? 'bg-amber-100 text-amber-900'
                          : 'bg-emerald-100 text-emerald-900'
                    }`}
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${
                        weatherBadge.tone === 'danger'
                          ? 'bg-red-600'
                          : weatherBadge.tone === 'warn'
                            ? 'bg-amber-600'
                            : 'bg-emerald-600'
                      }`}
                    />
                    {t(`voice.${weatherBadge.key}`)}
                  </span>
                  <SpeakButton text={weatherSpeech} size="xs" />
                </div>
              )}
              {primaryWeatherTip && (
                <p className="rounded-xl bg-agro-50 p-3 text-xs text-agro-900 border border-agro-100">
                  {primaryWeatherTip}
                </p>
              )}
            </div>
          ) : (
            <p className="text-xs text-earth-700">{t('dashboard.loadingWeather')}</p>
          )}
        </div>

        <div className="rounded-2xl border border-agro-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h2 className="flex items-center gap-2 text-base font-bold text-agro-900">
              <Leaf className="h-5 w-5 text-agro-600" />
              {t('dashboard.recentScans')}
            </h2>
            <Link href="/scan" className="text-xs font-bold text-agro-700 hover:underline">
              {t('common.scanLink')}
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
                    <p className="font-bold text-agro-900">{localizeCrop(s.crop_name, t)}</p>
                    <p className="text-earth-700">{localizeDisease(s.disease_name, t)}</p>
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
              {t('common.manage')}
            </Link>
          </div>
          {tasks.length > 0 ? (
            <ul className="space-y-2">
              {tasks.map((task, idx) => (
                <li
                  key={String(task.id || idx)}
                  className="rounded-xl bg-earth-50 px-3 py-2 text-xs"
                >
                  <p className="font-bold text-agro-900">{localizeTaskTitle(task, t)}</p>
                  <p className="text-earth-700">
                    {t(`farms.taskTypes.${String(task.task_type)}`, {
                      defaultValue: String(task.task_type),
                    })}{' '}
                    • {t('common.due')} {String(task.due_date)}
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
    </div>
  );
}
