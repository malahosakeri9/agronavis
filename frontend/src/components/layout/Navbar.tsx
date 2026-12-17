'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import {
  BookOpen,
  Camera,
  CloudSun,
  FileText,
  Home,
  Languages,
  LogIn,
  LogOut,
  Map,
  Sprout,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { SUPPORTED_LANGUAGES, SupportedLang } from '@/i18n/config';
import { useApp } from '@/components/providers/AppProviders';

const NAV_ITEMS = [
  { href: '/', key: 'nav.dashboard', icon: Home },
  { href: '/scan', key: 'nav.scan', icon: Camera },
  { href: '/farms', key: 'nav.farms', icon: Map },
  { href: '/advisory', key: 'nav.advisory', icon: Sprout },
  { href: '/chat', key: 'nav.chat', icon: CloudSun },
  { href: '/community', key: 'nav.community', icon: Users },
  { href: '/wiki', key: 'nav.wiki', icon: BookOpen },
  { href: '/about', key: 'nav.about', icon: FileText },
];

export function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const { language, setLanguage } = useApp();

  return (
    <div className="inline-flex items-center gap-1 rounded-xl border border-agro-200 bg-white px-2 py-1 shadow-sm">
      <Languages className="h-4 w-4 text-agro-700" aria-hidden="true" />
      <label htmlFor="lang-select" className="sr-only">
        Language
      </label>
      <select
        id="lang-select"
        aria-label="Language switcher"
        value={language}
        onChange={(e) => setLanguage(e.target.value as SupportedLang)}
        className="bg-transparent text-xs font-semibold text-agro-900 focus:outline-none cursor-pointer"
      >
        {SUPPORTED_LANGUAGES.map((lang) => (
          <option key={lang.code} value={lang.code}>
            {compact ? lang.code.toUpperCase() : lang.nativeLabel}
          </option>
        ))}
      </select>
    </div>
  );
}

export function Navbar() {
  const pathname = usePathname();
  const { t } = useTranslation();
  const { isOnline, simulateOffline, setSimulateOffline, sessionUser, signOut } = useApp();

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-agro-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3">
          <Link href="/" className="flex items-center gap-2.5 shrink-0">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-agro-700 text-white shadow-sm">
              <Sprout className="h-6 w-6" />
            </div>
            <div>
              <span className="block text-base font-extrabold tracking-tight text-agro-900">
                {t('brand.name')}
              </span>
              <span className="hidden sm:block text-[11px] font-medium text-agro-700">
                {t('brand.sdgTag')}
              </span>
            </div>
          </Link>

          <nav className="hidden lg:flex items-center gap-1" aria-label="Primary navigation">
            {NAV_ITEMS.map(({ href, key, icon: Icon }) => {
              const active = pathname === href;
              return (
                <Link
                  key={href}
                  href={href}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                    active
                      ? 'bg-agro-700 text-white shadow-sm'
                      : 'text-earth-800 hover:bg-agro-50 hover:text-agro-800'
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{t(key)}</span>
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSimulateOffline(!simulateOffline)}
              title={t('pwa.simulateOffline')}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition ${
                isOnline
                  ? 'border-agro-200 bg-agro-50 text-agro-800 hover:bg-agro-100'
                  : 'border-amber-300 bg-amber-100 text-amber-900'
              }`}
            >
              {isOnline ? (
                <Wifi className="h-3.5 w-3.5 text-agro-600" />
              ) : (
                <WifiOff className="h-3.5 w-3.5 text-amber-800" />
              )}
              <span className="hidden sm:inline">{isOnline ? 'Online' : 'Offline'}</span>
            </button>

            <LanguageSwitcher />

            {sessionUser ? (
              <button
                type="button"
                onClick={() => void signOut()}
                className="inline-flex items-center gap-1 rounded-xl border border-agro-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-agro-900 hover:bg-agro-50"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t('nav.logout')}</span>
              </button>
            ) : (
              <Link
                href="/login"
                className="inline-flex items-center gap-1 rounded-xl bg-agro-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-agro-800"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>{t('nav.login')}</span>
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Mobile bottom navigation bar for sunlit outdoor thumb usability */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-agro-200 bg-white/95 backdrop-blur lg:hidden"
      >
        <div className="grid grid-cols-5 gap-1 px-1 py-1.5">
          {[NAV_ITEMS[0], NAV_ITEMS[1], NAV_ITEMS[2], NAV_ITEMS[3], NAV_ITEMS[4]].map(
            ({ href, key, icon: Icon }) => {
              const active = pathname === href;
              return (
                <Link
                  key={href}
                  href={href}
                  className={`flex flex-col items-center justify-center rounded-lg py-1 text-[10px] font-semibold ${
                    active ? 'bg-agro-700 text-white' : 'text-earth-800'
                  }`}
                >
                  <Icon className="h-4 w-4 mb-0.5" />
                  <span className="truncate max-w-full px-1">{t(key)}</span>
                </Link>
              );
            }
          )}
        </div>
        <div className="flex items-center justify-around border-t border-agro-100 bg-agro-50/70 py-1 text-[10px] font-semibold text-agro-900">
          {[NAV_ITEMS[5], NAV_ITEMS[6], NAV_ITEMS[7]].map(({ href, key }) => (
            <Link
              key={href}
              href={href}
              className={`px-2 py-0.5 rounded ${pathname === href ? 'bg-agro-700 text-white' : ''}`}
            >
              {t(key)}
            </Link>
          ))}
        </div>
      </nav>
    </>
  );
}
