import { type BottomTabBarProps, Tabs } from 'expo-router/tabs';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { NavIcon, type NavTabId } from '@/components/nav-icon';
import { getNavAccountLabel, useAuth } from '@/lib/auth';

const TAB_ITEMS: ReadonlyArray<{ id: NavTabId; label: string }> = [
  { id: 'index', label: 'Listings' },
  { id: 'explore', label: 'OSM Map' },
  { id: 'capture', label: 'Post' },
  { id: 'my-listings', label: 'My Listings' },
  { id: 'login', label: 'Account' },
];

function NativeBottomTabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const currentRouteName = state.routes[state.index]?.name;

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FFFFFF',
        borderTopWidth: 1,
        borderTopColor: '#EADDDD',
        paddingHorizontal: 4,
        paddingTop: 6,
        paddingBottom: Math.max(insets.bottom, 8),
        elevation: 8,
      }}>
      {TAB_ITEMS.map((item) => {
        const active = currentRouteName === item.id;
        const route = state.routes.find((r) => r.name === item.id);
        const showDot = item.id === 'login' && Boolean(user);
        const label = item.id === 'login' ? getNavAccountLabel(user) : item.label;

        return (
          <Pressable
            key={item.id}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => {
              if (!route) return;
              const event = emitter.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });
              if (!active && !event.defaultPrevented) {
                navigateToTab(route.key);
              }
            }}
            style={{
              flex: 1,
              minHeight: 54,
              alignItems: 'center',
              justifyContent: 'center',
              paddingVertical: 2,
            }}>
            <View
              style={{
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: 12,
                paddingHorizontal: 10,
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
                style={{
                  marginTop: 2,
                  fontSize: 11,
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

export default function AppTabs() {
  return (
    <Tabs
      backBehavior="history"
      screenOptions={{
        headerShown: false,
        animation: 'none',
      }}
      tabBar={(props) => <NativeBottomTabBar {...props} />}>
      <Tabs.Screen name="index" options={{ title: 'Listings' }} />
      <Tabs.Screen name="explore" options={{ title: 'OSM Map' }} />
      <Tabs.Screen name="capture" options={{ title: 'Post' }} />
      <Tabs.Screen name="my-listings" options={{ title: 'My Listings' }} />
      <Tabs.Screen name="login" options={{ title: 'Account' }} />
      <Tabs.Screen name="listing/[id]" options={{ href: null }} />
      <Tabs.Screen name="privacy" options={{ href: null }} />
    </Tabs>
  );
}
