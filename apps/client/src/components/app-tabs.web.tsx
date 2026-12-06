import { usePathname, useRouter } from 'expo-router';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BrandLogoPlaceholder } from '@/components/brand-logo-placeholder';
import { useApiHealth } from '@/lib/api-health';
import { useAuth } from '@/lib/auth';

type NavTabId = 'index' | 'explore' | 'capture' | 'my-listings' | 'login';

type NavHref = '/' | '/explore' | '/capture' | '/my-listings' | '/login';

const NAV_ITEMS: ReadonlyArray<{ id: NavTabId; href: NavHref; label: string }> = [
  { id: 'index', href: '/', label: 'Listings' },
  { id: 'explore', href: '/explore', label: 'OSM Map' },
  { id: 'capture', href: '/capture', label: 'Post' },
  { id: 'my-listings', href: '/my-listings', label: 'My Listings' },
  { id: 'login', href: '/login', label: 'Account' },
];

function NavIcon({ tab, active }: { tab: NavTabId; active: boolean }) {
  const color = active ? '#A71930' : '#5C5454';

  switch (tab) {
    case 'index':
      return (
        <View className="h-5 w-5 items-center justify-center">
          <View
            style={{
              width: 10,
              height: 10,
              borderTopWidth: 2,
              borderLeftWidth: 2,
              borderColor: color,
              transform: [{ rotate: '45deg' }],
              marginBottom: -4,
            }}
          />
          <View
            style={{
              width: 13,
              height: 9,
              borderLeftWidth: 1.8,
              borderRightWidth: 1.8,
              borderBottomWidth: 1.8,
              borderBottomLeftRadius: 2,
              borderBottomRightRadius: 2,
              borderColor: color,
            }}
          />
        </View>
      );

    case 'explore':
      return (
        <View className="h-5 w-5 items-center justify-center">
          <View
            style={{
              width: 13,
              height: 13,
              borderRadius: 7,
              borderWidth: 1.8,
              borderColor: color,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <View
              style={{
                width: 4,
                height: 4,
                borderRadius: 2,
                backgroundColor: color,
              }}
            />
          </View>
          <View
            style={{
              width: 5,
              height: 5,
              borderRightWidth: 1.8,
              borderBottomWidth: 1.8,
              borderColor: color,
              transform: [{ rotate: '45deg' }],
              marginTop: -3,
              backgroundColor: '#FFFFFF',
            }}
          />
        </View>
      );

    case 'capture':
      return (
        <View className="h-5 w-5 items-center justify-center">
          <View
            style={{
              width: 17,
              height: 17,
              borderRadius: 5,
              borderWidth: 1.8,
              borderColor: color,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <View
              style={{
                width: 9,
                height: 1.8,
                backgroundColor: color,
                borderRadius: 1,
              }}
            />
            <View
              style={{
                position: 'absolute',
                width: 1.8,
                height: 9,
                backgroundColor: color,
                borderRadius: 1,
              }}
            />
          </View>
        </View>
      );

    case 'my-listings':
      return (
        <View className="h-5 w-5 items-center justify-center gap-[3px]">
          {[0, 1, 2].map((idx) => (
            <View
              key={idx}
              style={{
                width: 15,
                height: 2,
                borderRadius: 1,
                backgroundColor: color,
              }}
            />
          ))}
        </View>
      );

    case 'login':
      return (
        <View className="h-5 w-5 items-center justify-center">
          <View
            style={{
              width: 7,
              height: 7,
              borderRadius: 3.5,
              borderWidth: 1.8,
              borderColor: color,
              marginBottom: 1.5,
            }}
          />
          <View
            style={{
              width: 13,
              height: 6.5,
              borderTopLeftRadius: 6,
              borderTopRightRadius: 6,
              borderTopWidth: 1.8,
              borderLeftWidth: 1.8,
              borderRightWidth: 1.8,
              borderColor: color,
            }}
          />
        </View>
      );
  }
}

export default function AppTabs() {
  const { user } = useAuth();
  const { apiStatus } = useApiHealth();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const pathname = usePathname();
  const isMobile = width < 768;

  function isActiveRoute(href: NavHref): boolean {
    if (href === '/') {
      return pathname === '/' || pathname === '';
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  function navigateTab(href: NavHref) {
    if (isActiveRoute(href)) {
      return;
    }
    router.replace(href);
  }

  if (isMobile) {
    return (
      <>
        {/* Compact Sticky Mobile Top Bar */}
        <View
          style={{
            paddingTop: Math.max(insets.top, 8),
            backgroundColor: 'rgba(255, 255, 255, 0.96)',
          }}
          className="fixed top-0 left-0 right-0 z-30 flex-row items-center justify-between border-b border-[#EADDDD] px-4 pb-2.5">
          <Pressable
            onPress={() => navigateTab('/')}
            className="min-h-[44px] justify-center py-0.5">
            <BrandLogoPlaceholder size="sm" />
          </Pressable>

          <View className="flex-row items-center gap-1.5 rounded-full border border-[#EADDDD] bg-[#FAF6F6] px-2.5 py-1.5">
            <View
              className={`h-2 w-2 rounded-full ${
                apiStatus === 'online'
                  ? 'bg-[#A71930]'
                  : apiStatus === 'connecting'
                    ? 'bg-[#D64550]'
                    : 'bg-[#9A5210]'
              }`}
            />
            <Text className="text-[11px] font-semibold text-[#242424]">
              {apiStatus === 'online'
                ? 'API: online'
                : apiStatus === 'connecting'
                  ? 'Connecting...'
                  : 'API: offline'}
            </Text>
          </View>
        </View>

        {/* Fixed Bottom Tab Bar */}
        <View
          style={{ backgroundColor: 'rgba(255, 255, 255, 0.98)' }}
          className="pb-safe-nav fixed bottom-0 left-0 right-0 z-30 flex-row items-center border-t border-[#EADDDD] px-1 pt-1 shadow-sm">
          {NAV_ITEMS.map((item) => {
            const active = isActiveRoute(item.href);
            const showDot = item.id === 'login' && Boolean(user);
            return (
              <Pressable
                key={item.id}
                onPress={() => navigateTab(item.href)}
                className="min-h-[48px] flex-1 items-center justify-center py-1">
                <View
                  className={`items-center justify-center rounded-xl px-2 py-1 ${
                    active ? 'bg-[#FCEBED]' : 'bg-transparent'
                  }`}>
                  <View className="relative">
                    <NavIcon tab={item.id} active={active} />
                    {showDot && (
                      <View className="absolute -top-0.5 -right-1 h-2 w-2 rounded-full border border-white bg-[#A71930]" />
                    )}
                  </View>
                  <Text
                    numberOfLines={1}
                    className={`mt-0.5 text-[10px] ${
                      active ? 'font-bold text-[#A71930]' : 'font-medium text-[#5C5454]'
                    }`}>
                    {item.label}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      </>
    );
  }

  return (
    <View
      style={{
        paddingTop: Math.max(insets.top, 10),
        backgroundColor: 'rgba(255, 255, 255, 0.96)',
      }}
      className="fixed top-0 left-0 right-0 z-30 items-center border-b border-[#EADDDD] px-4 pb-2.5">
      <View className="w-full max-w-4xl flex-row flex-wrap items-center justify-between gap-2">
        <Pressable
          onPress={() => navigateTab('/')}
          className="mr-auto min-h-[44px] justify-center py-0.5">
          <BrandLogoPlaceholder size="sm" />
        </Pressable>
        <View className="flex-row flex-wrap items-center gap-1">
          {NAV_ITEMS.map((item) => {
            const active = isActiveRoute(item.href);
            const label = item.id === 'login' && user ? user.maskedPhone : item.label;
            return (
              <Pressable key={item.id} onPress={() => navigateTab(item.href)}>
                <View
                  className={`min-h-[44px] justify-center rounded-full px-4 py-2 ${
                    active ? 'bg-[#A71930]' : 'bg-transparent'
                  }`}>
                  <Text
                    className={`text-sm font-semibold ${
                      active ? 'text-white' : 'text-[#242424]'
                    }`}>
                    {label}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}
