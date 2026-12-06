import { Text, View } from 'react-native';

import type { PriceSignal } from '@/lib/listings';

const SIGNAL_STYLES: Record<
  PriceSignal,
  { label: string; containerClass: string; textClass: string }
> = {
  fair_price: {
    label: 'Fair Price',
    containerClass: 'border border-[#EADDDD] bg-[#F7F1F1]',
    textClass: 'text-[#5C5454]',
  },
  great_deal: {
    label: 'Great Deal',
    containerClass: 'border border-[#F3D0D5] bg-[#FCEBED]',
    textClass: 'text-[#A71930]',
  },
  unusually_low: {
    label: 'Unusually Low',
    containerClass: 'border border-[#F2D5B3] bg-[#FFF5E8]',
    textClass: 'text-[#9A5210]',
  },
};

export function PriceSignalBadge({ signal }: { signal: PriceSignal }) {
  const style = SIGNAL_STYLES[signal];
  return (
    <View className={`rounded-full px-2.5 py-1 ${style.containerClass}`}>
      <Text className={`text-[11px] font-semibold ${style.textClass}`}>{style.label}</Text>
    </View>
  );
}
