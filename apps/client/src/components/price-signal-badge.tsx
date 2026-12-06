import { Text, View } from 'react-native';

import type { PriceSignal } from '@/lib/listings';

const SIGNAL_STYLES: Record<
  PriceSignal,
  {
    label: string;
    containerClass: string;
    textClass: string;
    backgroundColor: string;
    borderColor: string;
    textColor: string;
  }
> = {
  fair_price: {
    label: 'Fair Price',
    containerClass: 'border border-[#EADDDD] bg-[#F7F1F1]',
    textClass: 'text-[#5C5454]',
    backgroundColor: '#F7F1F1',
    borderColor: '#EADDDD',
    textColor: '#5C5454',
  },
  great_deal: {
    label: 'Great Deal',
    containerClass: 'border border-[#F3D0D5] bg-[#FCEBED]',
    textClass: 'text-[#A71930]',
    backgroundColor: '#FCEBED',
    borderColor: '#F3D0D5',
    textColor: '#A71930',
  },
  unusually_low: {
    label: 'Unusually Low',
    containerClass: 'border border-[#F2D5B3] bg-[#FFF5E8]',
    textClass: 'text-[#9A5210]',
    backgroundColor: '#FFF5E8',
    borderColor: '#F2D5B3',
    textColor: '#9A5210',
  },
};

export function PriceSignalBadge({ signal }: { signal: PriceSignal }) {
  const s = SIGNAL_STYLES[signal];
  return (
    <View
      style={{
        backgroundColor: s.backgroundColor,
        borderColor: s.borderColor,
        borderWidth: 1,
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 4,
      }}
      className={`rounded-full px-2.5 py-1 ${s.containerClass}`}>
      <Text
        style={{ color: s.textColor, fontSize: 11, fontWeight: '600' }}
        className={`text-[11px] font-semibold ${s.textClass}`}>
        {s.label}
      </Text>
    </View>
  );
}
