'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Cpu,
  Download,
  History,
  Mic,
  ShieldAlert,
  Sparkles,
  Upload,
  Wifi,
  WifiOff,
  XCircle,
} from 'lucide-react';
import { useApp } from '@/components/providers/AppProviders';
import { apiFetch } from '@/lib/apiClient';
import { runOfflineOnnxDiagnosis } from '@/lib/onnxInference';
import { offlineStorage, QueuedScan } from '@/lib/offlineStorage';
import { SpeakButton } from '@/components/common/SpeakButton';
import { CameraCaptureModal } from '@/components/common/CameraCaptureModal';
import {
  localizeCrop,
  localizeDisease,
  localizePathogen,
  localizeSeverity,
} from '@/lib/i18nHelpers';

const TRAINED_SAMPLES = [
  { file: 'Tomato___Early_blight.jpg', crop: 'Tomato', disease: 'Early Blight' },
  { file: 'Tomato___Healthy.jpg', crop: 'Tomato', disease: 'Healthy' },
  { file: 'Rice___Leaf_blast.jpg', crop: 'Rice (Paddy)', disease: 'Rice Leaf Blast' },
  { file: 'Wheat___Loose_smut.jpg', crop: 'Wheat', disease: 'Loose Smut' },
  { file: 'Potato___Late_blight.jpg', crop: 'Potato', disease: 'Late Blight' },
  { file: 'Banana___Panama_wilt.jpg', crop: 'Banana', disease: 'Panama Wilt (Fusarium)' },
  { file: 'Mango___Anthracnose.jpg', crop: 'Mango', disease: 'Anthracnose' },
  { file: 'Cotton___Cotton_leaf_curl_virus.jpg', crop: 'Cotton', disease: 'Cotton Leaf Curl Virus' },
  { file: 'Corn___Fall_armyworm_damage.jpg', crop: 'Corn (Maize)', disease: 'Fall Armyworm Foliar Damage' },
  { file: 'Citrus___Canker.jpg', crop: 'Citrus', disease: 'Citrus Canker' },
  { file: 'Apple___Black_rot.jpg', crop: 'Apple', disease: 'Black Rot' },
  { file: 'Sugarcane___Red_rot.jpg', crop: 'Sugarcane', disease: 'Red Rot' },
];

interface DiagnosisResponse {
  status: 'diagnosed' | 'rejected';
  error_code?: string;
  message: string;
  detail?: string;
  inference_mode: 'online' | 'offline_onnx';
  clip_check?: {
    method: string;
    plant_score: number;
    non_plant_max_score: number;
    non_plant_total_score?: number;
    rejected: boolean;
  };
  preprocessing?: {
    target_size: number[];
    mean: number[];
    std: number[];
    tensor_shape: number[];
  };
  prediction?: {
    class_index: number;
    class_key: string;
    crop_name: string;
    disease_name: string;
    is_healthy: boolean;
    severity: string;
    pathogen_type: string;
    confidence: number;
    low_confidence_warning: boolean;
    confidence_notice: string;
    top_predictions: {
      class_key: string;
      crop_name: string;
      disease_name: string;
      confidence: number;
    }[];
  };
  advisory?: {
    symptoms: string;
    treatment: string;
    prevention: string;
    organic_remedy: string;
    chemical_remedy: string;
    disclaimer: string;
  };
}

export default function CropScanPage() {
  const { t } = useTranslation();
  const { isOnline, language, sessionUser, scanSyncVersion, refreshPendingCount } = useApp();
  const ownerScope = sessionUser?.userId || 'guest';

  const fileInputRef = useRef<HTMLInputElement>(null);

  const [cameraOpen, setCameraOpen] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<DiagnosisResponse | null>(null);
  const [history, setHistory] = useState<QueuedScan[]>([]);

  useEffect(() => {
    let active = true;
    void offlineStorage.getScanHistory(ownerScope).then((localRows) => {
      if (active) setHistory(localRows);
    });
    if (isOnline && sessionUser?.accessToken) {
      void apiFetch<{ items: QueuedScan[] }>('/api/scans')
        .then((res) => {
          if (!active || !Array.isArray(res.items)) return;
          setHistory((prev) => {
            const seen = new Set(res.items.map((x) => x.client_scan_id));
            return [...res.items, ...prev.filter((x) => !seen.has(x.client_scan_id))].slice(0, 100);
          });
        })
        .catch(() => undefined);
    }
    return () => {
      active = false;
    };
  }, [ownerScope, isOnline, sessionUser?.accessToken, scanSyncVersion]);

  const handleSelectFile = (file?: File | null) => {
    if (!file) return;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setResult(null);
    setErrorMsg(null);
  };

  const runDiagnosisForFile = async (targetFile: File) => {
    setLoading(true);
    setErrorMsg(null);

    try {
      let diagnosis: DiagnosisResponse;

      if (isOnline) {
        try {
          const form = new FormData();
          form.append('file', targetFile);
          diagnosis = await apiFetch<DiagnosisResponse>('/api/diagnose', {
            method: 'POST',
            body: form,
          });
        } catch {
          // Graceful automatic fallback to browser ONNX Runtime Web if backend unreachable
          diagnosis = await runOfflineOnnxDiagnosis(targetFile);
        }
      } else {
        diagnosis = await runOfflineOnnxDiagnosis(targetFile);
      }

      setResult(diagnosis);

      if (diagnosis.status === 'diagnosed' && diagnosis.prediction && diagnosis.advisory) {
        const syncedCloud = Boolean(diagnosis.inference_mode === 'online' && sessionUser?.accessToken);
        const record: QueuedScan = {
          client_scan_id: `scan-${Date.now()}`,
          owner_id: ownerScope,
          crop_name: diagnosis.prediction.crop_name,
          disease_name: diagnosis.prediction.disease_name,
          class_key: diagnosis.prediction.class_key,
          confidence: diagnosis.prediction.confidence,
          low_confidence_warning: diagnosis.prediction.low_confidence_warning,
          inference_mode: diagnosis.inference_mode,
          clip_plant_score: diagnosis.clip_check?.plant_score,
          treatment_summary: diagnosis.advisory.treatment,
          created_at: new Date().toISOString(),
          synced: syncedCloud,
        };
        await offlineStorage.addScanToHistory(record, ownerScope);
        if (!syncedCloud && (diagnosis.inference_mode === 'offline_onnx' || !isOnline)) {
          await offlineStorage.queuePendingScan(record, ownerScope);
          await refreshPendingCount(ownerScope);
        }
        const updated = await offlineStorage.getScanHistory(ownerScope);
        setHistory(updated);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('scan.previewPlaceholder'));
    } finally {
      setLoading(false);
    }
  };

  const handleDiagnose = async () => {
    if (!selectedFile) return;
    await runDiagnosisForFile(selectedFile);
  };

  const handleTestSample = async (sampleFile: string) => {
    setErrorMsg(null);
    try {
      const resp = await fetch(`/samples/${sampleFile}`);
      if (!resp.ok) throw new Error(`Sample image not found (${resp.status})`);
      const blob = await resp.blob();
      const file = new File([blob], sampleFile, { type: 'image/jpeg' });
      handleSelectFile(file);
      await runDiagnosisForFile(file);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('scan.previewPlaceholder'));
    }
  };

  const stages = [
    { key: 'stage1', done: Boolean(selectedFile) },
    { key: 'stage2', done: Boolean(selectedFile) },
    { key: 'stage3', done: Boolean(result) },
    { key: 'stage4', done: result?.status === 'diagnosed' },
    { key: 'stage5', done: result?.status === 'diagnosed' },
    { key: 'stage6', done: result?.status === 'diagnosed' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-agro-900">{t('scan.title')}</h1>
          <p className="text-sm text-earth-700">{t('scan.subtitle')}</p>
        </div>
        <span
          className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-bold border ${
            isOnline
              ? 'bg-agro-100 text-agro-900 border-agro-300'
              : 'bg-amber-100 text-amber-900 border-amber-300'
          }`}
        >
          {isOnline ? <Wifi className="h-4 w-4" /> : <WifiOff className="h-4 w-4" />}
          {isOnline ? t('scan.modeOnline') : t('scan.modeOffline')}
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Capture + 6-Stage Checklist */}
        <div className="lg:col-span-5 space-y-5">
          <div className="rounded-3xl border border-agro-200 bg-white p-5 shadow-sm space-y-4">
            <h2 className="text-base font-bold text-agro-900">{t('scan.captureTitle')}</h2>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => handleSelectFile(e.target.files?.[0])}
            />

            <CameraCaptureModal
              open={cameraOpen}
              onClose={() => setCameraOpen(false)}
              onCapture={(file) => handleSelectFile(file)}
              onFallbackUpload={() => fileInputRef.current?.click()}
            />

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setCameraOpen(true)}
                className="flex items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-agro-300 bg-agro-50 py-3.5 px-3 text-xs font-bold text-agro-900 hover:bg-agro-100 transition"
              >
                <Camera className="h-4 w-4 text-agro-700" />
                <span>{t('scan.cameraBtn')}</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-agro-300 bg-agro-50 py-3.5 px-3 text-xs font-bold text-agro-900 hover:bg-agro-100 transition"
              >
                <Upload className="h-4 w-4 text-agro-700" />
                <span>{t('scan.uploadBtn')}</span>
              </button>
            </div>

            {previewUrl ? (
              <div className="overflow-hidden rounded-2xl border border-agro-200 bg-black/5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={previewUrl}
                  alt={t('scan.captureTitle')}
                  className="max-h-64 w-full object-contain"
                />
              </div>
            ) : (
              <div className="flex h-44 items-center justify-center rounded-2xl bg-earth-50 border border-earth-200 text-xs text-earth-700 px-6 text-center">
                {t('scan.previewPlaceholder')}
              </div>
            )}

            <button
              type="button"
              disabled={!selectedFile || loading}
              onClick={() => void handleDiagnose()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-agro-700 py-3.5 text-sm font-bold text-white shadow hover:bg-agro-800 disabled:opacity-50 transition"
            >
              <Sparkles className="h-4 w-4" />
              <span>{loading ? t('scan.analyzing') : t('scan.analyzeBtn')}</span>
            </button>

            {errorMsg && (
              <p className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs font-semibold text-red-800">
                {errorMsg}
              </p>
            )}
          </div>

          <div className="rounded-3xl border border-agro-200 bg-white p-5 shadow-sm space-y-3">
            <h3 className="flex items-center gap-2 text-sm font-bold text-agro-900">
              <Cpu className="h-4 w-4 text-agro-700" />
              {t('scan.stagesTitle')}
            </h3>
            <ul className="space-y-2 text-xs">
              {stages.map((st) => {
                const rejectedStage3 = st.key === 'stage3' && result?.status === 'rejected';
                return (
                  <li
                    key={st.key}
                    className={`flex items-center justify-between rounded-xl px-3 py-2 border ${
                      rejectedStage3
                        ? 'bg-red-50 border-red-200 text-red-900'
                        : st.done
                        ? 'bg-agro-50 border-agro-200 text-agro-900'
                        : 'bg-earth-50 border-earth-100 text-earth-700'
                    }`}
                  >
                    <span className="font-semibold">{t(`scan.${st.key}`)}</span>
                    {rejectedStage3 ? (
                      <XCircle className="h-4 w-4 text-red-600" />
                    ) : st.done ? (
                      <CheckCircle2 className="h-4 w-4 text-agro-700" />
                    ) : (
                      <span className="h-2.5 w-2.5 rounded-full bg-earth-200" />
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>

        {/* Right: Results + Recent History */}
        <div className="lg:col-span-7 space-y-5">
          {result?.status === 'rejected' && (
            <div className="rounded-3xl border-2 border-red-300 bg-red-50 p-6 shadow-sm space-y-3">
              <div className="flex items-center justify-between gap-2 text-red-900">
                <div className="flex items-center gap-3">
                  <ShieldAlert className="h-7 w-7 text-red-600 shrink-0" />
                  <div>
                    <h2 className="text-lg font-extrabold">{t('scan.noCropFound')}</h2>
                    <p className="text-xs font-semibold text-red-700">
                      {t('scan.stage3Score', {
                        score: (
                          Math.max(
                            result.clip_check?.non_plant_max_score ?? 0.9,
                            result.clip_check?.non_plant_total_score ?? 0
                          ) * 100
                        ).toFixed(1),
                      })}{' '}
                      (
                      {result.clip_check?.method === 'clip_vit_b32'
                        ? t('scan.clipMethod')
                        : t('scan.offlineMethod')}
                      )
                    </p>
                  </div>
                </div>
                <SpeakButton
                  text={`${t('scan.noCropFound')}. ${t('scan.noCropDetail')}`}
                  label={t('voice.listen')}
                />
              </div>
              <p className="text-sm text-red-900">{result.detail || t('scan.noCropDetail')}</p>
            </div>
          )}

          {result?.status === 'diagnosed' && result.prediction && result.advisory && (
            <div className="rounded-3xl border border-agro-200 bg-white p-6 shadow-sm space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-agro-100 pb-4">
                <div>
                  <span className="inline-block rounded-full bg-agro-100 px-3 py-1 text-xs font-bold text-agro-900">
                    {localizeCrop(result.prediction.crop_name, t)} •{' '}
                    {localizePathogen(result.prediction.pathogen_type, t)}
                  </span>
                  <h2 className="mt-2 text-2xl font-extrabold text-agro-900">
                    {localizeDisease(result.prediction.disease_name, t)}
                  </h2>
                  <p className="text-xs text-earth-700">
                    {t('scan.modeLabel')}:{' '}
                    {result.inference_mode === 'online' ? t('scan.cloudAi') : t('scan.offlineWasm')}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs font-bold uppercase text-earth-700">{t('common.confidence')}</p>
                  <p className="text-3xl font-extrabold text-agro-800">
                    {(result.prediction.confidence * 100).toFixed(1)}%
                  </p>
                  <span className="inline-block rounded-md bg-earth-100 px-2 py-0.5 text-[11px] font-bold text-earth-800">
                    {t('common.severity')}: {localizeSeverity(result.prediction.severity, t)}
                  </span>
                </div>
              </div>

              {result.prediction.low_confidence_warning && (
                <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 flex items-start gap-3">
                  <AlertTriangle className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
                  <div className="text-xs space-y-1 text-amber-950">
                    <p className="font-extrabold">{t('scan.lowConfidenceTitle')}</p>
                    <p>
                      {language === 'en'
                        ? result.prediction.confidence_notice || t('scan.lowConfidenceBody')
                        : t('scan.lowConfidenceBody')}
                    </p>
                  </div>
                </div>
              )}

              {result.inference_mode === 'offline_onnx' && (
                <p className="rounded-xl bg-agro-50 border border-agro-200 px-3 py-2 text-xs font-semibold text-agro-900">
                  {t('scan.queuedOffline')}
                </p>
              )}

              {(() => {
                const pathogenKey = result.prediction.is_healthy
                  ? 'None'
                  : result.prediction.pathogen_type || 'Fungal';
                const symptomsText =
                  language === 'en'
                    ? result.advisory.symptoms
                    : t(`pathogenAdvice.${pathogenKey}.symptoms`, {
                        defaultValue: result.advisory.symptoms,
                      });
                const treatmentText =
                  language === 'en'
                    ? result.advisory.treatment
                    : t(`pathogenAdvice.${pathogenKey}.treatment`, {
                        defaultValue: result.advisory.treatment,
                      });
                const organicText =
                  language === 'en'
                    ? result.advisory.organic_remedy
                    : t(`pathogenAdvice.${pathogenKey}.organic`, {
                        defaultValue: result.advisory.organic_remedy,
                      });
                const chemicalText =
                  language === 'en'
                    ? result.advisory.chemical_remedy
                    : t(`pathogenAdvice.${pathogenKey}.chemical`, {
                        defaultValue: result.advisory.chemical_remedy,
                      });
                const preventionText =
                  language === 'en'
                    ? result.advisory.prevention
                    : t(`pathogenAdvice.${pathogenKey}.prevention`, {
                        defaultValue: result.advisory.prevention,
                      });

                return (
                  <>
                    <div
                      className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3.5 ${
                        result.prediction.is_healthy
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                          : 'border-amber-300 bg-amber-50 text-amber-950'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 text-sm font-extrabold">
                        <span
                          className={`h-3.5 w-3.5 rounded-full shrink-0 ${
                            result.prediction.is_healthy ? 'bg-emerald-600' : 'bg-red-600'
                          }`}
                        />
                        <span>
                          {result.prediction.is_healthy
                            ? t('voice.healthSafe')
                            : t('voice.healthAction')}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <SpeakButton
                          text={`${localizeCrop(result.prediction.crop_name, t)}. ${localizeDisease(
                            result.prediction.disease_name,
                            t
                          )}. ${t('scan.symptoms')}: ${symptomsText}. ${t('scan.treatment')}: ${treatmentText}. ${t(
                            'scan.organic'
                          )}: ${organicText}`}
                          label={t('voice.listenAdvice')}
                          size="md"
                        />
                        <Link
                          href="/chat"
                          className="inline-flex items-center gap-1.5 rounded-2xl bg-agro-700 px-3.5 py-2.5 text-xs font-bold text-white hover:bg-agro-800 shadow-sm"
                        >
                          <Mic className="h-4 w-4" />
                          <span>{t('voice.askAiHelp')}</span>
                        </Link>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                      <div className="rounded-2xl bg-agro-50 p-4 space-y-1">
                        <p className="font-extrabold text-agro-900">{t('scan.symptoms')}</p>
                        <p className="text-earth-800 leading-relaxed">{symptomsText}</p>
                      </div>
                      <div className="rounded-2xl bg-agro-50 p-4 space-y-1">
                        <p className="font-extrabold text-agro-900">{t('scan.treatment')}</p>
                        <p className="text-earth-800 leading-relaxed">{treatmentText}</p>
                      </div>
                      <div className="rounded-2xl bg-earth-50 p-4 space-y-1">
                        <p className="font-extrabold text-agro-900">{t('scan.organic')}</p>
                        <p className="text-earth-800 leading-relaxed">{organicText}</p>
                      </div>
                      <div className="rounded-2xl bg-earth-50 p-4 space-y-1">
                        <p className="font-extrabold text-agro-900">{t('scan.chemical')}</p>
                        <p className="text-earth-800 leading-relaxed">{chemicalText}</p>
                      </div>
                    </div>

                    <div className="rounded-2xl border border-agro-100 bg-agro-50/50 p-4 text-xs space-y-2">
                      <p className="font-bold text-agro-900">{t('scan.prevention')}</p>
                      <p className="text-earth-800">{preventionText}</p>
                    </div>
                  </>
                );
              })()}

              <div className="space-y-2">
                <p className="text-xs font-bold text-earth-800">{t('scan.top3')}</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {result.prediction.top_predictions.map((tp) => (
                    <div
                      key={tp.class_key}
                      className="rounded-xl border border-agro-200 bg-agro-50 px-3 py-2 text-xs"
                    >
                      <p className="font-bold text-agro-900 truncate">
                        {localizeCrop(tp.crop_name, t)}
                      </p>
                      <p className="text-earth-700 truncate">
                        {localizeDisease(tp.disease_name, t)}
                      </p>
                      <p className="font-extrabold text-agro-700 mt-0.5">
                        {(tp.confidence * 100).toFixed(1)}%
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Curated Verified Sample Images for Testing */}
          <div className="rounded-3xl border border-agro-200 bg-white p-5 shadow-sm space-y-3">
            <div>
              <h3 className="text-sm font-bold text-agro-900">{t('camera.samplesTitle')}</h3>
              <p className="text-xs text-earth-700">{t('camera.samplesSubtitle')}</p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
              {TRAINED_SAMPLES.map((s) => (
                <div
                  key={s.file}
                  className="group relative overflow-hidden rounded-2xl border border-agro-200 bg-agro-50 hover:border-agro-500 transition"
                >
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void handleTestSample(s.file)}
                    className="w-full text-left disabled:opacity-60"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={`/samples/${s.file}`}
                      alt={`${s.crop} — ${s.disease}`}
                      className="h-20 w-full object-cover"
                    />
                    <div className="p-2">
                      <p className="truncate text-[11px] font-extrabold text-agro-900">
                        {localizeCrop(s.crop, t)}
                      </p>
                      <p className="truncate text-[10px] text-earth-700">
                        {localizeDisease(s.disease, t)}
                      </p>
                    </div>
                  </button>
                  <a
                    href={`/samples/${s.file}`}
                    download={s.file}
                    title={t('camera.sampleDownload')}
                    className="absolute top-1.5 right-1.5 rounded-lg bg-white/90 p-1 text-agro-900 shadow hover:bg-white"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </a>
                </div>
              ))}
            </div>
          </div>

          {/* Offline/Local Scan History */}
          <div className="rounded-3xl border border-agro-200 bg-white p-5 shadow-sm space-y-3">
            <h3 className="flex items-center gap-2 text-sm font-bold text-agro-900">
              <History className="h-4 w-4 text-agro-700" />
              {t('scan.historyTitle')}
            </h3>
            {history.length === 0 ? (
              <p className="text-xs text-earth-700">{t('scan.noHistory')}</p>
            ) : (
              <div className="space-y-2">
                {history.slice(0, 6).map((item) => (
                  <div
                    key={item.client_scan_id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-earth-50 px-3 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-bold text-agro-900">
                        {localizeCrop(item.crop_name, t)} — {localizeDisease(item.disease_name, t)}
                      </p>
                      <p className="text-[11px] text-earth-700">
                        {new Date(item.created_at).toLocaleString()} •{' '}
                        {item.inference_mode === 'online'
                          ? t('scan.cloudAi')
                          : t('scan.offlineWasm')}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-white px-2.5 py-0.5 font-bold text-agro-800 border border-agro-200">
                        {(item.confidence * 100).toFixed(1)}%
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          item.synced ? 'bg-agro-100 text-agro-800' : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        {item.synced ? t('scan.synced') : t('scan.queued')}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
