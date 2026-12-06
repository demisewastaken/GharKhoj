import { Text, View } from 'react-native';

import type { PriceSignal } from '@/lib/listings';

const SIGNAL_STYLES: Record<PriceSignal, { label: string; bg: string; text: string }> = {
  fair_price: {
    label: 'Fair Price',
    bg: 'bg-sky-100 dark:bg-sky-950',
    text: 'text-sky-700 dark:text-sky-300',
  },
  great_deal: {
    label: 'Great Deal',
    bg: 'bg-emerald-100 dark:bg-emerald-950',
    text: 'text-emerald-700 dark:text-emerald-300',
  },
  unusually_low: {
    label: 'Unusually Low',
    bg: 'bg-amber-100 dark:bg-amber-950',
    text: 'text-amber-700 dark:text-amber-300',
  },
};

export function PriceSignalBadge({ signal }: { signal: PriceSignal }) {
  const style = SIGNAL_STYLES[signal];
  return (
    <View className={`rounded-full px-2.5 py-0.5 ${style.bg}`}>
      <Text className={`text-xs font-semibold ${style.text}`}>{style.label}</Text>
    </View>
  );
}
