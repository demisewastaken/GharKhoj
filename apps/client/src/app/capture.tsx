import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CameraCapture } from '@/components/camera-capture';

export default function CaptureScreen() {
  const insets = useSafeAreaInsets();

  return (
    <View
      className="flex-1 bg-slate-50 dark:bg-slate-950"
      style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <ScrollView className="flex-1" contentContainerClassName="items-center px-4 pt-20 pb-12">
        <View className="w-full max-w-2xl gap-4">
          <View>
            <Text className="text-xl font-bold text-slate-900 dark:text-white">
              Post Verified Room or Hostel
            </Text>
            <Text className="text-sm text-slate-600 dark:text-slate-300">
              Capture live with expo-camera &lt;CameraView&gt;. GPS coordinates lock automatically at
              shutter time.
            </Text>
          </View>
          <CameraCapture />
        </View>
      </ScrollView>
    </View>
  );
}
