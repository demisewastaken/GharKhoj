import 'maplibre-gl/dist/maplibre-gl.css';

import * as maplibregl from 'maplibre-gl';
import { useEffect, useRef } from 'react';
import { View } from 'react-native';

import { formatCategoryLabel, getCampusLabel } from '@/lib/listings';
import { formatPaisaToNpr } from '@/lib/money';

import {
  OSM_RASTER_FALLBACK_STYLE,
  type OsmMapProps,
  VECTOR_MAP_STYLE_URL,
} from './osm-map.types';

export function OsmMap({
  listings,
  selectedCampus,
  onSelectListing,
  centerLng = 85.324,
  centerLat = 27.7033,
  zoom = 12,
}: OsmMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const onSelectRef = useRef(onSelectListing);
  onSelectRef.current = onSelectListing;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    const highDpiRatio =
      typeof window !== 'undefined' ? Math.max(window.devicePixelRatio || 1, 2) : 2;

    let styleLoaded = false;
    let fallbackApplied = false;

    const map = new maplibregl.Map({
      container,
      style: VECTOR_MAP_STYLE_URL,
      center: [centerLng, centerLat],
      zoom,
      minZoom: 6,
      maxZoom: 17.5,
      pixelRatio: highDpiRatio,
    });

    map.on('style.load', () => {
      styleLoaded = true;
    });

    map.on('error', () => {
      if (!styleLoaded && !fallbackApplied) {
        fallbackApplied = true;
        map.setStyle(OSM_RASTER_FALLBACK_STYLE);
      }
    });

    map.addControl(new maplibregl.NavigationControl(), 'top-right');
    const campusLabel = getCampusLabel(selectedCampus);

    const markers = listings.map((item) => {
      const walkText =
        item.estimatedWalkMinutes !== null && campusLabel
          ? `<div style="font-size:11px;color:#059669;font-weight:600;">~${item.estimatedWalkMinutes} min walk to ${campusLabel}</div>`
          : '';

      const popupNode = document.createElement('div');
      popupNode.style.fontFamily = 'sans-serif';
      popupNode.style.color = '#0f172a';
      popupNode.innerHTML = `
        <div style="font-size:11px;color:#059669;font-weight:700;">${formatCategoryLabel(item.category)} · Live GPS Verified</div>
        <strong>${item.title}</strong><br/>
        <span style="font-size:12px;">${item.municipality} · ${item.toleLandmark}</span><br/>
        ${walkText}
        <div style="margin-top:4px;font-weight:700;">${formatPaisaToNpr(item.rentPaisa)}/mo · ${item.maskedPhone}</div>
        <button data-detail="1" style="margin-top:6px;background:#059669;color:#fff;border:none;border-radius:6px;padding:4px 10px;font-size:12px;font-weight:600;cursor:pointer;">View Details</button>
      `;

      const detailBtn = popupNode.querySelector('[data-detail="1"]');
      detailBtn?.addEventListener('click', () => {
        onSelectRef.current?.(item);
      });

      const popup = new maplibregl.Popup({ offset: 18 }).setDOMContent(popupNode);

      return new maplibregl.Marker({ color: '#059669' })
        .setLngLat([item.longitude, item.latitude])
        .setPopup(popup)
        .addTo(map);
    });

    return () => {
      markers.forEach((marker) => marker.remove());
      map.remove();
    };
  }, [listings, selectedCampus, centerLng, centerLat, zoom]);

  return (
    <View className="flex-1 overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800">
      <div ref={containerRef} style={{ width: '100%', height: '100%', minHeight: 420 }} />
    </View>
  );
}
