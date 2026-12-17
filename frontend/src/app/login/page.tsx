'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { Lock, Mail, Shield, UserCheck } from 'lucide-react';
import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase';
import { offlineStorage } from '@/lib/offlineStorage';
import { useApp } from '@/components/providers/AppProviders';

export default function LoginPage() {
  const { t } = useTranslation();
  const router = useRouter();
  const { sessionUser, setSessionUser } = useApp();

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [stateName, setStateName] = useState('Karnataka');
  const [district, setDistrict] = useState('Davanagere');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    setLoading(true);

    try {
      const sb = getSupabaseClient();
      if (!sb) {
        // Local offline profile fallback when Supabase keys aren't set yet
        const localSession = {
          userId: 'local-farmer-profile',
          email,
          fullName: fullName || email.split('@')[0],
          cachedAt: new Date().toISOString(),
        };
        await offlineStorage.setCachedSession(localSession);
        setSessionUser(localSession);
        setStatusMsg('Local offline farmer session cached in IndexedDB.');
        router.push('/');
        return;
      }

      if (mode === 'signup') {
        const { data, error } = await sb.auth.signUp({
          email,
          password,
          options: {
            data: {
              full_name: fullName,
              state: stateName,
              district,
            },
          },
        });
        if (error) throw error;
        if (data.session?.user) {
          const cached = {
            userId: data.session.user.id,
            email: data.session.user.email || email,
            fullName,
            accessToken: data.session.access_token,
            cachedAt: new Date().toISOString(),
          };
          await offlineStorage.setCachedSession(cached);
          setSessionUser(cached);
          router.push('/');
        } else {
          setStatusMsg('Account created! Please check your email inbox to confirm your signup.');
        }
      } else {
        const { data, error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw error;
        if (data.session?.user) {
          const cached = {
            userId: data.session.user.id,
            email: data.session.user.email || email,
            fullName: (data.session.user.user_metadata?.full_name as string) || '',
            accessToken: data.session.access_token,
            cachedAt: new Date().toISOString(),
          };
          await offlineStorage.setCachedSession(cached);
          setSessionUser(cached);
          router.push('/');
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-md space-y-5">
      <div className="rounded-3xl border border-agro-200 bg-white p-6 shadow-sm space-y-5">
        <div className="space-y-1">
          <h1 className="text-xl font-extrabold text-agro-900">{t('auth.title')}</h1>
          <p className="text-xs text-earth-700">{t('auth.subtitle')}</p>
        </div>

        {!isSupabaseConfigured && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            Supabase environment variables are not configured yet (`NEXT_PUBLIC_SUPABASE_URL`).
            Sign-in caches an offline farmer profile locally so all PWA screens work cleanly.
          </div>
        )}

        {sessionUser && (
          <div className="flex items-center gap-2 rounded-xl border border-agro-200 bg-agro-50 p-3 text-xs font-semibold text-agro-900">
            <UserCheck className="h-4 w-4 text-agro-700" />
            <span>Signed in as {sessionUser.fullName || sessionUser.email}</span>
          </div>
        )}

        <div className="grid grid-cols-2 rounded-xl bg-agro-50 p-1 text-xs font-bold">
          <button
            type="button"
            onClick={() => setMode('signin')}
            className={`rounded-lg py-2 transition ${
              mode === 'signin' ? 'bg-agro-700 text-white shadow-sm' : 'text-earth-700'
            }`}
          >
            {t('auth.signInTab')}
          </button>
          <button
            type="button"
            onClick={() => setMode('signup')}
            className={`rounded-lg py-2 transition ${
              mode === 'signup' ? 'bg-agro-700 text-white shadow-sm' : 'text-earth-700'
            }`}
          >
            {t('auth.signUpTab')}
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
          {mode === 'signup' && (
            <>
              <div>
                <label className="block text-xs font-bold text-earth-800 mb-1">
                  {t('auth.fullName')}
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g., Mala S Hosakeri"
                  className="w-full rounded-xl border border-agro-200 px-3 py-2.5 text-sm focus:border-agro-600 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold text-earth-800 mb-1">
                    {t('auth.state')}
                  </label>
                  <input
                    type="text"
                    value={stateName}
                    onChange={(e) => setStateName(e.target.value)}
                    className="w-full rounded-xl border border-agro-200 px-3 py-2 text-sm focus:border-agro-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-earth-800 mb-1">
                    {t('auth.district')}
                  </label>
                  <input
                    type="text"
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    className="w-full rounded-xl border border-agro-200 px-3 py-2 text-sm focus:border-agro-600 focus:outline-none"
                  />
                </div>
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-bold text-earth-800 mb-1">{t('auth.email')}</label>
            <div className="relative">
              <Mail className="absolute left-3 top-3 h-4 w-4 text-earth-700" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="farmer@example.com"
                className="w-full rounded-xl border border-agro-200 pl-9 pr-3 py-2.5 text-sm focus:border-agro-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-earth-800 mb-1">
              {t('auth.password')}
            </label>
            <div className="relative">
              <Lock className="absolute left-3 top-3 h-4 w-4 text-earth-700" />
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-agro-200 pl-9 pr-3 py-2.5 text-sm focus:border-agro-600 focus:outline-none"
              />
            </div>
          </div>

          {errorMsg && (
            <p className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs font-semibold text-red-800">
              {errorMsg}
            </p>
          )}
          {statusMsg && (
            <p className="rounded-xl bg-agro-50 border border-agro-200 p-3 text-xs font-semibold text-agro-900">
              {statusMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-agro-700 py-3 text-sm font-bold text-white shadow hover:bg-agro-800 disabled:opacity-50"
          >
            {loading ? 'Please wait...' : mode === 'signin' ? t('auth.signInBtn') : t('auth.signUpBtn')}
          </button>
        </form>

        <div className="rounded-xl bg-earth-50 p-3 text-xs text-earth-700 flex items-start gap-2">
          <Shield className="h-4 w-4 shrink-0 text-agro-700 mt-0.5" />
          <span>{t('auth.offlineNote')}</span>
        </div>

        <button
          type="button"
          onClick={() => router.push('/')}
          className="w-full rounded-xl border border-agro-200 py-2.5 text-xs font-bold text-agro-900 hover:bg-agro-50"
        >
          {t('auth.demoBypass')}
        </button>
      </div>
    </div>
  );
}
