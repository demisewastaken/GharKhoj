import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { useUserLocation } from '@/lib/user-location';

const RADIUS_OPTIONS: ReadonlyArray<{ label: string; value: number | null }> = [
  { label: 'All Distances', value: null },
  { label: '1 km', value: 1 },
  { label: '3 km', value: 3 },
  { label: '5 km', value: 5 },
];

/**
 * Shared "NEAR ME & RADIUS" GPS filter strip rendered on both the Home feed and OSM Map Explorer.
 */
export function NearMeFilterBar() {
  const { coords, radiusKm, loading, error, enableNearMe, disableNearMe, setRadiusKm } =
    useUserLocation();
  const active = coords !== null;

  return (
    <View style={{ gap: 8 }}>
      <Text
        style={{
          fontSize: 11,
          fontWeight: '700',
          letterSpacing: 0.6,
          textTransform: 'uppercase',
          color: '#5C5454',
        }}>
        Near Me &amp; Radius
      </Text>

      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: 8,
        }}>
        <Pressable
          accessibilityRole="button"
          disabled={loading}
          onPress={() => {
            if (active) {
              disableNearMe();
            } else {
              void enableNearMe();
            }
          }}
          style={{
            minHeight: 40,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            borderRadius: 999,
            borderWidth: 1,
            borderColor: active ? '#A71930' : '#EADDDD',
            backgroundColor: active ? '#A71930' : '#FFFFFF',
            paddingHorizontal: 14,
            paddingVertical: 8,
          }}>
          {loading && (
            <ActivityIndicator size="small" color={active ? '#FFFFFF' : '#A71930'} />
          )}
          <Text
            style={{
              fontSize: 12,
              fontWeight: '700',
              color: active ? '#FFFFFF' : '#242424',
            }}>
            📍 Near Me
          </Text>
        </Pressable>

        {active && (
          <>
            {RADIUS_OPTIONS.map((opt) => {
              const selected = radiusKm === opt.value;
              return (
                <Pressable
                  key={opt.label}
                  accessibilityRole="button"
                  onPress={() => setRadiusKm(opt.value)}
                  style={{
                    minHeight: 38,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: 999,
                    borderWidth: 1,
                    borderColor: selected ? '#A71930' : '#F3D0D5',
                    backgroundColor: selected ? '#A71930' : '#FCEBED',
                    paddingHorizontal: 13,
                    paddingVertical: 6,
                  }}>
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '600',
                      color: selected ? '#FFFFFF' : '#A71930',
                    }}>
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
            <Text style={{ fontSize: 12, fontWeight: '600', color: '#A71930' }}>
              Sorted nearest first
            </Text>
          </>
        )}
      </View>

      {error && (
        <View
          style={{
            borderRadius: 10,
            borderWidth: 1,
            borderColor: '#F3D0D5',
            backgroundColor: '#FCEBED',
            paddingHorizontal: 12,
            paddingVertical: 8,
          }}>
          <Text style={{ fontSize: 12, fontWeight: '500', color: '#A71930' }}>{error}</Text>
        </View>
      )}
    </View>
  );
}
