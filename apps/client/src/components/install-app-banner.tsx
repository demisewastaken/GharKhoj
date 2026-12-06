import { useEffect, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function InstallAppBanner() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showInstructions, setShowInstructions] = useState(false);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') {
      return;
    }

    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };

    const onInstalled = () => {
      setInstalled(true);
      setDeferredPrompt(null);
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
    setShowInstructions((prev) => !prev);
  }

  return (
    <View className="gap-2 rounded-2xl border border-[#F3D0D5] bg-white p-4 shadow-sm">
      <View className="flex-row flex-wrap items-center justify-between gap-3">
        <View className="min-w-[200px] flex-1">
          <View className="flex-row items-center gap-2">
            <View className="rounded-full bg-[#FCEBED] px-2 py-0.5">
              <Text className="text-[10px] font-bold uppercase tracking-wider text-[#A71930]">
                Free PWA
              </Text>
            </View>
            <Text className="text-sm font-bold text-[#242424]">Install Android App</Text>
          </View>
          <Text className="mt-1 text-xs leading-4 text-[#5C5454]">
            Tap &quot;Add to Home Screen&quot; in your mobile browser to install GharKhoj instantly
            with zero Play Store fees.
          </Text>
        </View>
        <Pressable
          onPress={() => void handleInstallPress()}
          className="rounded-xl bg-[#A71930] px-4 py-2.5">
          <Text className="text-xs font-semibold text-white">
            {deferredPrompt ? 'Install App' : 'How to Install'}
          </Text>
        </Pressable>
      </View>

      {showInstructions && (
        <View className="rounded-xl border border-[#F3D0D5] bg-[#FCEBED] p-3">
          <Text className="text-xs leading-5 text-[#242424]">
            Android Chrome: Tap the menu icon (⋮) → &quot;Add to Home screen&quot; / &quot;Install
            app&quot;.{'\n'}iOS Safari: Tap Share (↑) → &quot;Add to Home Screen&quot;.
          </Text>
        </View>
      )}
    </View>
  );
}
