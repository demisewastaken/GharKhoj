import '../global.css';

import { DefaultTheme, ThemeProvider, usePathname, useRootNavigationState, useRouter } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import AppTabs from '@/components/app-tabs';
import { BrandPalette } from '@/constants/theme';
import { ApiHealthProvider } from '@/lib/api-health';
import { AuthProvider } from '@/lib/auth';

SplashScreen.preventAutoHideAsync();

const GharKhojLightTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: BrandPalette.burgundy,
    background: BrandPalette.canvas,
    card: BrandPalette.white,
    text: BrandPalette.charcoal,
    border: BrandPalette.border,
    notification: BrandPalette.coral,
  },
};

export default function RootLayout() {
  const router = useRouter();
  const pathname = usePathname();
  const rootNavigationState = useRootNavigationState();
  const handledReloadRef = useRef(false);

  useEffect(() => {
    void SplashScreen.hideAsync();
  }, []);

  useEffect(() => {
    if (handledReloadRef.current || Platform.OS !== 'web') {
      return;
    }
    if (!rootNavigationState?.key) {
      return;
    }
    handledReloadRef.current = true;

    const navEntries =
      typeof performance !== 'undefined' && typeof performance.getEntriesByType === 'function'
        ? performance.getEntriesByType('navigation')
        : [];
    const firstEntry = navEntries[0] as PerformanceNavigationTiming | undefined;
    const isReload = firstEntry?.type === 'reload';

    const rawPath =
      typeof window !== 'undefined' && window.location?.pathname
        ? window.location.pathname
        : pathname;
    const normalizedPath = rawPath.replace(/\/+$/, '') || '/';

    if (isReload && normalizedPath !== '/' && normalizedPath !== '/privacy') {
      router.replace('/');
    }
  }, [pathname, rootNavigationState?.key, router]);

  return (
    <SafeAreaProvider>
      <AuthProvider>
        <ApiHealthProvider>
          <ThemeProvider value={GharKhojLightTheme}>
            <StatusBar style="dark" />
            <AppTabs />
          </ThemeProvider>
        </ApiHealthProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
