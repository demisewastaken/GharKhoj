import { usePathname, useRouter } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { NavIcon, type NavTabId } from '@/components/nav-icon';
import { getNavAccountLabel, useAuth } from '@/lib/auth';

type NavHref = '/' | '/explore' | '/capture' | '/my-listings' | '/login';

const TAB_ITEMS: ReadonlyArray<{ id: NavTabId; href: NavHref; label: string }> = [
  { id: 'index', href: '/', label: 'Listings' },
  { id: 'explore', href: '/explore', label: 'OSM Map' },
  { id: 'capture', href: '/capture', label: 'Post' },
  { id: 'my-listings', href: '/my-listings', label: 'My Listings' },
  { id: 'login', href: '/login', label: 'Account' },
];

/**
 * Native bottom navigation bar rendered alongside the root <Stack> so nested routes
 * like /listing/[id] keep the bottom bar visible cleanly without Tabs hidden-route redirects.
 */
export default function AppTabs() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const pathname = usePathname();
  const { user } = useAuth();

  function isActiveRoute(href: NavHref): boolean {
    if (href === '/') {
      return pathname === '/' || pathname === '' || pathname.startsWith('/listing/');
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  function navigateTab(href: NavHref) {
    if (href === '/' && pathname.startsWith('/listing/')) {
      router.replace('/');
      return;
    }
    if (isActiveRoute(href)) {
      return;
    }
    router.replace(href);
  }

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FFFFFF',
        borderTopWidth: 1,
        borderTopColor: '#EADDDD',
        paddingHorizontal: 2,
        paddingTop: 6,
        paddingBottom: Math.max(insets.bottom, 8),
        elevation: 8,
      }}>
      {TAB_ITEMS.map((item) => {
        const active = isActiveRoute(item.href);
        const showDot = item.id === 'login' && Boolean(user);
        const label = item.id === 'login' ? getNavAccountLabel(user) : item.label;

        return (
          <Pressable
            key={item.id}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => navigateTab(item.href)}
            style={{
              flex: 1,
              minHeight: 54,
              paddingHorizontal: 2,
              alignItems: 'center',
              justifyContent: 'center',
              paddingVertical: 2,
            }}>
            <View
              style={{
                width: '100%',
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: 12,
                paddingHorizontal: 2,
                paddingVertical: 5,
                backgroundColor: active ? '#FCEBED' : 'transparent',
              }}>
              <View style={{ position: 'relative' }}>
                <NavIcon tab={item.id} active={active} />
                {showDot && (
                  <View
                    style={{
                      position: 'absolute',
                      top: -2,
                      right: -4,
                      width: 8,
                      height: 8,
                      borderRadius: 4,
                      borderWidth: 1.5,
                      borderColor: '#FFFFFF',
                      backgroundColor: '#A71930',
                    }}
                  />
                )}
              </View>
              <Text
                numberOfLines={1}
                maxFontSizeMultiplier={1.15}
                style={{
                  marginTop: 2,
                  fontSize: 10,
                  fontWeight: active ? '700' : '500',
                  color: active ? '#A71930' : '#5C5454',
                }}>
                {label}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}
