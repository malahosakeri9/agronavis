'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Camera, RefreshCw, Upload, X } from 'lucide-react';

interface CameraCaptureModalProps {
  open: boolean;
  onClose: () => void;
  onCapture: (file: File) => void;
  onFallbackUpload?: () => void;
}

export function CameraCaptureModal({
  open,
  onClose,
  onCapture,
  onFallbackUpload,
}: CameraCaptureModalProps) {
  const { t } = useTranslation();
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [deviceIdx, setDeviceIdx] = useState<number>(0);
  const [ready, setReady] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setReady(false);
  }, []);

  const startCamera = useCallback(
    async (preferredFacing: 'environment' | 'user', specificDeviceId?: string) => {
      stopStream();
      setErrorMsg(null);

      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setErrorMsg(t('camera.unsupported'));
        return;
      }

      const tryConstraints = async (constraints: MediaStreamConstraints): Promise<MediaStream> =>
        navigator.mediaDevices.getUserMedia(constraints);

      try {
        let stream: MediaStream;
        if (specificDeviceId) {
          stream = await tryConstraints({
            video: {
              deviceId: { exact: specificDeviceId },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
            audio: false,
          });
        } else {
          try {
            stream = await tryConstraints({
              video: {
                facingMode: { ideal: preferredFacing },
                width: { ideal: 1280 },
                height: { ideal: 720 },
              },
              audio: false,
            });
          } catch {
            stream = await tryConstraints({ video: true, audio: false });
          }
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
        setReady(true);

        if (navigator.mediaDevices.enumerateDevices) {
          const allDevices = await navigator.mediaDevices.enumerateDevices();
          const videoInputs = allDevices.filter((d) => d.kind === 'videoinput');
          setDevices(videoInputs);
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : '';
        setErrorMsg(
          message
            ? `${t('camera.unavailable')} (${message})`
            : t('camera.unavailable')
        );
      }
    },
    [stopStream, t]
  );

  useEffect(() => {
    if (!open) {
      stopStream();
      return;
    }
    void startCamera(facingMode);
    return () => {
      stopStream();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  const handleSwitchCamera = () => {
    if (devices.length > 1) {
      const nextIdx = (deviceIdx + 1) % devices.length;
      setDeviceIdx(nextIdx);
      void startCamera(facingMode, devices[nextIdx]?.deviceId);
      return;
    }
    const nextFacing = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(nextFacing);
    void startCamera(nextFacing);
  };

  const handleCapture = () => {
    const video = videoRef.current;
    if (!video || !ready) return;

    const width = video.videoWidth || 1280;
    const height = video.videoHeight || 720;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, width, height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const captured = new File([blob], `crop_camera_${Date.now()}.jpg`, {
          type: 'image/jpeg',
        });
        stopStream();
        onCapture(captured);
        onClose();
      },
      'image/jpeg',
      0.92
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={t('camera.title')}
    >
      <div className="w-full max-w-lg overflow-hidden rounded-3xl bg-white shadow-2xl border border-agro-200">
        <div className="flex items-center justify-between border-b border-agro-100 bg-agro-900 px-5 py-3.5 text-white">
          <div className="flex items-center gap-2">
            <Camera className="h-5 w-5 text-harvest-300" />
            <h2 className="text-sm font-extrabold">{t('camera.title')}</h2>
          </div>
          <button
            type="button"
            onClick={() => {
              stopStream();
              onClose();
            }}
            aria-label={t('camera.close')}
            className="rounded-lg p-1 text-white/80 hover:bg-white/15 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-black">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="h-full w-full object-cover"
            />
            {!ready && !errorMsg && (
              <div className="absolute inset-0 flex items-center justify-center text-xs font-semibold text-white/90">
                {t('camera.starting')}
              </div>
            )}
            {ready && (
              <div className="pointer-events-none absolute inset-5 rounded-2xl border-2 border-dashed border-harvest-300/80" />
            )}
            {errorMsg && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-earth-900/95 p-5 text-center text-white">
                <p className="text-xs font-semibold leading-relaxed text-amber-200">
                  {errorMsg}
                </p>
                {onFallbackUpload && (
                  <button
                    type="button"
                    onClick={() => {
                      stopStream();
                      onClose();
                      onFallbackUpload();
                    }}
                    className="inline-flex items-center gap-2 rounded-xl bg-harvest-400 px-4 py-2 text-xs font-extrabold text-earth-900 hover:bg-harvest-300"
                  >
                    <Upload className="h-4 w-4" />
                    <span>{t('camera.uploadInstead')}</span>
                  </button>
                )}
              </div>
            )}
          </div>

          <p className="text-center text-xs text-earth-700">{t('camera.hint')}</p>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleSwitchCamera}
              className="inline-flex items-center gap-1.5 rounded-xl border border-agro-200 bg-agro-50 px-3.5 py-2.5 text-xs font-bold text-agro-900 hover:bg-agro-100"
            >
              <RefreshCw className="h-4 w-4 text-agro-700" />
              <span>{t('camera.switch')}</span>
            </button>

            <button
              type="button"
              disabled={!ready}
              onClick={handleCapture}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-agro-700 px-5 py-3 text-sm font-extrabold text-white shadow hover:bg-agro-800 disabled:opacity-50"
            >
              <Camera className="h-4 w-4" />
              <span>{t('camera.capture')}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
