import { useRouter } from 'expo-router';
import {
  Tabs,
  TabList,
  TabTrigger,
  TabSlot,
  type TabTriggerSlotProps,
  type TabListProps,
} from 'expo-router/ui';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BrandLogoPlaceholder } from '@/components/brand-logo-placeholder';
import { useApiHealth } from '@/lib/api-health';
import { useAuth } from '@/lib/auth';

type NavTabId = 'index' | 'explore' | 'capture' | 'my-listings' | 'login';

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
  const { width } = useWindowDimensions();
  const isMobile = width < 768;

  return (
    <Tabs>
      <TabSlot style={{ height: '100%' }} />
      <TabList asChild>
        <CustomTabList isMobile={isMobile}>
          <TabTrigger name="index" href="/" asChild>
            <TabButton tabId="index" isMobile={isMobile}>
              Listings
            </TabButton>
          </TabTrigger>
          <TabTrigger name="explore" href="/explore" asChild>
            <TabButton tabId="explore" isMobile={isMobile}>
              OSM Map
            </TabButton>
          </TabTrigger>
          <TabTrigger name="capture" href="/capture" asChild>
            <TabButton tabId="capture" isMobile={isMobile}>
              Post
            </TabButton>
          </TabTrigger>
          <TabTrigger name="my-listings" href="/my-listings" asChild>
            <TabButton tabId="my-listings" isMobile={isMobile}>
              My Listings
            </TabButton>
          </TabTrigger>
          <TabTrigger name="login" href="/login" asChild>
            <TabButton tabId="login" isMobile={isMobile} showDot={Boolean(user)}>
              {isMobile ? 'Account' : user ? user.maskedPhone : 'Account'}
            </TabButton>
          </TabTrigger>
        </CustomTabList>
      </TabList>
    </Tabs>
  );
}

export function TabButton({
  children,
  isFocused,
  tabId,
  isMobile,
  showDot,
  ref: _ref,
  ...props
}: TabTriggerSlotProps & { tabId?: NavTabId; isMobile?: boolean; showDot?: boolean }) {
  const active = Boolean(isFocused);

  if (isMobile) {
    return (
      <Pressable {...props} className="min-h-[48px] flex-1 items-center justify-center py-1">
        <View
          className={`items-center justify-center rounded-xl px-2 py-1 ${
            active ? 'bg-[#FCEBED]' : 'bg-transparent'
          }`}>
          <View className="relative">
            {tabId ? <NavIcon tab={tabId} active={active} /> : null}
            {showDot && (
              <View className="absolute -top-0.5 -right-1 h-2 w-2 rounded-full border border-white bg-[#A71930]" />
            )}
          </View>
          <Text
            numberOfLines={1}
            className={`mt-0.5 text-[10px] ${
              active ? 'font-bold text-[#A71930]' : 'font-medium text-[#5C5454]'
            }`}>
            {children}
          </Text>
        </View>
      </Pressable>
    );
  }

  return (
    <Pressable {...props}>
      <View
        className={`min-h-[44px] justify-center rounded-full px-4 py-2 ${
          active ? 'bg-[#A71930]' : 'bg-transparent'
        }`}>
        <Text className={`text-sm font-semibold ${active ? 'text-white' : 'text-[#242424]'}`}>
          {children}
        </Text>
      </View>
    </Pressable>
  );
}

export function CustomTabList({
  isMobile,
  ...props
}: TabListProps & { isMobile?: boolean }) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { apiStatus } = useApiHealth();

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
            onPress={() => router.replace('/')}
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
          {...props}
          style={{ backgroundColor: 'rgba(255, 255, 255, 0.98)' }}
          className="pb-safe-nav fixed bottom-0 left-0 right-0 z-30 flex-row items-center border-t border-[#EADDDD] px-1 pt-1 shadow-sm">
          {props.children}
        </View>
      </>
    );
  }

  return (
    <View
      {...props}
      style={{
        paddingTop: Math.max(insets.top, 10),
        backgroundColor: 'rgba(255, 255, 255, 0.96)',
      }}
      className="fixed top-0 left-0 right-0 z-30 items-center border-b border-[#EADDDD] px-4 pb-2.5">
      <View className="w-full max-w-4xl flex-row flex-wrap items-center justify-between gap-2">
        <Pressable
          onPress={() => router.replace('/')}
          className="mr-auto min-h-[44px] justify-center py-0.5">
          <BrandLogoPlaceholder size="sm" />
        </Pressable>
        <View className="flex-row flex-wrap items-center gap-1">{props.children}</View>
      </View>
    </View>
  );
}
