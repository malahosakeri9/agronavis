'use client';

import React from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle } from 'lucide-react';

export function DisclaimerBanner({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation();

  return (
    <aside
      aria-label={t('disclaimers.title')}
      className="rounded-2xl border border-harvest-300 bg-harvest-50 p-4 text-earth-900 shadow-sm"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-harvest-700" />
        <div className="space-y-1.5 text-xs leading-relaxed">
          <p className="font-bold text-earth-900">{t('disclaimers.title')}</p>
          <p>{t('disclaimers.aid')}</p>
          {!compact && (
            <ul className="list-disc pl-4 space-y-1 text-earth-700">
              <li>{t('disclaimers.soil')}</li>
              <li>{t('disclaimers.yield')}</li>
              <li>{t('disclaimers.aiScope')}</li>
            </ul>
          )}
        </div>
      </div>
    </aside>
  );
}
