'use client';

import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Bot, CloudRain, Droplets, RefreshCw, Send, Thermometer, Wind } from 'lucide-react';
import { apiFetch } from '@/lib/apiClient';
import { offlineStorage, QueuedScan } from '@/lib/offlineStorage';
import { useApp } from '@/components/providers/AppProviders';

interface WeatherData {
  source: string;
  location: string;
  state: string;
  temperature_c: number;
  humidity_pct: number;
  wind_speed_mps: number;
  condition: string;
  description: string;
  forecast: { label: string; temp_c: number; humidity_pct: number; condition: string }[];
  farming_tips: string[];
}

interface ChatEntry {
  role: 'user' | 'assistant';
  content: string;
  mode?: string;
}

export default function WeatherAndChatPage() {
  const { t } = useTranslation();
  const { language, isOnline } = useApp();

  const [district, setDistrict] = useState('Davanagere');
  const [stateName, setStateName] = useState('Karnataka');
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [recentScan, setRecentScan] = useState<QueuedScan | null>(null);

  const [messages, setMessages] = useState<ChatEntry[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);

  const loadWeather = async () => {
    try {
      const data = await apiFetch<WeatherData>(
        `/api/weather?state=${encodeURIComponent(stateName)}&district=${encodeURIComponent(district)}`
      );
      setWeather(data);
      await offlineStorage.setWeatherCache(data as unknown as Record<string, unknown>);
    } catch {
      const cached = await offlineStorage.getWeatherCache();
      if (cached) setWeather(cached as unknown as WeatherData);
    }
  };

  useEffect(() => {
    void offlineStorage.getWeatherCache().then((w) => {
      if (w) setWeather(w as unknown as WeatherData);
    });
    void offlineStorage.getScanHistory().then((s) => {
      if (s[0]) setRecentScan(s[0]);
    });
    void offlineStorage.getFarms().then((farms) => {
      if (farms[0]) {
        setDistrict(farms[0].district);
        setStateName(farms[0].state);
      }
    });
    if (isOnline) {
      void loadWeather();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOnline]);

  const sendMessage = async (textOverride?: string) => {
    const prompt = (textOverride ?? input).trim();
    if (!prompt || sending) return;

    const nextHistory: ChatEntry[] = [...messages, { role: 'user', content: prompt }];
    setMessages(nextHistory);
    setInput('');
    setSending(true);

    try {
      const res = await apiFetch<{ reply: string; mode: string }>('/api/chat', {
        method: 'POST',
        body: JSON.stringify({
          message: prompt,
          language,
          farm_context: {
            state: stateName,
            district,
            weather_condition: weather?.condition,
            humidity_pct: weather?.humidity_pct,
          },
          recent_scan: recentScan
            ? {
                crop_name: recentScan.crop_name,
                disease_name: recentScan.disease_name,
                confidence: recentScan.confidence,
              }
            : null,
          history: nextHistory.slice(-6).map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      setMessages([...nextHistory, { role: 'assistant', content: res.reply, mode: res.mode }]);
    } catch {
      setMessages([
        ...nextHistory,
        {
          role: 'assistant',
          content:
            'Unable to reach the FastAPI Gemini proxy right now. Please check your internet connection or verify recent Disease Wiki recommendations offline.',
          mode: 'offline_fallback',
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const quickPrompts = t('chat.quickPrompts', { returnObjects: true }) as string[];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-agro-900">{t('chat.title')}</h1>
        <p className="text-sm text-earth-700">{t('chat.subtitle')}</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Weather Panel */}
        <section className="lg:col-span-5 rounded-3xl border border-agro-200 bg-white p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-agro-900">{t('chat.weatherTitle')}</h2>
            <button
              type="button"
              onClick={() => void loadWeather()}
              className="inline-flex items-center gap-1 rounded-xl border border-agro-200 bg-agro-50 px-3 py-1.5 text-xs font-bold text-agro-900 hover:bg-agro-100"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              {t('chat.refreshWeather')}
            </button>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              placeholder="District"
              className="flex-1 rounded-xl border border-agro-200 px-3 py-2 text-xs font-semibold"
            />
            <input
              type="text"
              value={stateName}
              onChange={(e) => setStateName(e.target.value)}
              placeholder="State"
              className="flex-1 rounded-xl border border-agro-200 px-3 py-2 text-xs font-semibold"
            />
          </div>

          {weather ? (
            <div className="space-y-4">
              <div className="rounded-2xl bg-gradient-to-br from-agro-700 to-agro-600 p-4 text-white">
                <p className="text-xs text-agro-100">
                  {weather.location}, {weather.state} • {weather.source}
                </p>
                <div className="mt-2 flex items-center justify-between">
                  <span className="text-3xl font-extrabold">{weather.temperature_c}°C</span>
                  <span className="rounded-full bg-white/20 px-3 py-1 text-xs font-bold">
                    {weather.condition}
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2 text-xs text-agro-50">
                  <span className="inline-flex items-center gap-1">
                    <Thermometer className="h-3.5 w-3.5" /> {weather.temperature_c}°C
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Droplets className="h-3.5 w-3.5" /> {weather.humidity_pct}%
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Wind className="h-3.5 w-3.5" /> {weather.wind_speed_mps} m/s
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-bold text-agro-900">{t('chat.farmingTips')}</p>
                {weather.farming_tips.map((tip, i) => (
                  <p
                    key={i}
                    className="rounded-xl bg-agro-50 border border-agro-100 p-3 text-xs text-earth-900"
                  >
                    {tip}
                  </p>
                ))}
              </div>

              {weather.forecast?.length > 0 && (
                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                  {weather.forecast.slice(0, 3).map((fc, idx) => (
                    <div key={idx} className="rounded-xl bg-earth-50 p-2.5">
                      <CloudRain className="mx-auto h-4 w-4 text-agro-700 mb-1" />
                      <p className="font-bold text-agro-900 truncate">{fc.label}</p>
                      <p className="text-earth-700">
                        {fc.temp_c}°C • {fc.condition}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <p className="text-xs text-earth-700">Click Refresh Weather to load local conditions.</p>
          )}
        </section>

        {/* Gemini Agronomy Chat Panel */}
        <section className="lg:col-span-7 flex flex-col rounded-3xl border border-agro-200 bg-white p-5 shadow-sm min-h-[520px]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-agro-100 pb-3">
            <h2 className="flex items-center gap-2 text-base font-bold text-agro-900">
              <Bot className="h-5 w-5 text-agro-700" />
              {t('chat.chatTitle')}
            </h2>
            <span className="rounded-full bg-agro-50 px-3 py-1 text-[11px] font-bold text-agro-800 border border-agro-200">
              {t('chat.contextAttached')}: {district}
              {recentScan ? ` • ${recentScan.crop_name} (${recentScan.disease_name})` : ''} •{' '}
              {language.toUpperCase()}
            </span>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto py-4">
            {messages.length === 0 && (
              <div className="space-y-3">
                <p className="text-xs text-earth-700">
                  Ask any question about crop diseases, organic/chemical sprays, Urea/SSP/MOP split dosing, or weather risks.
                </p>
                <div className="flex flex-wrap gap-2">
                  {Array.isArray(quickPrompts) &&
                    quickPrompts.map((qp) => (
                      <button
                        key={qp}
                        type="button"
                        onClick={() => void sendMessage(qp)}
                        className="rounded-xl border border-agro-200 bg-agro-50 px-3 py-2 text-left text-xs font-semibold text-agro-900 hover:bg-agro-100"
                      >
                        {qp}
                      </button>
                    ))}
                </div>
              </div>
            )}

            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`rounded-2xl p-3.5 text-sm leading-relaxed ${
                  m.role === 'user'
                    ? 'ml-auto max-w-[85%] bg-agro-700 text-white'
                    : 'mr-auto max-w-[90%] bg-earth-50 text-earth-900 border border-earth-200'
                }`}
              >
                <p className="whitespace-pre-wrap">{m.content}</p>
                {m.mode && (
                  <p className="mt-1 text-[10px] opacity-75">
                    Source: {m.mode === 'gemini_live' ? 'Google Gemini API' : 'Offline Fallback'}
                  </p>
                )}
              </div>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage();
            }}
            className="flex gap-2 border-t border-agro-100 pt-3"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t('chat.placeholder')}
              className="flex-1 rounded-xl border border-agro-200 px-3.5 py-2.5 text-sm focus:border-agro-600 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!input.trim() || sending}
              className="inline-flex items-center gap-1.5 rounded-xl bg-agro-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-agro-800 disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              <span>{sending ? '...' : t('chat.sendBtn')}</span>
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
