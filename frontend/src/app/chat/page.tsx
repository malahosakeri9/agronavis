'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Check,
  CloudRain,
  Copy,
  Droplets,
  ImagePlus,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Thermometer,
  Wind,
  X,
} from 'lucide-react';
import { API_BASE_URL, apiFetch, getAuthToken } from '@/lib/apiClient';
import { offlineStorage, QueuedScan } from '@/lib/offlineStorage';
import { useApp } from '@/components/providers/AppProviders';
import { MarkdownMessage } from '@/components/chat/MarkdownMessage';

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
  id: string;
  role: 'user' | 'assistant';
  content: string;
  imagePreview?: string;
  mode?: string;
  model?: string;
}

export default function WeatherAndChatPage() {
  const { t } = useTranslation();
  const { language, isOnline } = useApp();

  const [district, setDistrict] = useState('Davanagere');
  const [stateName, setStateName] = useState('Karnataka');
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [recentScan, setRecentScan] = useState<QueuedScan | null>(null);

  const [geminiStatus, setGeminiStatus] = useState<{
    gemini_configured: boolean;
    model: string;
  } | null>(null);
  const [messages, setMessages] = useState<ChatEntry[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [attachedImage, setAttachedImage] = useState<{ base64: string; mime: string } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const fileRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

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
      void apiFetch<{ gemini_configured: boolean; model: string }>('/api/chat/status')
        .then(setGeminiStatus)
        .catch(() => undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOnline]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const handleAttachImage = (file?: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAttachedImage({ base64: reader.result, mime: file.type || 'image/jpeg' });
      }
    };
    reader.readAsDataURL(file);
  };

  const sendMessage = async (textOverride?: string) => {
    const prompt = (textOverride ?? input).trim();
    if (!prompt || sending) return;

    const userMsg: ChatEntry = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: prompt,
      imagePreview: attachedImage?.base64,
    };
    const assistantId = `a-${Date.now() + 1}`;
    const imageToSend = attachedImage;

    const baseMessages = [...messages, userMsg];
    setMessages([...baseMessages, { id: assistantId, role: 'assistant', content: '' }]);
    setInput('');
    setAttachedImage(null);
    setSending(true);

    try {
      const token = await getAuthToken();
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;

      const resp = await fetch(`${API_BASE_URL}/api/chat/stream`, {
        method: 'POST',
        headers,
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
          image_base64: imageToSend?.base64 || null,
          image_mime_type: imageToSend?.mime || 'image/jpeg',
          history: baseMessages.slice(-8).map((m) => ({ role: m.role, content: m.content })),
        }),
      });

      if (!resp.ok || !resp.body) {
        throw new Error(`Stream unavailable (${resp.status})`);
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let accumulated = '';
      let finalMode = 'gemini_live';
      let finalModel = geminiStatus?.model || 'gemini-2.5-flash';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() || '';

        for (const ev of events) {
          const line = ev.trim();
          if (!line.startsWith('data:')) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr) continue;
          try {
            const parsed = JSON.parse(jsonStr) as {
              token?: string;
              done?: boolean;
              mode?: string;
              model?: string;
              error?: string;
            };
            if (parsed.error) {
              accumulated = parsed.error;
              finalMode = 'error';
            } else if (parsed.token) {
              accumulated += parsed.token;
            }
            if (parsed.mode) finalMode = parsed.mode;
            if (parsed.model) finalModel = parsed.model;

            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? { ...m, content: accumulated, mode: finalMode, model: finalModel }
                  : m
              )
            );
          } catch {
            // Skip malformed SSE chunk
          }
        }
      }
    } catch {
      try {
        const fallback = await apiFetch<{ reply: string; mode: string; model?: string }>('/api/chat', {
          method: 'POST',
          body: JSON.stringify({
            message: prompt,
            language,
            farm_context: { state: stateName, district },
            recent_scan: recentScan
              ? { crop_name: recentScan.crop_name, disease_name: recentScan.disease_name }
              : null,
          }),
        });
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? { ...m, content: fallback.reply, mode: fallback.mode, model: fallback.model }
              : m
          )
        );
      } catch {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  content:
                    'Unable to reach the FastAPI Gemini proxy right now. Check that the backend server is running on port 8000.',
                  mode: 'offline_fallback',
                }
              : m
          )
        );
      }
    } finally {
      setSending(false);
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // Clipboard unavailable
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
        <section className="lg:col-span-4 rounded-3xl border border-agro-200 bg-white p-5 shadow-sm space-y-4 h-fit">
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

        {/* Gemini-Style Multimodal Streaming Chat */}
        <section className="lg:col-span-8 flex flex-col rounded-3xl border border-agro-200 bg-white p-5 shadow-sm min-h-[580px] max-h-[760px]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-agro-100 pb-3">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-agro-700 to-harvest-500 text-white">
                <Sparkles className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-bold text-agro-900">{t('chat.chatTitle')}</h2>
                <p className="text-[11px] text-earth-700">
                  {geminiStatus?.gemini_configured
                    ? `Live Google Gemini (${geminiStatus.model}) • Streaming + Vision`
                    : 'Local Agronomy Knowledge Mode (Add GEMINI_API_KEY in backend/.env for Live Gemini)'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="hidden sm:inline-block rounded-full bg-agro-50 px-3 py-1 text-[11px] font-bold text-agro-800 border border-agro-200">
                {district}
                {recentScan ? ` • ${recentScan.crop_name}` : ''} • {language.toUpperCase()}
              </span>
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => setMessages([])}
                  className="inline-flex items-center gap-1 rounded-xl border border-agro-200 px-2.5 py-1 text-xs font-bold text-agro-900 hover:bg-agro-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  New Chat
                </button>
              )}
            </div>
          </div>

          {geminiStatus && !geminiStatus.gemini_configured && (
            <div className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-950">
              <strong>Enable Real Google Gemini:</strong> Get a free API key at{' '}
              <span className="font-mono font-semibold">aistudio.google.com/apikey</span>, paste it as{' '}
              <code className="rounded bg-white px-1.5 py-0.5 font-mono">GEMINI_API_KEY=...</code> in{' '}
              <code className="rounded bg-white px-1.5 py-0.5 font-mono">backend/.env</code>, and restart the backend server.
            </div>
          )}

          <div className="flex-1 space-y-4 overflow-y-auto py-4 pr-1">
            {messages.length === 0 && (
              <div className="space-y-4 py-4">
                <div className="space-y-1">
                  <p className="text-lg font-extrabold text-agro-900">
                    Ask Krishi Sahayak anything about your crops
                  </p>
                  <p className="text-xs text-earth-700">
                    Supports multi-turn conversation, streaming answers, leaf/soil image uploads, and English, Hindi, or Bengali responses.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {Array.isArray(quickPrompts) &&
                    quickPrompts.map((qp) => (
                      <button
                        key={qp}
                        type="button"
                        onClick={() => void sendMessage(qp)}
                        className="rounded-2xl border border-agro-200 bg-agro-50/70 p-3.5 text-left text-xs font-semibold text-agro-900 hover:bg-agro-100 transition"
                      >
                        {qp}
                      </button>
                    ))}
                </div>
              </div>
            )}

            {messages.map((m) => (
              <div
                key={m.id}
                className={`rounded-2xl p-4 ${
                  m.role === 'user'
                    ? 'ml-auto max-w-[82%] bg-agro-700 text-white shadow-sm'
                    : 'mr-auto max-w-[92%] bg-earth-50 text-earth-900 border border-earth-200'
                }`}
              >
                {m.imagePreview && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={m.imagePreview}
                    alt="Attached crop photo"
                    className="mb-2 max-h-40 rounded-xl border border-white/20 object-contain"
                  />
                )}
                {m.role === 'user' ? (
                  <p className="text-sm whitespace-pre-wrap">{m.content}</p>
                ) : m.content ? (
                  <MarkdownMessage content={m.content} />
                ) : (
                  <div className="flex items-center gap-2 text-xs font-semibold text-agro-700">
                    <Sparkles className="h-4 w-4 animate-pulse" />
                    <span>Gemini is thinking...</span>
                  </div>
                )}

                {m.role === 'assistant' && m.content && (
                  <div className="mt-2.5 flex items-center justify-between border-t border-earth-200/70 pt-2 text-[10px] text-earth-700">
                    <span>
                      {m.mode === 'gemini_live'
                        ? `Google Gemini (${m.model || 'gemini-2.5-flash'})`
                        : m.mode === 'error'
                        ? 'Gemini API Error'
                        : 'Local Agronomy Knowledge Mode'}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopy(m.id, m.content)}
                      className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-earth-200/60"
                    >
                      {copiedId === m.id ? (
                        <>
                          <Check className="h-3 w-3 text-agro-700" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" /> Copy
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            ))}
            <div ref={bottomRef} />
          </div>

          {attachedImage && (
            <div className="mb-2 flex items-center gap-2 rounded-xl border border-agro-200 bg-agro-50 p-2 text-xs">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={attachedImage.base64} alt="Preview" className="h-10 w-10 rounded-lg object-cover" />
              <span className="flex-1 font-semibold text-agro-900">Image attached for Gemini Vision</span>
              <button
                type="button"
                onClick={() => setAttachedImage(null)}
                className="p-1 text-earth-700 hover:text-red-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage();
            }}
            className="flex items-center gap-2 border-t border-agro-100 pt-3"
          >
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => handleAttachImage(e.target.files?.[0])}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              title="Attach crop or soil photo"
              className="rounded-xl border border-agro-200 bg-agro-50 p-2.5 text-agro-800 hover:bg-agro-100"
            >
              <ImagePlus className="h-4 w-4" />
            </button>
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
