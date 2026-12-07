import { Image, Platform, useWindowDimensions, View } from 'react-native';

const TRIMMED_WIDTH = 1732;
const TRIMMED_HEIGHT = 346;
const SKYLINE_ASPECT_RATIO = TRIMMED_HEIGHT / TRIMMED_WIDTH;

/**
 * Kathmandu temple skyline backdrop anchored flush to the bottom-right corner
 * (and directly above the mobile web fixed bottom tab bar on small viewports).
 */
export function TempleSkylineBackdrop() {
  const { width } = useWindowDimensions();
  const isDesktop = width >= 768;

  const skylineWidth = isDesktop
    ? Math.min(Math.round(width * 0.62), 780)
    : Math.min(Math.round(width * 0.92), 420);
  const skylineHeight = Math.round(skylineWidth * SKYLINE_ASPECT_RATIO);
  const bottomOffset = Platform.OS === 'web' ? (isDesktop ? 0 : 64) : 0;

  return (
    <View
      pointerEvents="none"
      style={{
        position: Platform.OS === 'web' ? ('fixed' as never) : 'absolute',
        right: 0,
        bottom: bottomOffset,
        zIndex: 0,
        overflow: 'hidden',
        alignItems: 'flex-end',
        justifyContent: 'flex-end',
      }}>
      <Image
        source={require('../../assets/images/ghar_khoj_temple_skyline.png')}
        resizeMode="contain"
        pointerEvents="none"
        style={{
          width: skylineWidth,
          height: skylineHeight,
          opacity: 0.32,
        }}
      />
    </View>
  );
}
