import { Image, useWindowDimensions, View } from 'react-native';

/**
 * Subtle Kathmandu temple skyline backdrop anchored to the bottom-right corner.
 */
export function TempleSkylineBackdrop() {
  const { width } = useWindowDimensions();
  const isMobile = width < 768;

  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        right: 0,
        bottom: 0,
        zIndex: 0,
        overflow: 'hidden',
      }}>
      <Image
        source={require('../../assets/images/ghar_khoj_temple_skyline.png')}
        resizeMode="contain"
        pointerEvents="none"
        style={{
          width: isMobile ? 340 : 520,
          height: isMobile ? 220 : 320,
          opacity: 0.22,
        }}
      />
    </View>
  );
}
