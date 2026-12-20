'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { I18nextProvider } from 'react-i18next';
import i18n, { SupportedLang } from '@/i18n/config';
import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase';
import { CachedUserSession, offlineStorage } from '@/lib/offlineStorage';
import { API_BASE_URL, apiFetch } from '@/lib/apiClient';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export interface SyncNotice {
  type: 'success' | 'error' | 'auth';
  text: string;
}

interface AppContextValue {
  language: SupportedLang;
  setLanguage: (lang: SupportedLang) => void;
  isOnline: boolean;
  simulateOffline: boolean;
  setSimulateOffline: (val: boolean) => void;
  sessionUser: CachedUserSession | null;
  setSessionUser: (user: CachedUserSession | null) => void;
  signOut: () => Promise<void>;
  pendingScansCount: number;
  syncing: boolean;
  syncNotice: SyncNotice | null;
  clearSyncNotice: () => void;
  scanSyncVersion: number;
  refreshPendingCount: (scopeOverride?: string) => Promise<void>;
  syncPendingScans: () => Promise<number>;
  installPrompt: BeforeInstallPromptEvent | null;
  triggerInstall: () => Promise<void>;
  dismissInstall: () => void;
  installDismissed: boolean;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<SupportedLang>('en');
  const [browserOnline, setBrowserOnline] = useState(true);
  const [simulateOffline, setSimulateOffline] = useState(false);
  const [sessionUser, setSessionUser] = useState<CachedUserSession | null>(null);
  const [pendingScansCount, setPendingScansCount] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [syncNotice, setSyncNotice] = useState<SyncNotice | null>(null);
  const [scanSyncVersion, setScanSyncVersion] = useState(0);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installDismissed, setInstallDismissed] = useState(false);

  const isOnline = browserOnline && !simulateOffline;
  const activeScope = sessionUser?.userId || 'guest';

  const clearSyncNotice = useCallback(() => setSyncNotice(null), []);

  const setLanguage = useCallback((lang: SupportedLang) => {
    setLanguageState(lang);
    void i18n.changeLanguage(lang);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('agronavis_lang', lang);
    }
  }, []);

  const refreshPendingCount = useCallback(
    async (scopeOverride?: string) => {
      const targetScope = scopeOverride ?? activeScope;
      const pending = await offlineStorage.getPendingScans(targetScope);
      setPendingScansCount(pending.length);
    },
    [activeScope]
  );

  const syncPendingScans = useCallback(async () => {
    setSyncNotice(null);
    if (!isOnline) {
      setSyncNotice({ type: 'error', text: i18n.t('pwa.offline', { lng: language }) });
      return 0;
    }
    const pending = await offlineStorage.getPendingScans(activeScope);
    if (!pending.length) {
      setPendingScansCount(0);
      return 0;
    }

    setSyncing(true);
    try {
      if (sessionUser?.accessToken) {
        await apiFetch('/api/scans/sync', {
          method: 'POST',
          body: JSON.stringify(pending),
        });
      } else if (!isSupabaseConfigured) {
        // Local mode (Supabase not configured): verify API reachability, then sync within user's private local store
        const healthResp = await fetch(`${API_BASE_URL}/health`, { cache: 'no-store' });
        if (!healthResp.ok) {
          throw new Error(`Health check failed (${healthResp.status})`);
        }
      } else {
        setSyncNotice({
          type: 'auth',
          text: i18n.t('pwa.syncSignInRequired', { lng: language }),
        });
        return 0;
      }

      await offlineStorage.markScansSynced(
        pending.map((p) => p.client_scan_id),
        activeScope
      );
      await offlineStorage.clearPendingScans(activeScope);
      setPendingScansCount(0);
      setScanSyncVersion((v) => v + 1);
      setSyncNotice({
        type: 'success',
        text: i18n.t('pwa.syncSuccess', { lng: language, count: pending.length }),
      });
      return pending.length;
    } catch {
      setSyncNotice({
        type: 'error',
        text: i18n.t('pwa.syncFailed', { lng: language }),
      });
      return 0;
    } finally {
      setSyncing(false);
    }
  }, [isOnline, activeScope, sessionUser?.accessToken, language]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.lang = language;
    const localizedTitle = i18n.t('brand.pageTitle', { lng: language });
    if (localizedTitle && localizedTitle !== 'brand.pageTitle') {
      document.title = localizedTitle;
    }
  }, [language]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const savedLang = window.localStorage.getItem('agronavis_lang') as SupportedLang | null;
    if (savedLang && ['en', 'hi', 'bn', 'kn', 'te', 'ta', 'ml'].includes(savedLang)) {
      setLanguageState(savedLang);
      void i18n.changeLanguage(savedLang);
    }

    setBrowserOnline(window.navigator.onLine);
    const onOnline = () => setBrowserOnline(true);
    const onOffline = () => setBrowserOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);

    // Load cached offline session first, then refresh from Supabase if available
    void offlineStorage.getCachedSession().then((cached) => {
      if (cached) setSessionUser(cached);
    });
    void refreshPendingCount();

    const sb = getSupabaseClient();
    if (sb) {
      void sb.auth.getSession().then(({ data }) => {
        if (data.session?.user) {
          const userObj: CachedUserSession = {
            userId: data.session.user.id,
            email: data.session.user.email || '',
            fullName: (data.session.user.user_metadata?.full_name as string) || '',
            accessToken: data.session.access_token,
            cachedAt: new Date().toISOString(),
          };
          setSessionUser(userObj);
          void offlineStorage.setCachedSession(userObj);
        }
      });
    }

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
    };
  }, [refreshPendingCount]);

  useEffect(() => {
    void refreshPendingCount(activeScope);
  }, [activeScope, refreshPendingCount]);

  useEffect(() => {
    if (isOnline && pendingScansCount > 0 && sessionUser?.accessToken) {
      void syncPendingScans();
    }
  }, [isOnline, pendingScansCount, sessionUser, syncPendingScans]);

  const signOut = useCallback(async () => {
    const sb = getSupabaseClient();
    if (sb) {
      await sb.auth.signOut().catch(() => undefined);
    }
    await offlineStorage.setCachedSession(null);
    setSessionUser(null);
    setSyncNotice(null);
    await refreshPendingCount('guest');
  }, [refreshPendingCount]);

  const triggerInstall = useCallback(async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice.catch(() => undefined);
    setInstallPrompt(null);
  }, [installPrompt]);

  const dismissInstall = useCallback(() => {
    setInstallDismissed(true);
  }, []);

  return (
    <I18nextProvider i18n={i18n}>
      <AppContext.Provider
        value={{
          language,
          setLanguage,
          isOnline,
          simulateOffline,
          setSimulateOffline,
          sessionUser,
          setSessionUser,
          signOut,
          pendingScansCount,
          syncing,
          syncNotice,
          clearSyncNotice,
          scanSyncVersion,
          refreshPendingCount,
          syncPendingScans,
          installPrompt,
          triggerInstall,
          dismissInstall,
          installDismissed,
        }}
      >
        {children}
      </AppContext.Provider>
    </I18nextProvider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProviders');
  }
  return ctx;
}
