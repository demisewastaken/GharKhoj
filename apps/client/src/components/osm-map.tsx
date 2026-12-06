import { Camera, Map, Marker } from '@maplibre/maplibre-react-native';
import { Pressable, Text } from 'react-native';

import { getCampusLabel } from '@/lib/listings';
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
  const campusLabel = getCampusLabel(selectedCampus);

  return (
    <Pressable className="flex-1 overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800">
      <Map mapStyle={OSM_MAP_STYLE} style={{ flex: 1 }}>
        <Camera
          initialViewState={{
            center: [centerLng, centerLat],
            zoom,
          }}
          minZoom={6}
          maxZoom={18}
        />
        {listings.map((item) => (
          <Marker
            key={item.id}
            id={item.id}
            lngLat={[item.longitude, item.latitude]}
            onPress={() => onSelectListing?.(item)}>
            <Pressable
              onPress={() => onSelectListing?.(item)}
              className="rounded-xl bg-emerald-600 px-2.5 py-1 shadow">
              <Text className="text-xs font-bold text-white">
                {formatPaisaToNpr(item.rentPaisa)}
              </Text>
              <Text className="text-[10px] text-emerald-100">
                {item.maskedPhone}
                {item.estimatedWalkMinutes && campusLabel
                  ? ` · ~${item.estimatedWalkMinutes}m`
                  : ''}
              </Text>
            </Pressable>
          </Marker>
        ))}
      </Map>
    </Pressable>
  );
}
