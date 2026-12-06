import 'maplibre-gl/dist/maplibre-gl.css';

import * as maplibregl from 'maplibre-gl';
import { type CSSProperties, useEffect, useRef } from 'react';
import { useWindowDimensions, View } from 'react-native';

import { formatCategoryLabel, getCampusLabel } from '@/lib/listings';
import { formatPaisaToNpr } from '@/lib/money';

import { OSM_MAP_STYLE, type OsmMapProps } from './osm-map.types';

export function OsmMap({
  listings,
  selectedCampus,
  onSelectListing,
  centerLng = 85.324,
  centerLat = 27.7033,
  zoom = 12,
}: OsmMapProps) {
  const { width } = useWindowDimensions();
  const isMobile = width < 768;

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

    const map = new maplibregl.Map({
      container,
      style: OSM_MAP_STYLE,
      center: [centerLng, centerLat],
      zoom,
      minZoom: 6,
      maxZoom: 18,
      pixelRatio: highDpiRatio,
    });

    map.addControl(new maplibregl.NavigationControl(), 'top-right');
    const campusLabel = getCampusLabel(selectedCampus);

    const markers = listings.map((item) => {
      const walkText =
        item.estimatedWalkMinutes !== null && campusLabel
          ? `<div style="font-size:11px;color:#A71930;font-weight:600;margin-top:2px;">~${item.estimatedWalkMinutes} min walk to ${campusLabel}</div>`
          : '';

      const popupNode = document.createElement('div');
      popupNode.style.fontFamily = 'sans-serif';
      popupNode.style.color = '#242424';
      popupNode.innerHTML = `
        <div style="font-size:11px;color:#A71930;font-weight:700;">${formatCategoryLabel(item.category)} · Live GPS Verified</div>
        <strong style="color:#242424;">${item.title}</strong><br/>
        <span style="font-size:12px;color:#5C5454;">${item.municipality} · ${item.toleLandmark}</span><br/>
        ${walkText}
        <div style="margin-top:4px;font-weight:700;color:#A71930;">${formatPaisaToNpr(item.rentPaisa)}/mo <span style="color:#5C5454;font-weight:500;">· ${item.maskedPhone}</span></div>
        <button data-detail="1" style="margin-top:8px;min-height:44px;background:#A71930;color:#fff;border:none;border-radius:10px;padding:8px 14px;font-size:12px;font-weight:600;cursor:pointer;width:100%;">View Details</button>
      `;

      const detailBtn = popupNode.querySelector('[data-detail="1"]');
      detailBtn?.addEventListener('click', () => {
        onSelectRef.current?.(item);
      });

      const popup = new maplibregl.Popup({ offset: 18 }).setDOMContent(popupNode);

      return new maplibregl.Marker({ color: '#A71930' })
        .setLngLat([item.longitude, item.latitude])
        .setPopup(popup)
        .addTo(map);
    });

    return () => {
      markers.forEach((marker) => marker.remove());
      map.remove();
    };
  }, [listings, selectedCampus, centerLng, centerLat, zoom]);

  const mapContainerStyle: CSSProperties = {
    width: '100%',
    height: isMobile ? 'calc(100dvh - 210px)' : '100%',
    minHeight: isMobile ? 340 : 480,
  };

  return (
    <View className="flex-1 overflow-hidden rounded-2xl border border-[#EADDDD] bg-white shadow-sm">
      <div ref={containerRef} style={mapContainerStyle} />
    </View>
  );
}
