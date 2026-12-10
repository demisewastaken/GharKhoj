import '../global.css';

import {
  DefaultTheme,
  Stack,
  ThemeProvider,
  usePathname,
  useRootNavigationState,
  useRouter,
} from 'expo-router';
import Head from 'expo-router/head';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef } from 'react';
import { Platform, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import AppTabs from '@/components/app-tabs';
import { ServerWakeupOverlay } from '@/components/server-wakeup-overlay';
import { BrandPalette } from '@/constants/theme';
import { ApiHealthProvider } from '@/lib/api-health';
import { AuthProvider } from '@/lib/auth';
import { ListingsProvider } from '@/lib/listings-cache';
import { SavedListingsProvider } from '@/lib/saved-listings';
import { UserLocationProvider } from '@/lib/user-location';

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rootNavigationState?.key, router]);

  return (
    <SafeAreaProvider>
      {Platform.OS === 'web' && (
        <Head>
          <meta
            name="viewport"
            content="width=device-width, initial-scale=1, viewport-fit=cover"
          />
          <meta name="apple-mobile-web-app-capable" content="yes" />
          <meta name="apple-mobile-web-app-status-bar-style" content="default" />
          <meta name="apple-mobile-web-app-title" content="GharKhoj" />
          <meta name="theme-color" content="#A71930" />
          <link rel="manifest" href="/manifest.json" />
          <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
          <link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png" />
          <link rel="icon" type="image/png" sizes="512x512" href="/icon-512.png" />
        </Head>
      )}
      <AuthProvider>
        <ApiHealthProvider>
          <ListingsProvider>
            <SavedListingsProvider>
              <UserLocationProvider>
                <ThemeProvider value={GharKhojLightTheme}>
                  <StatusBar style="dark" />
                  {Platform.OS === 'web' ? (
                    <View style={{ flex: 1, backgroundColor: '#FFF5F5' }} className="flex-1 bg-[#FFF5F5]">
                      <Stack screenOptions={{ headerShown: false, animation: 'none' }} />
                      <AppTabs />
                      <ServerWakeupOverlay />
                    </View>
                  ) : (
                    <SafeAreaView
                      edges={['top']}
                      style={{ flex: 1, backgroundColor: '#FFF5F5' }}>
                      <Stack screenOptions={{ headerShown: false, animation: 'none' }} />
                      <AppTabs />
                      <ServerWakeupOverlay />
                    </SafeAreaView>
                  )}
                </ThemeProvider>
              </UserLocationProvider>
            </SavedListingsProvider>
          </ListingsProvider>
        </ApiHealthProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
