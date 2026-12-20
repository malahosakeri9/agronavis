'use client';

import React from 'react';
import { useTranslation } from 'react-i18next';

interface NpkChartProps {
  nitrogen: number;
  phosphorus: number;
  potassium: number;
  targetN: number;
  targetP: number;
  targetK: number;
}

export function SoilNpkChart({
  nitrogen,
  phosphorus,
  potassium,
  targetN,
  targetP,
  targetK,
}: NpkChartProps) {
  const { t } = useTranslation();
  const items = [
    { label: t('advisory.nitrogen'), soil: nitrogen, target: targetN, color: '#2e6b2c' },
    { label: t('advisory.phosphorus'), soil: phosphorus, target: targetP, color: '#d48d26' },
    { label: t('advisory.potassium'), soil: potassium, target: targetK, color: '#3b82f6' },
  ];
  const maxVal = Math.max(300, nitrogen, phosphorus, potassium, targetN, targetP, targetK);

  return (
    <div className="rounded-2xl border border-agro-200 bg-white p-4 shadow-sm">
      <h4 className="mb-3 text-sm font-bold text-agro-900">{t('advisory.charts.soilChartTitle')}</h4>
      <svg
        viewBox="0 0 440 165"
        className="w-full h-auto"
        role="img"
        aria-label={t('advisory.charts.soilChartTitle')}
      >
        {items.map((item, i) => {
          const y = 18 + i * 48;
          const soilW = Math.max(8, Math.round((item.soil / maxVal) * 225));
          const targetW = Math.max(8, Math.round((item.target / maxVal) * 225));
          return (
            <g key={item.label} transform={`translate(0, ${y})`}>
              <text x="0" y="12" fontSize="10.5" fontWeight="700" fill="#1a381b">
                {item.label}
              </text>
              <rect x="132" y="2" width={soilW} height="12" rx="4" fill={item.color} />
              <text x={139 + soilW} y="12" fontSize="10" fill="#1a381b">
                {t('advisory.charts.soilLabel')}: {item.soil}
              </text>
              <rect x="132" y="18" width={targetW} height="10" rx="4" fill="#c5dfc2" />
              <text x={139 + targetW} y="27" fontSize="10" fill="#5a4a3a">
                {t('advisory.charts.targetLabel')}: {item.target}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function FertilizerBagChart({
  ureaKg,
  sspKg,
  mopKg,
  ureaBags,
  sspBags,
  mopBags,
}: {
  ureaKg: number;
  sspKg: number;
  mopKg: number;
  ureaBags: number;
  sspBags: number;
  mopBags: number;
}) {
  const { t } = useTranslation();
  const bars = [
    { name: t('advisory.urea'), kg: ureaKg, bags: ureaBags, fill: '#255524' },
    { name: t('advisory.ssp'), kg: sspKg, bags: sspBags, fill: '#d48d26' },
    { name: t('advisory.mop'), kg: mopKg, bags: mopBags, fill: '#5a4a3a' },
  ];
  const maxKg = Math.max(50, ureaKg, sspKg, mopKg);

  return (
    <div className="rounded-2xl border border-agro-200 bg-white p-4 shadow-sm">
      <h4 className="mb-3 text-sm font-bold text-agro-900">{t('advisory.charts.fertChartTitle')}</h4>
      <div className="space-y-3">
        {bars.map((b) => {
          const pct = Math.min(100, Math.round((b.kg / maxKg) * 100));
          return (
            <div key={b.name}>
              <div className="mb-1 flex justify-between text-xs font-semibold text-earth-900">
                <span>{b.name}</span>
                <span>
                  {b.kg} {t('common.kg')} ({b.bags} {t('common.bags')})
                </span>
              </div>
              <div className="h-3 w-full overflow-hidden rounded-full bg-earth-100">
                <div
                  className="h-full rounded-full transition-all"
                  style={{ width: `${pct}%`, backgroundColor: b.fill }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
