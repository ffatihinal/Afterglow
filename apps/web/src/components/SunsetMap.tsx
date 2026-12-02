'use client';

import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef } from 'react';
import type { MapPoint } from '@/lib/points';
import type { Messages } from '@/lib/i18n';

interface Props {
  t: Messages;
  lat: number;
  lon: number;
  azimuthDeg: number;
  points: readonly MapPoint[];
}

/** OpenFreeMap: free vector tiles, no API key (ADR 0001). */
const STYLE_URL = 'https://tiles.openfreemap.org/styles/dark';

/** Sequential colour scale: clear sky (pale yellow) → low cloud blocking the light (deep purple). */
export function blockageColor(lowCloudPct: number | null): string {
  if (lowCloudPct === null) return '#888888';
  const t = Math.min(1, Math.max(0, lowCloudPct / 100));
  const from = [255, 230, 120];
  const to = [90, 30, 140];
  const c = from.map((f, i) => Math.round(f + ((to[i] as number) - f) * t));
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
}

function geojson(lat: number, lon: number, points: readonly MapPoint[]) {
  const far = points[points.length - 1];
  return {
    ray: {
      type: 'FeatureCollection' as const,
      features: far
        ? [
            {
              type: 'Feature' as const,
              properties: {},
              geometry: {
                type: 'LineString' as const,
                coordinates: [
                  [lon, lat],
                  [far.lon, far.lat],
                ],
              },
            },
          ]
        : [],
    },
    pts: {
      type: 'FeatureCollection' as const,
      features: points.map((p) => ({
        type: 'Feature' as const,
        properties: { color: blockageColor(p.cloudLow), km: p.distanceKm, low: p.cloudLow ?? -1 },
        geometry: { type: 'Point' as const, coordinates: [p.lon, p.lat] },
      })),
    },
  };
}

export default function SunsetMap({ t, lat, lon, azimuthDeg, points }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | undefined>(undefined);
  const ready = useRef(false);
  const latest = useRef({ lat, lon, points });
  latest.current = { lat, lon, points };

  const apply = () => {
    const map = mapRef.current;
    if (!map || !ready.current) return;
    const { lat: la, lon: lo, points: pts } = latest.current;
    const g = geojson(la, lo, pts);
    (map.getSource('ray') as maplibregl.GeoJSONSource).setData(g.ray);
    (map.getSource('pts') as maplibregl.GeoJSONSource).setData(g.pts);
    const bounds = new maplibregl.LngLatBounds([lo, la], [lo, la]);
    pts.forEach((p) => bounds.extend([p.lon, p.lat]));
    map.fitBounds(bounds, { padding: 40, duration: 600, maxZoom: 9 });
  };

  useEffect(() => {
    if (!container.current) return;
    const map = new maplibregl.Map({
      container: container.current,
      style: STYLE_URL,
      center: [lon, lat],
      zoom: 6,
      attributionControl: { compact: true },
      cooperativeGestures: true, // two-finger / ctrl+scroll, so the map never traps page scrolling
    });
    mapRef.current = map;
    map.on('load', () => {
      map.addSource('ray', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addSource('pts', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addLayer({
        id: 'ray',
        type: 'line',
        source: 'ray',
        paint: { 'line-color': '#ffb347', 'line-width': 3, 'line-dasharray': [2, 2] },
      });
      map.addLayer({
        id: 'pts',
        type: 'circle',
        source: 'pts',
        paint: {
          'circle-radius': 9,
          'circle-color': ['get', 'color'],
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 2,
        },
      });
      map.addLayer({
        id: 'pts-label',
        type: 'symbol',
        source: 'pts',
        layout: {
          'text-field': ['concat', ['to-string', ['get', 'km']], ' km'],
          'text-size': 11,
          'text-offset': [0, 1.6],
          'text-font': ['Noto Sans Regular'],
        },
        paint: { 'text-color': '#ffffff', 'text-halo-color': '#000000', 'text-halo-width': 1.5 },
      });
      ready.current = true;
      apply();
    });
    return () => {
      ready.current = false;
      map.remove();
      mapRef.current = undefined;
    };
    // The map is created once; data updates go through apply() below.
  }, []);

  useEffect(apply, [lat, lon, points]);

  return (
    <section className="panel mapbox" aria-labelledby="map-title">
      <h2 id="map-title">{t.mapTitle}</h2>
      <div
        ref={container}
        className="map"
        role="region"
        aria-label={t.mapAria(Math.round(azimuthDeg))}
      />
      <p className="map-legend">
        <span className="swatch clear" aria-hidden="true" /> {t.mapClear}
        <span className="swatch blocked" aria-hidden="true" /> {t.mapBlocked}
      </p>
      <ul className="map-points">
        {points.map((p) => (
          <li key={p.distanceKm}>
            {p.distanceKm === 0 ? t.mapHere : `${p.distanceKm} km`}:{' '}
            {p.cloudLow === null
              ? '—'
              : `${t.mapLowCloud} ${p.cloudLow}%, ${t.mapHighCloud} ${p.cloudHigh ?? 0}%`}
          </li>
        ))}
      </ul>
    </section>
  );
}
