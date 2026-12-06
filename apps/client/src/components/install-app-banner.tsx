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
    <View className="gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-900 dark:bg-emerald-950/40">
      <View className="flex-row items-center justify-between gap-3">
        <View className="flex-1">
          <Text className="text-sm font-bold text-slate-900 dark:text-white">
            Install Android App (Free PWA)
          </Text>
          <Text className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
            Tap &quot;Add to Home Screen&quot; in your mobile browser to install GharKhoj instantly
            with zero Play Store fees.
          </Text>
        </View>
        <Pressable
          onPress={() => void handleInstallPress()}
          className="rounded-xl bg-emerald-600 px-3.5 py-2">
          <Text className="text-xs font-semibold text-white">
            {deferredPrompt ? 'Install App' : 'How to Install'}
          </Text>
        </Pressable>
      </View>

      {showInstructions && (
        <View className="rounded-xl bg-white/80 p-3 dark:bg-slate-900/80">
          <Text className="text-xs leading-5 text-slate-700 dark:text-slate-200">
            Android Chrome: Tap the menu icon (⋮) → &quot;Add to Home screen&quot; / &quot;Install
            app&quot;.{'\n'}iOS Safari: Tap Share (↑) → &quot;Add to Home Screen&quot;.
          </Text>
        </View>
      )}
    </View>
  );
}
