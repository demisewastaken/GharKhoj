import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CameraCapture } from '@/components/camera-capture';
import { InstallAppBanner } from '@/components/install-app-banner';
import { TempleSkylineBackdrop } from '@/components/temple-skyline-backdrop';

function ShieldPhoneBadge() {
  return (
    <View style={{ alignItems: 'center', justifyContent: 'center', paddingVertical: 8 }}>
      <View style={{ position: 'relative', alignItems: 'center', justifyContent: 'center' }}>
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

  return (
    <View
      style={{
        position: 'relative',
        flex: 1,
        backgroundColor: '#FFF5F5',
        paddingTop: Platform.OS === 'web' ? insets.top : 0,
      }}>
      <TempleSkylineBackdrop />

      <KeyboardAvoidingView
        style={{ flex: 1, zIndex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView
          style={{ flex: 1 }}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            alignItems: 'center',
            paddingHorizontal: 14,
            paddingTop: Platform.OS === 'web' ? (isMobile ? 80 : 112) : 16,
            paddingBottom: 110,
          }}>
        <View
          className="mx-auto w-full max-w-[760px]"
          style={{
            width: '100%',
            maxWidth: 760,
            alignSelf: 'center',
            zIndex: 1,
            gap: 20,
            borderRadius: 16,
            borderWidth: 1,
            borderColor: '#EADDDD',
            backgroundColor: '#FFFFFF',
            padding: isMobile ? 18 : 28,
          }}>
          <View style={{ alignItems: 'center', gap: 8 }}>
            <ShieldPhoneBadge />
            <Text
              style={{
                marginTop: 4,
                textAlign: 'center',
                fontSize: isMobile ? 20 : 24,
                fontWeight: '800',
                color: '#242424',
              }}>
              Post Verified Property
            </Text>
            <Text
              style={{
                maxWidth: 448,
                textAlign: 'center',
                fontSize: 14,
                lineHeight: 20,
                color: '#5C5454',
              }}>
              Capture live with expo-camera &lt;CameraView&gt;, GPS coordinates lock automatically
              at shutter time.
            </Text>
          </View>

          {Platform.OS === 'web' && <InstallAppBanner variant="compact" />}

          <CameraCapture />
        </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
