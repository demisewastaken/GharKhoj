import { Text, View } from 'react-native';

/**
 * BrandLogoPlaceholder
 * --------------------
 * Swappable brand logo & wordmark for GharKhoj.
 *
 * HOW TO REPLACE WITH YOUR FINAL LOGO ASSET LATER:
 * 1. Save your logo image at: apps/client/assets/images/logo.png
 * 2. Replace the badge <View> below with:
 *      <Image
 *        source={require('../../assets/images/logo.png')}
 *        style={{ width: badgeSize, height: badgeSize }}
 *        resizeMode="contain"
 *      />
 *    (or render a custom SVG / brand mark in its place).
 */

export interface BrandLogoPlaceholderProps {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
}

const SIZES = {
  sm: { box: 34, radius: 10, wordmark: 'text-lg', roof: 12, bodyW: 15, bodyH: 10, dot: 5 },
  md: { box: 42, radius: 12, wordmark: 'text-2xl', roof: 14, bodyW: 18, bodyH: 12, dot: 6 },
  lg: { box: 48, radius: 14, wordmark: 'text-3xl', roof: 16, bodyW: 20, bodyH: 14, dot: 7 },
} as const;

export function BrandLogoPlaceholder({
  size = 'sm',
  showWordmark = true,
}: BrandLogoPlaceholderProps) {
  const cfg = SIZES[size];

  return (
    <View className="flex-row items-center gap-2.5">
      {/* Placeholder Icon Container — replace this View with <Image source={require('../../assets/images/logo.png')} /> */}
      <View
        style={{
          width: cfg.box,
          height: cfg.box,
          borderRadius: cfg.radius,
          backgroundColor: '#FCEBED',
          borderWidth: 1,
          borderColor: '#F3D0D5',
        }}
        className="items-center justify-center">
        {/* Minimalist outline house + location pin mark in Burgundy #A71930 */}
        <View className="items-center justify-center">
          <View
            style={{
              width: cfg.roof,
              height: cfg.roof,
              borderTopWidth: 2.2,
              borderLeftWidth: 2.2,
              borderColor: '#A71930',
              transform: [{ rotate: '45deg' }],
              marginBottom: -cfg.roof * 0.45,
            }}
          />
          <View
            style={{
              width: cfg.bodyW,
              height: cfg.bodyH,
              borderLeftWidth: 2,
              borderRightWidth: 2,
              borderBottomWidth: 2,
              borderBottomLeftRadius: 3,
              borderBottomRightRadius: 3,
              borderColor: '#A71930',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <View
              style={{
                width: cfg.dot,
                height: cfg.dot,
                borderRadius: cfg.dot / 2,
                backgroundColor: '#A71930',
                marginTop: 1,
              }}
            />
          </View>
        </View>
      </View>

      {showWordmark && (
        <Text className={`${cfg.wordmark} font-extrabold tracking-tight`}>
          <Text style={{ color: '#242424' }}>Ghar</Text>
          <Text style={{ color: '#A71930' }}>Khoj</Text>
        </Text>
      )}
    </View>
  );
}
