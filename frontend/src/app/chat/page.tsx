'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Camera,
  Check,
  CloudRain,
  Copy,
  Droplets,
  ImagePlus,
  Mic,
  MicOff,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Thermometer,
  Volume2,
  VolumeX,
  Wind,
  X,
} from 'lucide-react';
import { API_BASE_URL, apiFetch, getAuthToken } from '@/lib/apiClient';
import { offlineStorage, QueuedScan } from '@/lib/offlineStorage';
import { useApp } from '@/components/providers/AppProviders';
import { MarkdownMessage } from '@/components/chat/MarkdownMessage';
import { SpeakButton } from '@/components/common/SpeakButton';
import { CameraCaptureModal } from '@/components/common/CameraCaptureModal';
import { speakText, startVoiceRecognition, stopSpeech } from '@/lib/speech';
import {
  getWeatherSafetyBadge,
  localizeCrop,
  localizeDistrict,
  localizeState,
  localizeWeatherCondition,
} from '@/lib/i18nHelpers';

interface WeatherData {
  source: string;
  location: string;
  state: string;
  temperature_c: number;
  humidity_pct: number;
  wind_speed_mps: number;
  condition: string;
  description: string;
  forecast: {
    label: string;
    label_key?: string;
    temp_c: number;
    humidity_pct: number;
    condition: string;
  }[];
  farming_tips: string[];
  tip_keys?: string[];
  updated_at?: string;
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
  const { language, isOnline, sessionUser } = useApp();
  const ownerScope = sessionUser?.userId || 'guest';

  const [district, setDistrict] = useState('Davanagere');
  const [stateName, setStateName] = useState('Karnataka');
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [weatherError, setWeatherError] = useState<string | null>(null);
  const [recentScan, setRecentScan] = useState<QueuedScan | null>(null);

  const [geminiStatus, setGeminiStatus] = useState<{
    gemini_configured: boolean;
    model: string;
  } | null>(null);
  const [messages, setMessages] = useState<ChatEntry[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [attachedImage, setAttachedImage] = useState<{ base64: string; mime: string } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);

  const fileRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const stopRecRef = useRef<(() => void) | null>(null);
  const lastAutoSpokenIdRef = useRef<string | null>(null);

  const loadWeather = async (targetState?: string, targetDistrict?: string) => {
    setWeatherError(null);
    if (!isOnline) {
      setWeatherError(t('pwa.offline'));
      const cached = await offlineStorage.getWeatherCache();
      if (cached) setWeather(cached as unknown as WeatherData);
      return;
    }
    const st = (targetState ?? stateName).trim() || 'Karnataka';
    const dt = (targetDistrict ?? district).trim() || 'Davanagere';
    setWeatherLoading(true);
    try {
      const data = await apiFetch<WeatherData>(
        `/api/weather?state=${encodeURIComponent(st)}&district=${encodeURIComponent(dt)}&_t=${Date.now()}`,
        { cache: 'no-store' }
      );
      setWeather(data);
      await offlineStorage.setWeatherCache(data as unknown as Record<string, unknown>);
    } catch (err) {
      setWeatherError(err instanceof Error ? err.message : t('chat.weatherEmpty'));
      const cached = await offlineStorage.getWeatherCache();
      if (cached) setWeather(cached as unknown as WeatherData);
    } finally {
      setWeatherLoading(false);
    }
  };

  useEffect(() => {
    void offlineStorage.getWeatherCache().then((w) => {
      if (w) setWeather(w as unknown as WeatherData);
    });
    void offlineStorage.getScanHistory(ownerScope).then((s) => {
      setRecentScan(s[0] || null);
    });
    void offlineStorage.getFarms(ownerScope).then((farms) => {
      const st = farms[0]?.state || 'Karnataka';
      const dt = farms[0]?.district || 'Davanagere';
      setDistrict(dt);
      setStateName(st);
      if (isOnline) {
        void loadWeather(st, dt);
      }
    });
    if (isOnline) {
      void apiFetch<{ gemini_configured: boolean; model: string }>('/api/chat/status')
        .then(setGeminiStatus)
        .catch(() => undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOnline, ownerScope]);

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
      let finalModel = geminiStatus?.model || 'gemini-3.5-flash-lite';

      const processSseChunk = (rawEvent: string) => {
        for (const rawLine of rawEvent.split(/\r?\n/)) {
          const line = rawLine.trim();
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
      };

      while (true) {
        const { done, value } = await reader.read();
        if (value) {
          buffer += decoder.decode(value, { stream: !done });
        }
        const events = buffer.split(/\r?\n\r?\n/);
        buffer = done ? '' : events.pop() || '';
        for (const ev of events) {
          processSseChunk(ev);
        }
        if (done) {
          const tail = decoder.decode();
          if (tail) processSseChunk(tail);
          break;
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
                  content: `${t('pwa.offline')} — ${t('chat.smartLocalMode')}`,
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

  useEffect(() => {
    if (!autoSpeak || sending) return;
    const last = messages[messages.length - 1];
    if (last?.role === 'assistant' && last.content && last.id !== lastAutoSpokenIdRef.current) {
      lastAutoSpokenIdRef.current = last.id;
      speakText(last.content, language);
    }
  }, [autoSpeak, sending, messages, language]);

  const toggleVoiceMic = () => {
    setVoiceNotice(null);
    if (listening) {
      stopRecRef.current?.();
      stopRecRef.current = null;
      setListening(false);
      return;
    }
    setListening(true);
    stopRecRef.current = startVoiceRecognition({
      lang: language,
      onResult: (transcript) => {
        setInput(transcript);
        void sendMessage(transcript);
      },
      onError: (reason) => {
        if (reason === 'unsupported') {
          setVoiceNotice(t('voice.voiceNotSupported'));
        }
      },
      onEnd: () => {
        setListening(false);
        stopRecRef.current = null;
      },
    });
  };

  const quickPrompts = t('chat.quickPrompts', { returnObjects: true }) as string[];
  const weatherSafety = weather ? getWeatherSafetyBadge(weather) : null;
  const localizedWeatherSummary = weather
    ? `${localizeDistrict(weather.location, language)}, ${localizeState(weather.state, t)}. ${
        weather.temperature_c
      }°C, ${localizeWeatherCondition(weather.condition, t)}. ${
        weatherSafety ? t(`voice.${weatherSafety.key}`) : ''
      }. ${weather.farming_tips
        .map((tip, i) =>
          weather.tip_keys?.[i] ? t(`chat.weatherTips.${weather.tip_keys[i]}`, { defaultValue: tip }) : tip
        )
        .join(' ')}`
    : '';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-agro-900">{t('chat.title')}</h1>
        <p className="text-sm text-earth-700">{t('chat.subtitle')}</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Weather Panel */}
        <section className="lg:col-span-4 rounded-3xl border border-agro-200 bg-white p-5 shadow-sm space-y-4 h-fit">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-agro-900">{t('chat.weatherTitle')}</h2>
            <button
              type="button"
              disabled={weatherLoading}
              onClick={() => void loadWeather()}
              className="inline-flex items-center gap-1 rounded-xl border border-agro-200 bg-agro-50 px-3 py-1.5 text-xs font-bold text-agro-900 hover:bg-agro-100 disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${weatherLoading ? 'animate-spin' : ''}`} />
              {t('chat.refreshWeather')}
            </button>
          </div>

          {weatherError && (
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              {weatherError}
            </p>
          )}

          <div className="flex gap-2">
            <input
              type="text"
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              placeholder={t('chat.districtPlaceholder')}
              className="flex-1 rounded-xl border border-agro-200 px-3 py-2 text-xs font-semibold"
            />
            <input
              type="text"
              value={stateName}
              onChange={(e) => setStateName(e.target.value)}
              placeholder={t('chat.statePlaceholder')}
              className="flex-1 rounded-xl border border-agro-200 px-3 py-2 text-xs font-semibold"
            />
          </div>

          {weather ? (
            <div className="space-y-4">
              <div className="rounded-2xl bg-gradient-to-br from-agro-700 to-agro-600 p-4 text-white">
                <p className="text-xs text-agro-100">
                  {localizeDistrict(weather.location, language)}, {localizeState(weather.state, t)}{' '}
                  • {t(`chat.weatherSources.${weather.source}`, { defaultValue: weather.source })}
                  {weather.updated_at
                    ? ` • ${t('chat.updatedAt', {
                        time: new Date(weather.updated_at).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        }),
                      })}`
                    : ''}
                </p>
                <div className="mt-2 flex items-center justify-between">
                  <span className="text-3xl font-extrabold">{weather.temperature_c}°C</span>
                  <span className="rounded-full bg-white/20 px-3 py-1 text-xs font-bold">
                    {localizeWeatherCondition(weather.condition, t)}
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
                {weatherSafety && (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
                        weatherSafety.tone === 'danger'
                          ? 'bg-red-100 text-red-900'
                          : weatherSafety.tone === 'warn'
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-emerald-100 text-emerald-900'
                      }`}
                    >
                      <span
                        className={`h-2.5 w-2.5 rounded-full ${
                          weatherSafety.tone === 'danger'
                            ? 'bg-red-600'
                            : weatherSafety.tone === 'warn'
                              ? 'bg-amber-600'
                              : 'bg-emerald-600'
                        }`}
                      />
                      {t(`voice.${weatherSafety.key}`)}
                    </span>
                    <SpeakButton text={localizedWeatherSummary} size="xs" />
                  </div>
                )}
                <p className="text-xs font-bold text-agro-900">{t('chat.farmingTips')}</p>
                {weather.farming_tips.map((tip, i) => {
                  const tipKey = weather.tip_keys?.[i];
                  const localizedTip = tipKey
                    ? t(`chat.weatherTips.${tipKey}`, { defaultValue: tip })
                    : tip;
                  return (
                    <p
                      key={i}
                      className="rounded-xl bg-agro-50 border border-agro-100 p-3 text-xs text-earth-900"
                    >
                      {localizedTip}
                    </p>
                  );
                })}
              </div>

              {weather.forecast?.length > 0 && (
                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                  {weather.forecast.slice(0, 3).map((fc, idx) => (
                    <div key={idx} className="rounded-xl bg-earth-50 p-2.5">
                      <CloudRain className="mx-auto h-4 w-4 text-agro-700 mb-1" />
                      <p className="font-bold text-agro-900 truncate">
                        {fc.label_key
                          ? t(`chat.forecastLabels.${fc.label_key}`, { defaultValue: fc.label })
                          : fc.label}
                      </p>
                      <p className="text-earth-700">
                        {fc.temp_c}°C • {localizeWeatherCondition(fc.condition, t)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <p className="text-xs text-earth-700">{t('chat.weatherEmpty')}</p>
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
                    ? t('chat.liveGemini', { model: geminiStatus.model })
                    : t('chat.smartLocalMode')}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const next = !autoSpeak;
                  setAutoSpeak(next);
                  if (!next) stopSpeech();
                }}
                className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-xs font-bold transition ${
                  autoSpeak
                    ? 'border-agro-600 bg-agro-700 text-white'
                    : 'border-agro-200 bg-agro-50 text-agro-900 hover:bg-agro-100'
                }`}
              >
                {autoSpeak ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
                <span>{autoSpeak ? t('voice.autoSpeakOn') : t('voice.autoSpeakOff')}</span>
              </button>
              <span className="hidden sm:inline-block rounded-full bg-agro-50 px-3 py-1 text-[11px] font-bold text-agro-800 border border-agro-200">
                {localizeDistrict(district, language)}
                {recentScan ? ` • ${localizeCrop(recentScan.crop_name, t)}` : ''} •{' '}
                {language.toUpperCase()}
              </span>
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => setMessages([])}
                  className="inline-flex items-center gap-1 rounded-xl border border-agro-200 px-2.5 py-1 text-xs font-bold text-agro-900 hover:bg-agro-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {t('chat.newChat')}
                </button>
              )}
            </div>
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto py-4 pr-1">
            {messages.length === 0 && (
              <div className="space-y-4 py-4">
                <div className="space-y-1">
                  <p className="text-lg font-extrabold text-agro-900">{t('chat.emptyHeading')}</p>
                  <p className="text-xs text-earth-700">{t('chat.emptyDesc')}</p>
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
                    alt={t('chat.attachPhoto')}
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
                    <span>{t('chat.thinking')}</span>
                  </div>
                )}

                {m.role === 'assistant' && m.content && (
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-earth-200/70 pt-2 text-[10px] text-earth-700">
                    <span>
                      {m.mode === 'gemini_live'
                        ? t('chat.sourceGemini', { model: m.model || 'gemini-3.5-flash-lite' })
                        : m.mode === 'error'
                        ? t('chat.sourceError')
                        : t('chat.sourceLocal')}
                    </span>
                    <div className="flex items-center gap-2">
                      <SpeakButton text={m.content} size="xs" />
                      <button
                        type="button"
                        onClick={() => void handleCopy(m.id, m.content)}
                        className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-earth-200/60"
                      >
                        {copiedId === m.id ? (
                          <>
                            <Check className="h-3 w-3 text-agro-700" /> {t('chat.copied')}
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" /> {t('chat.copy')}
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
            <div ref={bottomRef} />
          </div>

          {attachedImage && (
            <div className="mb-2 flex items-center gap-2 rounded-xl border border-agro-200 bg-agro-50 p-2 text-xs">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={attachedImage.base64}
                alt={t('chat.attachPhoto')}
                className="h-10 w-10 rounded-lg object-cover"
              />
              <span className="flex-1 font-semibold text-agro-900">{t('chat.imageAttached')}</span>
              <button
                type="button"
                onClick={() => setAttachedImage(null)}
                className="p-1 text-earth-700 hover:text-red-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {voiceNotice && (
            <p className="mb-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              {voiceNotice}
            </p>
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
            <CameraCaptureModal
              open={cameraOpen}
              onClose={() => setCameraOpen(false)}
              onCapture={(file) => handleAttachImage(file)}
              onFallbackUpload={() => fileRef.current?.click()}
            />
            <button
              type="button"
              onClick={() => setCameraOpen(true)}
              title={t('camera.attachCamera')}
              aria-label={t('camera.attachCamera')}
              className="rounded-xl border border-agro-200 bg-agro-50 p-2.5 text-agro-800 hover:bg-agro-100"
            >
              <Camera className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              title={t('chat.attachPhoto')}
              className="rounded-xl border border-agro-200 bg-agro-50 p-2.5 text-agro-800 hover:bg-agro-100"
            >
              <ImagePlus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={toggleVoiceMic}
              title={listening ? t('voice.stop') : t('voice.speakQuestion')}
              aria-label={listening ? t('voice.listening') : t('voice.speakQuestion')}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-bold transition ${
                listening
                  ? 'border-red-500 bg-red-600 text-white animate-pulse'
                  : 'border-agro-300 bg-harvest-100 text-earth-900 hover:bg-harvest-200'
              }`}
            >
              {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              <span className="hidden sm:inline">
                {listening ? t('voice.listening') : t('voice.speakQuestion')}
              </span>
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
