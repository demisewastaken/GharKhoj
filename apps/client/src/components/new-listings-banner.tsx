import { useEffect, useRef } from 'react';
import { Animated, Platform, Pressable, Text, View } from 'react-native';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

interface NewListingsBannerProps {
  count: number;
  loading?: boolean;
  onShow: () => void;
  onDismiss: () => void;
}

/**
 * Floating pill banner displayed at the top of feed/map screens whenever new listings
 * arrive in PostgreSQL or immediately after a user publishes a new listing.
 */
export function NewListingsBanner({
  count,
  loading = false,
  onShow,
  onDismiss,
}: NewListingsBannerProps) {
  const slideAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (count > 0) {
      Animated.spring(slideAnim, {
        toValue: 1,
        friction: 8,
        tension: 70,
        useNativeDriver: USE_NATIVE_DRIVER,
      }).start();
    } else {
      slideAnim.setValue(0);
    }
  }, [count, slideAnim]);

  if (count <= 0) {
    return null;
  }

  const translateY = slideAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-16, 0],
  });

  const label = count === 1 ? '1 new listing added' : `${count} new listings added`;

  return (
    <Animated.View
      style={{
        alignSelf: 'center',
        width: '100%',
        maxWidth: 520,
        opacity: slideAnim,
        transform: [{ translateY }],
        zIndex: 25,
      }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          borderRadius: 999,
          borderWidth: 1,
          borderColor: '#F3C7CE',
          backgroundColor: '#FFFFFF',
          paddingLeft: 14,
          paddingRight: 8,
          paddingVertical: 6,
          shadowColor: '#A71930',
          shadowOffset: { width: 0, height: 6 },
          shadowOpacity: 0.12,
          shadowRadius: 14,
          elevation: 6,
        }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, flexShrink: 1 }}>
          <View
            style={{
              width: 8,
              height: 8,
              borderRadius: 4,
              backgroundColor: '#A71930',
            }}
          />
          <Text
            numberOfLines={1}
            style={{
              fontSize: 13,
              fontWeight: '700',
              color: '#1F1A1A',
              flexShrink: 1,
            }}>
            {label}
          </Text>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Show new listings"
            disabled={loading}
            onPress={onShow}
            style={{
              minHeight: 36,
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: 999,
              backgroundColor: '#A71930',
              paddingHorizontal: 14,
              paddingVertical: 6,
            }}>
            <Text style={{ fontSize: 12, fontWeight: '700', color: '#FFFFFF' }}>
              {loading ? 'Loading...' : 'Show'}
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Dismiss new listings notification"
            hitSlop={8}
            onPress={onDismiss}
            style={{
              width: 30,
              height: 30,
              borderRadius: 15,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: '#FAF6F6',
            }}>
            <Text style={{ fontSize: 13, fontWeight: '700', color: '#5C5454' }}>✕</Text>
          </Pressable>
        </View>
      </View>
    </Animated.View>
  );
}
