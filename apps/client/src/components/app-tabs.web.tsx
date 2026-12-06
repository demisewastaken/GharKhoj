import { useRouter } from 'expo-router';
import {
  Tabs,
  TabList,
  TabTrigger,
  TabSlot,
  type TabTriggerSlotProps,
  type TabListProps,
} from 'expo-router/ui';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BrandLogoPlaceholder } from '@/components/brand-logo-placeholder';
import { useAuth } from '@/lib/auth';

export default function AppTabs() {
  const { user } = useAuth();

  return (
    <Tabs>
      <TabSlot style={{ height: '100%' }} />
      <TabList asChild>
        <CustomTabList>
          <TabTrigger name="index" href="/" asChild>
            <TabButton>Listings</TabButton>
          </TabTrigger>
          <TabTrigger name="explore" href="/explore" asChild>
            <TabButton>OSM Map</TabButton>
          </TabTrigger>
          <TabTrigger name="capture" href="/capture" asChild>
            <TabButton>Post</TabButton>
          </TabTrigger>
          <TabTrigger name="my-listings" href="/my-listings" asChild>
            <TabButton>My Listings</TabButton>
          </TabTrigger>
          <TabTrigger name="login" href="/login" asChild>
            <TabButton>{user ? user.maskedPhone : 'Account'}</TabButton>
          </TabTrigger>
        </CustomTabList>
      </TabList>
    </Tabs>
  );
}

export function TabButton({ children, isFocused, ref: _ref, ...props }: TabTriggerSlotProps) {
  return (
    <Pressable {...props}>
      <View
        className={`rounded-full px-4 py-2 ${
          isFocused ? 'bg-[#A71930]' : 'bg-transparent'
        }`}>
        <Text
          className={`text-xs font-semibold sm:text-sm ${
            isFocused ? 'text-white' : 'text-[#242424]'
          }`}>
          {children}
        </Text>
      </View>
    </Pressable>
  );
}

export function CustomTabList(props: TabListProps) {
  const insets = useSafeAreaInsets();
  const router = useRouter();

  return (
    <View
      {...props}
      style={{
        paddingTop: Math.max(insets.top, 10),
        backgroundColor: 'rgba(255, 255, 255, 0.96)',
      }}
      className="absolute top-0 left-0 right-0 z-20 items-center border-b border-[#EADDDD] px-4 pb-2.5">
      <View className="w-full max-w-4xl flex-row flex-wrap items-center justify-between gap-2">
        <Pressable onPress={() => router.replace('/')} className="mr-auto py-0.5">
          <BrandLogoPlaceholder size="sm" />
        </Pressable>
        <View className="flex-row flex-wrap items-center gap-1">{props.children}</View>
      </View>
    </View>
  );
}
