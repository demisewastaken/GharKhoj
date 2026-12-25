import React, { useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';

export const DEFAULT_APK_DOWNLOAD_URL =
  'https://github.com/demisewastaken/GharKhoj/releases/latest/download/GharKhoj.apk';

interface InstallAppBannerProps {
  variant?: 'default' | 'compact';
}

/**
 * Web-only banner offering a direct standalone Android `.apk` download.
 * Returns `null` on native mobile runtimes.
 */
export function InstallAppBanner({ variant = 'default' }: InstallAppBannerProps) {
  const [dismissed, setDismissed] = useState(false);

  if (Platform.OS !== 'web' || dismissed) {
    return null;
  }

  const apkUrl =
    process.env.EXPO_PUBLIC_APK_DOWNLOAD_URL?.trim() || DEFAULT_APK_DOWNLOAD_URL;

  const handleDownloadApk = () => {
    if (typeof document !== 'undefined') {
      const link = document.createElement('a');
      link.href = apkUrl;
      link.setAttribute('download', 'GharKhoj.apk');
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return;
    }

    if (typeof window !== 'undefined') {
      window.location.assign(apkUrl);
    }
  };

  if (variant === 'compact') {
    return (
      <View
        style={{
          borderRadius: 16,
          borderWidth: 1,
          borderColor: '#F3D0D5',
          backgroundColor: '#FFF8F8',
          padding: 14,
          gap: 10,
        }}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: 10,
          }}>
          <View style={{ flex: 1, flexShrink: 1, gap: 4 }}>
            <View
              style={{
                alignSelf: 'flex-start',
                borderRadius: 999,
                backgroundColor: '#FCEBED',
                paddingHorizontal: 10,
                paddingVertical: 3,
              }}>
              <Text
                style={{
                  fontSize: 10,
                  fontWeight: '800',
                  letterSpacing: 0.7,
                  color: '#A71930',
                }}>
                ANDROID MOBILE APP
              </Text>
            </View>
            <Text style={{ fontSize: 15, fontWeight: '800', color: '#242424' }}>
              Better experience on mobile
            </Text>
            <Text style={{ fontSize: 13, lineHeight: 19, color: '#5C5454' }}>
              Try the GharKhoj Android app for smoother live camera capture, faster GPS lock, and
              effortless posting on the go.
            </Text>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Dismiss Android app notice"
            hitSlop={8}
            onPress={() => setDismissed(true)}
            style={{
              width: 30,
              height: 30,
              borderRadius: 15,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: '#FFFFFF',
              borderWidth: 1,
              borderColor: '#EADDDD',
            }}>
            <Text style={{ fontSize: 13, fontWeight: '700', color: '#5C5454' }}>✕</Text>
          </Pressable>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Download Android App (.apk)"
          onPress={handleDownloadApk}
          style={{
            minHeight: 42,
            alignSelf: 'flex-start',
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: 12,
            backgroundColor: '#A71930',
            paddingHorizontal: 16,
            paddingVertical: 8,
          }}>
          <Text style={{ fontSize: 13, fontWeight: '700', color: '#FFFFFF' }}>
            Download Android App (.apk)
          </Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View className="mb-4 rounded-2xl border border-[#EFE6E6] bg-white px-4 py-3.5 shadow-sm">
      <View className="flex-row flex-wrap items-center justify-between gap-3">
        <View className="min-w-[220px] flex-1">
          <View className="mb-1.5 self-start rounded-full bg-[#FCEBED] px-2.5 py-0.5">
            <Text className="text-[11px] font-bold tracking-wider text-[#A71930]">
              ANDROID APP
            </Text>
          </View>
          <Text className="text-base font-bold text-[#242424]">
            Download GharKhoj for Android
          </Text>
          <Text className="mt-0.5 text-sm leading-5 text-[#5C5454]">
            Get native CameraX live capture, instant GPS lock, and faster browsing (.apk).
          </Text>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Download GharKhoj Android APK"
          onPress={handleDownloadApk}
          className="min-h-[44px] items-center justify-center rounded-xl bg-[#A71930] px-5 py-2.5 active:bg-[#8E1428]">
          <Text className="text-sm font-semibold text-white">Download APK</Text>
        </Pressable>
      </View>

      <Text className="mt-2.5 text-xs text-[#5C5454]">
        Direct Android installer • If prompted by Chrome, tap &apos;Download anyway&apos; and allow
        install from browser.
      </Text>
    </View>
  );
}
