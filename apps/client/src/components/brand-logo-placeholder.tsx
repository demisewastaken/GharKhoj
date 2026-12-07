import { Image, useWindowDimensions, View } from 'react-native';

export interface BrandLogoPlaceholderProps {
  size?: 'sm' | 'md' | 'lg';
}

const SIZES = {
  sm: { desktopW: 156, desktopH: 38, mobileW: 132, mobileH: 32 },
  md: { desktopW: 180, desktopH: 44, mobileW: 180, mobileH: 44 },
  lg: { desktopW: 216, desktopH: 52, mobileW: 196, mobileH: 48 },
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
        source={require('../../assets/images/gharkhoj-nav-logo.png')}
        resizeMode="contain"
        accessibilityLabel="GharKhoj logo"
        style={{ width: logoWidth, height: logoHeight }}
      />
    </View>
  );
}
