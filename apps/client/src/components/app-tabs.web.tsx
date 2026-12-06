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
        className={`rounded-xl px-3.5 py-2 ${
          isFocused ? 'bg-emerald-600' : 'bg-slate-200 dark:bg-slate-800'
        }`}>
        <Text
          className={`text-xs font-semibold sm:text-sm ${
            isFocused ? 'text-white' : 'text-slate-700 dark:text-slate-200'
          }`}>
          {children}
        </Text>
      </View>
    </Pressable>
  );
}

export function CustomTabList(props: TabListProps) {
  const insets = useSafeAreaInsets();

  return (
    <View
      {...props}
      style={{ paddingTop: Math.max(insets.top, 12) }}
      className="absolute top-0 left-0 right-0 z-10 items-center justify-center px-4 pb-2">
      <View className="w-full max-w-4xl flex-row flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white/95 px-4 py-2.5 shadow-sm dark:border-slate-800 dark:bg-slate-900/95">
        <Text className="mr-auto text-base font-bold text-slate-900 dark:text-white">
          GharKhoj
        </Text>
        {props.children}
      </View>
    </View>
  );
}
