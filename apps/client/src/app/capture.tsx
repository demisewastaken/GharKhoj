import { Platform, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CameraCapture } from '@/components/camera-capture';

function ShieldPhoneBadge() {
  return (
    <View className="items-center justify-center py-2">
      <View className="relative items-center justify-center">
        <View
          style={{
            width: 112,
            height: 76,
            borderRadius: 38,
            backgroundColor: '#FCEBED',
            transform: [{ rotate: '-6deg' }],
          }}
        />
        <View
          style={{
            position: 'absolute',
            width: 56,
            height: 82,
            borderRadius: 12,
            borderWidth: 2.5,
            borderColor: '#A71930',
            backgroundColor: '#FFFFFF',
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <View
            style={{
              position: 'absolute',
              top: 5,
              width: 16,
              height: 2.5,
              borderRadius: 2,
              backgroundColor: '#EADDDD',
            }}
          />
          <View
            style={{
              width: 28,
              height: 32,
              borderTopLeftRadius: 6,
              borderTopRightRadius: 6,
              borderBottomLeftRadius: 14,
              borderBottomRightRadius: 14,
              backgroundColor: '#A71930',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '800' }}>✓</Text>
          </View>
        </View>
      </View>
    </View>
  );
}

export default function CaptureScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isMobile = width < 768;

  const webTopPad = Platform.OS === 'web' ? (isMobile ? 'pt-20' : 'pt-28') : 'pt-6';
  const webBottomPad = Platform.OS === 'web' && isMobile ? 'pb-28' : 'pb-12';

  return (
    <View
      className="relative flex-1 bg-[#FAF6F6]"
      style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <View
        pointerEvents="none"
        className="absolute right-0 bottom-0 h-44 w-72 overflow-hidden opacity-75">
        <View
          style={{
            position: 'absolute',
            right: -20,
            bottom: -72,
            width: 180,
            height: 180,
            backgroundColor: '#F7DADE',
            transform: [{ rotate: '45deg' }],
            borderRadius: 12,
          }}
        />
        <View
          style={{
            position: 'absolute',
            right: 84,
            bottom: -92,
            width: 150,
            height: 150,
            backgroundColor: '#FCEBED',
            transform: [{ rotate: '45deg' }],
            borderRadius: 10,
          }}
        />
      </View>

      <ScrollView
        className="flex-1"
        contentContainerClassName={`items-center px-3.5 sm:px-4 ${webTopPad} ${webBottomPad}`}>
        <View className="w-full max-w-xl gap-5 rounded-2xl border border-[#EADDDD] bg-white p-5 shadow-sm sm:p-8">
          <View className="items-center gap-2">
            <ShieldPhoneBadge />
            <Text className="mt-1 text-center text-xl font-extrabold tracking-tight text-[#242424] sm:text-2xl">
              Post Verified Room or Hostel
            </Text>
            <Text className="max-w-md text-center text-sm leading-5 text-[#5C5454]">
              Capture live with expo-camera &lt;CameraView&gt;, GPS coordinates lock automatically
              at shutter time.
            </Text>
          </View>

          <CameraCapture />
        </View>
      </ScrollView>
    </View>
  );
}
