import { Camera, Map, Marker } from '@maplibre/maplibre-react-native';
import { Pressable, Text, View } from 'react-native';

import { getCampusLabel } from '@/lib/listings';
import { formatPaisaToNpr } from '@/lib/money';

import { OSM_MAP_STYLE, type OsmMapProps } from './osm-map.types';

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
}: OsmMapProps) {
  const campusLabel = getCampusLabel(selectedCampus);
  const targetCenter: [number, number] = focusCoords
    ? [focusCoords.longitude, focusCoords.latitude]
    : [centerLng, centerLat];
  const targetZoom = focusCoords?.zoom ?? zoom;

  return (
    <Pressable className="flex-1 overflow-hidden rounded-2xl border border-[#EADDDD] bg-white">
      <Map mapStyle={OSM_MAP_STYLE} style={{ flex: 1 }}>
        <Camera
          center={targetCenter}
          zoom={targetZoom}
          initialViewState={{
            center: targetCenter,
            zoom: targetZoom,
          }}
          minZoom={6}
          maxZoom={18}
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
                className={`flex-row items-center gap-1.5 rounded-full px-2.5 py-1 shadow ${
                  isFocused
                    ? 'border-2 border-[#242424] bg-[#A71930]'
                    : 'border border-white bg-[#A71930]'
                }`}>
                <View className="h-2 w-2 rounded-full bg-white" />
                <View>
                  <Text className="text-xs font-bold text-white">
                    {formatPaisaToNpr(item.rentPaisa)}
                  </Text>
                  <Text className="text-[10px] text-[#FCEBED]">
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
    </Pressable>
  );
}
