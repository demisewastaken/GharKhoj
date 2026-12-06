import { useEffect, useState } from 'react';
import { Modal, Platform, Pressable, Text, View } from 'react-native';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function isStandaloneMode(): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined') {
    return false;
  }
  const matchStandalone =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  const navigatorStandalone = Boolean(
    (window.navigator as Navigator & { standalone?: boolean }).standalone,
  );
  return matchStandalone || navigatorStandalone;
}

export function InstallAppBanner() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showInstructionsModal, setShowInstructionsModal] = useState(false);
  const [installed, setInstalled] = useState(() => isStandaloneMode());

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') {
      return;
    }

    if (isStandaloneMode()) {
      setInstalled(true);
      return;
    }

    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };

    const onInstalled = () => {
      setInstalled(true);
      setDeferredPrompt(null);
      setShowInstructionsModal(false);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (Platform.OS !== 'web' || installed) {
    return null;
  }

  async function handleInstallPress() {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setInstalled(true);
      }
      setDeferredPrompt(null);
      return;
    }
    setShowInstructionsModal(true);
  }

  return (
    <>
      <View className="gap-2 rounded-2xl border border-[#F3D0D5] bg-white p-4 shadow-sm">
        <View className="flex-row flex-wrap items-center justify-between gap-3">
          <View className="min-w-[200px] flex-1">
            <View className="flex-row items-center gap-2">
              <View className="rounded-full bg-[#FCEBED] px-2.5 py-0.5">
                <Text className="text-[10px] font-bold uppercase tracking-wider text-[#A71930]">
                  Install App
                </Text>
              </View>
              <Text className="text-sm font-bold text-[#242424]">Add GharKhoj to Home Screen</Text>
            </View>
            <Text className="mt-1 text-xs leading-4 text-[#5C5454]">
              Get full-screen, app-like speed on your phone directly from your mobile browser.
            </Text>
          </View>
          <Pressable
            onPress={() => void handleInstallPress()}
            className="min-h-[44px] items-center justify-center rounded-xl bg-[#A71930] px-4 py-2.5">
            <Text className="text-xs font-semibold text-white">
              {deferredPrompt ? 'Install App' : 'How to Install'}
            </Text>
          </Pressable>
        </View>
      </View>

      <Modal
        visible={showInstructionsModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowInstructionsModal(false)}>
        <Pressable
          onPress={() => setShowInstructionsModal(false)}
          className="flex-1 justify-end bg-black/40 p-4 sm:items-center sm:justify-center">
          <Pressable
            onPress={(e) => e.stopPropagation()}
            className="w-full max-w-md gap-4 rounded-2xl border border-[#EADDDD] bg-white p-5 shadow-lg">
            <View className="flex-row items-center justify-between">
              <View className="rounded-full bg-[#FCEBED] px-3 py-1">
                <Text className="text-[11px] font-bold uppercase tracking-wider text-[#A71930]">
                  Add to Home Screen
                </Text>
              </View>
              <Pressable
                onPress={() => setShowInstructionsModal(false)}
                className="min-h-[44px] min-w-[44px] items-center justify-center rounded-xl">
                <Text className="text-base font-bold text-[#5C5454]">✕</Text>
              </Pressable>
            </View>

            <Text className="text-lg font-extrabold text-[#242424]">
              Install GharKhoj on Your Phone
            </Text>

            <View className="gap-3 rounded-xl border border-[#F3D0D5] bg-[#FCEBED] p-4">
              <View className="flex-row items-start gap-3">
                <View className="h-6 w-6 items-center justify-center rounded-full bg-[#A71930]">
                  <Text className="text-xs font-bold text-white">1</Text>
                </View>
                <Text className="flex-1 text-sm leading-5 text-[#242424]">
                  <Text className="font-bold">1. Tap Share (⍐)</Text> in your browser bar (or the
                  menu <Text className="font-bold">⋮</Text> in Chrome).
                </Text>
              </View>

              <View className="flex-row items-start gap-3">
                <View className="h-6 w-6 items-center justify-center rounded-full bg-[#A71930]">
                  <Text className="text-xs font-bold text-white">2</Text>
                </View>
                <Text className="flex-1 text-sm leading-5 text-[#242424]">
                  <Text className="font-bold">2. Tap &quot;Add to Home Screen&quot;</Text> (or
                  &quot;Install app&quot;) to launch GharKhoj full-screen.
                </Text>
              </View>
            </View>

            <Pressable
              onPress={() => setShowInstructionsModal(false)}
              className="min-h-[44px] items-center justify-center rounded-xl bg-[#A71930] py-3">
              <Text className="text-sm font-bold text-white">Got it</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}
