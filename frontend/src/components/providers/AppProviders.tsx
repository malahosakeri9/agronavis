'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { I18nextProvider } from 'react-i18next';
import i18n, { SupportedLang } from '@/i18n/config';
import { getSupabaseClient } from '@/lib/supabase';
import { CachedUserSession, offlineStorage } from '@/lib/offlineStorage';
import { apiFetch } from '@/lib/apiClient';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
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
  refreshPendingCount: () => Promise<void>;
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
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installDismissed, setInstallDismissed] = useState(false);

  const isOnline = browserOnline && !simulateOffline;

  const setLanguage = useCallback((lang: SupportedLang) => {
    setLanguageState(lang);
    void i18n.changeLanguage(lang);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('agronavis_lang', lang);
    }
  }, []);

  const refreshPendingCount = useCallback(async () => {
    const pending = await offlineStorage.getPendingScans();
    setPendingScansCount(pending.length);
  }, []);

  const syncPendingScans = useCallback(async () => {
    if (!isOnline) return 0;
    const pending = await offlineStorage.getPendingScans();
    if (!pending.length) return 0;
    try {
      await apiFetch('/api/scans/sync', {
        method: 'POST',
        body: JSON.stringify(pending),
      });
      await offlineStorage.clearPendingScans();
      setPendingScansCount(0);
      return pending.length;
    } catch {
      return 0;
    }
  }, [isOnline]);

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
  }, []);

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
