import { Image, useWindowDimensions, View } from 'react-native';

export interface BrandLogoPlaceholderProps {
  size?: 'sm' | 'md' | 'lg';
}

const SIZES = {
  sm: { desktopW: 148, desktopH: 34, mobileW: 132, mobileH: 30 },
  md: { desktopW: 192, desktopH: 42, mobileW: 168, mobileH: 38 },
  lg: { desktopW: 224, desktopH: 48, mobileW: 196, mobileH: 44 },
} as const;

export function BrandLogoPlaceholder({ size = 'sm' }: BrandLogoPlaceholderProps) {
  const { width } = useWindowDimensions();
  const isMobile = width < 768;
  const dims = SIZES[size];
  const logoWidth = isMobile ? dims.mobileW : dims.desktopW;
  const logoHeight = isMobile ? dims.mobileH : dims.desktopH;

  return (
    <View style={{ justifyContent: 'center' }}>
      <Image
        source={require('../../assets/images/gharkhojlogo.png')}
        resizeMode="contain"
        accessibilityLabel="GharKhoj logo"
        style={{ width: logoWidth, height: logoHeight }}
      />
    </View>
  );
}
