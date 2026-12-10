import 'maplibre-gl/dist/maplibre-gl.css';

import * as maplibregl from 'maplibre-gl';
import { type CSSProperties, useEffect, useRef } from 'react';
import { useWindowDimensions, View } from 'react-native';

import { formatCategoryLabel, getCampusLabel, getSecondaryAddress } from '@/lib/listings';
import { formatPaisaToNpr } from '@/lib/money';

import {
  CARTO_RETINA_MAP_STYLE,
  OPENFREEMAP_VECTOR_STYLE,
  OSM_MAP_STYLE,
  type OsmMapProps,
} from './osm-map.types';

export function OsmMap({
  listings,
  selectedCampus,
  focusedListingId,
  focusCoords,
  onSelectListing,
  onFocusListing,
  centerLng = 85.324,
  centerLat = 27.7033,
  zoom = 12,
  height,
}: OsmMapProps) {
  const { width } = useWindowDimensions();
  const isMobile = width < 768;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);
  const styleTierRef = useRef<0 | 1 | 2>(0);
  const lastFocusedTargetRef = useRef<string | null>(null);
  const lastOpenedPopupTargetRef = useRef<string | null>(null);
  const onSelectRef = useRef(onSelectListing);
  const onFocusRef = useRef(onFocusListing);
  onSelectRef.current = onSelectListing;
  onFocusRef.current = onFocusListing;

  const targetLat = focusCoords?.latitude;
  const targetLng = focusCoords?.longitude;
  const targetZoom = focusCoords?.zoom ?? 16.5;
  const targetKey =
    targetLat !== undefined && targetLng !== undefined
      ? `${focusedListingId ?? ''}:${targetLat}:${targetLng}:${targetZoom}`
      : null;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    const highDpiRatio =
      typeof window !== 'undefined' ? window.devicePixelRatio || 2 : 2;

    const initialLng = targetLng ?? centerLng;
    const initialLat = targetLat ?? centerLat;
    const initialZoom = targetLat !== undefined && targetLng !== undefined ? targetZoom : zoom;
    lastFocusedTargetRef.current = targetKey;
    styleTierRef.current = 0;

    const map = new maplibregl.Map({
      container,
      style: OPENFREEMAP_VECTOR_STYLE,
      center: [initialLng, initialLat],
      zoom: initialZoom,
      minZoom: 6,
      maxZoom: 20,
      pixelRatio: highDpiRatio,
      canvasContextAttributes: { antialias: true },
    });

    map.on('styleimagemissing', (event) => {
      if (event.id && !map.hasImage(event.id)) {
        map.addImage(event.id, {
          width: 1,
          height: 1,
          data: new Uint8Array([0, 0, 0, 0]),
        });
      }
    });

    map.on('error', (event) => {
      const errObj = event as unknown as {
        error?: { status?: number; message?: string };
        sourceId?: string;
      };
      const status = errObj.error?.status ?? 0;
      const message = errObj.error?.message ?? '';
      const isStyleOrTileError =
        status >= 400 ||
        Boolean(errObj.sourceId) ||
        !map.isStyleLoaded() ||
        /style|sprite|glyph|tile|fetch|network|load/i.test(message);

      if (!isStyleOrTileError) {
        return;
      }

      if (styleTierRef.current === 0) {
        styleTierRef.current = 1;
        map.setStyle(CARTO_RETINA_MAP_STYLE);
      } else if (styleTierRef.current === 1) {
        styleTierRef.current = 2;
        map.setStyle(OSM_MAP_STYLE);
      }
    });

    map.addControl(new maplibregl.NavigationControl(), 'top-right');
    mapRef.current = map;

    return () => {
      markersRef.current.forEach((marker) => marker.remove());
      markersRef.current = [];
      map.remove();
      mapRef.current = null;
      lastFocusedTargetRef.current = null;
      lastOpenedPopupTargetRef.current = null;
    };
    // Initialize map once on mount; camera updates only when primitive targetKey changes below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !targetKey || targetLat === undefined || targetLng === undefined) {
      return;
    }
    if (lastFocusedTargetRef.current === targetKey) {
      return;
    }

    lastFocusedTargetRef.current = targetKey;
    map.flyTo({
      center: [targetLng, targetLat],
      zoom: targetZoom,
      essential: true,
      duration: 650,
    });
  }, [targetKey, targetLat, targetLng, targetZoom]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) {
      return;
    }

    markersRef.current.forEach((marker) => marker.remove());
    markersRef.current = [];

    const campusLabel = getCampusLabel(selectedCampus);

    const nextMarkers = listings.map((item) => {
      const isFocused = item.id === focusedListingId;
      const secondaryAddr = getSecondaryAddress(item);
      const walkText =
        item.estimatedWalkMinutes !== null && campusLabel
          ? `<div style="font-size:11px;color:#A71930;font-weight:600;margin-top:2px;">~${item.estimatedWalkMinutes} min walk to ${campusLabel}</div>`
          : '';

      const popupNode = document.createElement('div');
      popupNode.style.fontFamily = 'sans-serif';
      popupNode.style.color = '#242424';
      popupNode.innerHTML = `
        <div style="font-size:11px;color:#A71930;font-weight:700;">${formatCategoryLabel(item.category)} · Captured by GPS</div>
        <strong style="color:#242424;">${item.title}</strong><br/>
        <span style="font-size:12px;color:#5C5454;">${secondaryAddr}</span><br/>
        ${walkText}
        <div style="margin-top:4px;font-weight:700;color:#A71930;">${formatPaisaToNpr(item.rentPaisa)}/mo <span style="color:#5C5454;font-weight:500;">· ${item.maskedPhone}</span></div>
        <button data-detail="1" style="margin-top:8px;min-height:44px;background:#A71930;color:#fff;border:none;border-radius:10px;padding:8px 14px;font-size:12px;font-weight:600;cursor:pointer;width:100%;">View Details</button>
      `;

      const detailBtn = popupNode.querySelector('[data-detail="1"]');
      detailBtn?.addEventListener('click', () => {
        onSelectRef.current?.(item);
      });

      const popup = new maplibregl.Popup({
        offset: 18,
        focusAfterOpen: false,
      }).setDOMContent(popupNode);

      const badgeEl = document.createElement('button');
      badgeEl.type = 'button';
      badgeEl.style.display = 'inline-flex';
      badgeEl.style.alignItems = 'center';
      badgeEl.style.gap = '6px';
      badgeEl.style.padding = '5px 10px';
      badgeEl.style.borderRadius = '9999px';
      badgeEl.style.backgroundColor = isFocused ? '#7A1021' : '#A71930';
      badgeEl.style.border = isFocused ? '2px solid #1F1A1A' : '2px solid #FFFFFF';
      badgeEl.style.color = '#FFFFFF';
      badgeEl.style.fontFamily = 'sans-serif';
      badgeEl.style.fontSize = '12px';
      badgeEl.style.fontWeight = '700';
      badgeEl.style.lineHeight = '1.15';
      badgeEl.style.whiteSpace = 'nowrap';
      badgeEl.style.boxShadow = isFocused
        ? '0 4px 12px rgba(167, 25, 48, 0.45)'
        : '0 2px 8px rgba(31, 26, 26, 0.25)';
      badgeEl.style.cursor = 'pointer';
      badgeEl.textContent = `${formatPaisaToNpr(item.rentPaisa)}/mo`;

      const marker = new maplibregl.Marker({
        element: badgeEl,
        anchor: 'bottom',
      })
        .setLngLat([item.longitude, item.latitude])
        .setPopup(popup)
        .addTo(map);

      marker.getElement().addEventListener('click', () => {
        onFocusRef.current?.(item);
      });

      if (isFocused) {
        if (lastOpenedPopupTargetRef.current !== item.id) {
          lastOpenedPopupTargetRef.current = item.id;
          marker.togglePopup();
        }
      }

      return marker;
    });

    markersRef.current = nextMarkers;
  }, [listings, selectedCampus, focusedListingId]);

  const mapContainerStyle: CSSProperties = height
    ? {
        width: '100%',
        height,
        minHeight: height,
      }
    : {
        width: '100%',
        height: isMobile ? 'calc(100dvh - 240px)' : '100%',
        minHeight: isMobile ? 320 : 480,
      };

  return (
    <View className="flex-1 overflow-hidden rounded-2xl border border-[#EADDDD] bg-white shadow-sm">
      <div ref={containerRef} style={mapContainerStyle} />
    </View>
  );
}
