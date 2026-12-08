import { View } from 'react-native';

interface HeartIconProps {
  filled: boolean;
  size?: number;
  color?: string;
  innerBg?: string;
}

/**
 * Pure React Native geometric heart icon (no SVG dependency) that renders identically
 * on native Android and Web at any size.
 */
export function HeartIcon({
  filled,
  size = 18,
  color = '#1F1A1A',
  innerBg = '#FFFFFF',
}: HeartIconProps) {
  const unit = Math.max(8, Math.round(size * 0.56));
  const strokeWidth = Math.max(1.5, Number((size * 0.1).toFixed(1)));
  const fillBg = filled ? color : innerBg;

  return (
    <View
      style={{
        width: size,
        height: size,
        alignItems: 'center',
        justifyContent: 'center',
        paddingTop: Math.round(size * 0.08),
      }}>
      <View
        style={{
          width: unit,
          height: unit,
          position: 'relative',
          transform: [{ rotate: '-45deg' }],
        }}>
        <View
          style={{
            position: 'absolute',
            top: -unit / 2,
            left: 0,
            width: unit,
            height: unit,
            borderRadius: unit / 2,
            backgroundColor: fillBg,
            borderWidth: filled ? 0 : strokeWidth,
            borderColor: color,
          }}
        />
        <View
          style={{
            position: 'absolute',
            top: 0,
            left: unit / 2,
            width: unit,
            height: unit,
            borderRadius: unit / 2,
            backgroundColor: fillBg,
            borderWidth: filled ? 0 : strokeWidth,
            borderColor: color,
          }}
        />
        <View
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: unit,
            height: unit,
            backgroundColor: fillBg,
            borderLeftWidth: filled ? 0 : strokeWidth,
            borderBottomWidth: filled ? 0 : strokeWidth,
            borderColor: color,
          }}
        />
      </View>
    </View>
  );
}
