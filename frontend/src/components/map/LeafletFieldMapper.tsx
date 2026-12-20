'use client';

import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { MapContainer, Marker, Polygon, TileLayer, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { computePolygonMetrics } from '@/lib/agriculture';

const pinIcon = L.divIcon({
  className: 'agronavis-vertex-pin',
  html: '<div style="width:14px;height:14px;border-radius:9999px;background:#255524;border:2px solid #ffffff;box-shadow:0 1px 4px rgba(0,0,0,0.4);"></div>',
  iconSize: [14, 14],
  iconAnchor: [7, 7],
});

function PolygonClickHandler({
  onAddPoint,
}: {
  onAddPoint: (latlng: [number, number]) => void;
}) {
  useMapEvents({
    click(e) {
      onAddPoint([Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6))]);
    },
  });
  return null;
}

export interface LeafletFieldMapperProps {
  points: [number, number][];
  onChangePoints: (next: [number, number][]) => void;
  center?: [number, number];
}

export function LeafletFieldMapper({
  points,
  onChangePoints,
  center = [14.4644, 75.9218],
}: LeafletFieldMapperProps) {
  const { t } = useTranslation();
  const metrics = useMemo(() => computePolygonMetrics(points), [points]);

  return (
    <div className="space-y-2">
      <div className="h-[340px] w-full overflow-hidden rounded-2xl border border-agro-200 shadow-sm">
        <MapContainer
          center={points[0] || center}
          zoom={15}
          scrollWheelZoom={true}
          className="h-full w-full"
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <PolygonClickHandler
            onAddPoint={(pt) => onChangePoints([...points, pt])}
          />
          {points.map((pt, idx) => (
            <Marker key={`${pt[0]}-${pt[1]}-${idx}`} position={pt} icon={pinIcon} />
          ))}
          {points.length >= 3 && (
            <Polygon
              positions={points}
              pathOptions={{ color: '#255524', fillColor: '#65a761', fillOpacity: 0.35 }}
            />
          )}
        </MapContainer>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-agro-50 px-3 py-2 text-xs font-semibold text-agro-900">
        <span>
          {t('farms.vertices')}: {points.length}
        </span>
        <span>
          {t('farms.turfArea')}: {metrics.areaHectares} {t('common.ha')} ({metrics.areaAcres}{' '}
          {t('common.acres')})
        </span>
      </div>
    </div>
  );
}
