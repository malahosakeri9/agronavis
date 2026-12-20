'use client';

import React from 'react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, Download, RefreshCw, WifiOff, X } from 'lucide-react';
import { useApp } from '@/components/providers/AppProviders';

export function OfflineInstallBanner() {
  const { t } = useTranslation();
  const {
    isOnline,
    pendingScansCount,
    syncing,
    syncNotice,
    clearSyncNotice,
    syncPendingScans,
    installPrompt,
    triggerInstall,
    dismissInstall,
    installDismissed,
  } = useApp();

  if (
    isOnline &&
    pendingScansCount === 0 &&
    !syncNotice &&
    (!installPrompt || installDismissed)
  ) {
    return null;
  }

  return (
    <div className="border-b border-agro-200 bg-agro-50 px-4 py-2">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          {!isOnline && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 font-semibold text-amber-900 border border-amber-300">
              <WifiOff className="h-3.5 w-3.5" />
              {t('pwa.offline')}
            </span>
          )}
          {pendingScansCount > 0 && (
            <span className="inline-flex items-center gap-2 rounded-full bg-harvest-100 px-3 py-1 font-semibold text-earth-900 border border-harvest-300">
              <span>{t('pwa.pendingSync', { count: pendingScansCount })}</span>
              {isOnline && (
                <button
                  type="button"
                  disabled={syncing}
                  onClick={() => void syncPendingScans()}
                  className="inline-flex items-center gap-1 rounded-full bg-agro-700 px-2.5 py-0.5 text-white hover:bg-agro-800 disabled:opacity-60"
                >
                  <RefreshCw className={`h-3 w-3 ${syncing ? 'animate-spin' : ''}`} />
                  {syncing ? t('pwa.syncing') : t('pwa.syncNow')}
                </button>
              )}
            </span>
          )}
          {syncNotice && (
            <span
              className={`inline-flex items-center gap-2 rounded-full px-3 py-1 font-semibold border ${
                syncNotice.type === 'success'
                  ? 'bg-emerald-100 text-emerald-950 border-emerald-300'
                  : 'bg-amber-100 text-amber-950 border-amber-300'
              }`}
            >
              {syncNotice.type === 'success' && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />}
              <span>{syncNotice.text}</span>
              {syncNotice.type === 'auth' && (
                <Link href="/login" className="underline font-extrabold">
                  {t('nav.login')}
                </Link>
              )}
              <button
                type="button"
                onClick={clearSyncNotice}
                aria-label={t('pwa.dismiss')}
                className="p-0.5 opacity-70 hover:opacity-100"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          )}
        </div>

        {installPrompt && !installDismissed && (
          <div className="flex items-center gap-2 rounded-xl border border-agro-300 bg-white px-3 py-1.5 shadow-sm">
            <Download className="h-4 w-4 text-agro-700" />
            <div>
              <p className="font-bold text-agro-900">{t('pwa.installTitle')}</p>
              <p className="text-[11px] text-earth-700 hidden sm:block">{t('pwa.installBody')}</p>
            </div>
            <button
              type="button"
              onClick={() => void triggerInstall()}
              className="rounded-lg bg-agro-700 px-2.5 py-1 font-semibold text-white hover:bg-agro-800"
            >
              {t('pwa.installButton')}
            </button>
            <button
              type="button"
              onClick={dismissInstall}
              aria-label={t('pwa.dismiss')}
              className="p-1 text-earth-700 hover:text-earth-900"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
