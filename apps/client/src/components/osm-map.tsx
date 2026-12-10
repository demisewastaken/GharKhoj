import { Camera, type CameraRef, Map, Marker } from '@maplibre/maplibre-react-native';
import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';

import { getCampusLabel } from '@/lib/listings';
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
  const { height: windowHeight } = useWindowDimensions();
  const campusLabel = getCampusLabel(selectedCampus);
  const targetLat = focusCoords?.latitude;
  const targetLng = focusCoords?.longitude;
  const targetZoom = focusCoords?.zoom ?? 16.5;
  const targetKey =
    targetLat !== undefined && targetLng !== undefined
      ? `${focusedListingId ?? ''}:${targetLat}:${targetLng}:${targetZoom}`
      : null;

  const initialCenterRef = useRef<[number, number]>(
    targetLat !== undefined && targetLng !== undefined
      ? [targetLng, targetLat]
      : [centerLng, centerLat],
  );
  const initialZoom = targetLat !== undefined && targetLng !== undefined ? targetZoom : zoom;

  const cameraRef = useRef<CameraRef | null>(null);
  const currentZoomRef = useRef<number>(initialZoom);
  const lastFocusedTargetRef = useRef<string | null>(targetKey);

  useEffect(() => {
    if (!targetKey || targetLat === undefined || targetLng === undefined) {
      return;
    }
    if (lastFocusedTargetRef.current === targetKey) {
      return;
    }
    lastFocusedTargetRef.current = targetKey;
    currentZoomRef.current = targetZoom;
    cameraRef.current?.flyTo({
      center: [targetLng, targetLat],
      zoom: targetZoom,
      duration: 650,
    });
  }, [targetKey, targetLat, targetLng, targetZoom]);

  function handleZoomStep(delta: number) {
    const nextZoom = Math.min(18, Math.max(6, currentZoomRef.current + delta));
    currentZoomRef.current = nextZoom;
    cameraRef.current?.zoomTo(nextZoom, { duration: 220 });
  }

  const [styleTier, setStyleTier] = useState<0 | 1 | 2>(0);
  const activeMapStyle =
    styleTier === 0
      ? OPENFREEMAP_VECTOR_STYLE
      : styleTier === 1
        ? CARTO_RETINA_MAP_STYLE
        : OSM_MAP_STYLE;

  const mapHeight = height ?? Math.max(380, windowHeight - 230);

  return (
    <View
      style={{
        width: '100%',
        height: mapHeight,
        flexShrink: 1,
        borderRadius: 16,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: '#EADDDD',
        backgroundColor: '#FFFFFF',
        position: 'relative',
      }}>
      <Map
        mapStyle={activeMapStyle}
        style={{ flex: 1 }}
        dragPan={true}
        touchZoom={true}
        doubleTapZoom={true}
        doubleTapHoldZoom={true}
        onDidFailLoadingMap={() => {
          setStyleTier((prev) => (prev < 2 ? ((prev + 1) as 0 | 1 | 2) : prev));
        }}
        onRegionDidChange={(event) => {
          const regionZoom = event.nativeEvent?.zoom;
          if (typeof regionZoom === 'number' && Number.isFinite(regionZoom)) {
            currentZoomRef.current = regionZoom;
          }
        }}>
        <Camera
          ref={cameraRef}
          initialViewState={{
            center: initialCenterRef.current,
            zoom: initialZoom,
          }}
          minZoom={6}
          maxZoom={20}
        />
        {listings.map((item) => {
          const isFocused = item.id === focusedListingId;
          return (
            <Marker
              key={item.id}
              id={item.id}
              lngLat={[item.longitude, item.latitude]}
              onPress={() => {
                onFocusListing?.(item);
                if (isFocused) {
                  onSelectListing?.(item);
                }
              }}>
              <Pressable
                onPress={() => {
                  onFocusListing?.(item);
                  if (isFocused) {
                    onSelectListing?.(item);
                  }
                }}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  borderRadius: 999,
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  backgroundColor: isFocused ? '#7A1021' : '#A71930',
                  borderWidth: 2,
                  borderColor: isFocused ? '#1F1A1A' : '#FFFFFF',
                  elevation: 4,
                }}>
                <View
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: 4,
                    backgroundColor: '#FFFFFF',
                  }}
                />
                <View>
                  <Text style={{ fontSize: 12, fontWeight: '700', color: '#FFFFFF' }}>
                    {formatPaisaToNpr(item.rentPaisa)}/mo
                  </Text>
                  <Text style={{ fontSize: 10, fontWeight: '600', color: '#FCEBED' }}>
                    {item.maskedPhone}
                    {item.estimatedWalkMinutes && campusLabel
                      ? ` · ~${item.estimatedWalkMinutes}m`
                      : ''}
                  </Text>
                </View>
              </Pressable>
            </Marker>
          );
        })}
      </Map>

      {/* Floating Burgundy/White + and - Zoom Controls */}
      <View
        pointerEvents="box-none"
        style={{
          position: 'absolute',
          right: 12,
          bottom: 16,
          gap: 8,
          zIndex: 20,
        }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Zoom in map"
          onPress={() => handleZoomStep(1)}
          style={{
            minWidth: 44,
            minHeight: 44,
            borderRadius: 12,
            backgroundColor: '#A71930',
            borderWidth: 1,
            borderColor: '#FFFFFF',
            alignItems: 'center',
            justifyContent: 'center',
            elevation: 5,
          }}>
          <Text style={{ fontSize: 22, fontWeight: '700', color: '#FFFFFF', lineHeight: 24 }}>
            +
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Zoom out map"
          onPress={() => handleZoomStep(-1)}
          style={{
            minWidth: 44,
            minHeight: 44,
            borderRadius: 12,
            backgroundColor: '#FFFFFF',
            borderWidth: 1.5,
            borderColor: '#A71930',
            alignItems: 'center',
            justifyContent: 'center',
            elevation: 5,
          }}>
          <Text style={{ fontSize: 22, fontWeight: '700', color: '#A71930', lineHeight: 24 }}>
            −
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
