'use client';

import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Volume2, VolumeX } from 'lucide-react';
import { useApp } from '@/components/providers/AppProviders';
import { speakText, stopSpeech } from '@/lib/speech';

export function SpeakButton({
  text,
  label,
  size = 'sm',
  className = '',
}: {
  text: string;
  label?: string;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}) {
  const { t } = useTranslation();
  const { language } = useApp();
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    return () => {
      stopSpeech();
    };
  }, [language]);

  const handleToggle = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (speaking) {
      stopSpeech();
      setSpeaking(false);
      return;
    }
    const started = speakText(
      text,
      language,
      () => setSpeaking(true),
      () => setSpeaking(false)
    );
    if (!started) setSpeaking(false);
  };

  const sizeStyles =
    size === 'md'
      ? 'px-4 py-2.5 text-xs gap-2 rounded-2xl'
      : size === 'xs'
        ? 'px-2.5 py-1 text-[11px] gap-1 rounded-xl'
        : 'px-3 py-1.5 text-xs gap-1.5 rounded-xl';

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-label={speaking ? t('voice.stop') : label || t('voice.listen')}
      className={`inline-flex items-center justify-center font-bold border transition shadow-sm ${
        speaking
          ? 'bg-harvest-500 text-earth-900 border-harvest-600'
          : 'bg-white text-agro-900 border-agro-300 hover:bg-agro-50'
      } ${sizeStyles} ${className}`}
    >
      {speaking ? (
        <VolumeX className={size === 'md' ? 'h-4 w-4 shrink-0' : 'h-3.5 w-3.5 shrink-0'} />
      ) : (
        <Volume2 className={size === 'md' ? 'h-4 w-4 shrink-0' : 'h-3.5 w-3.5 shrink-0'} />
      )}
      <span>{speaking ? t('voice.stop') : label || t('voice.listen')}</span>
    </button>
  );
}
