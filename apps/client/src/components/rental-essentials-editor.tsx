import { Pressable, Text, View } from 'react-native';

import {
  CURFEW_OPTIONS,
  type ListingCategory,
  type ListingPurpose,
  WATER_SUPPLY_OPTIONS,
  type WaterSupply,
} from '@/lib/listings';

interface RentalEssentialsEditorProps {
  category?: ListingCategory;
  listingPurpose?: ListingPurpose;
  waterSupply: WaterSupply;
  onChangeWaterSupply: (value: WaterSupply) => void;
  hasInverter: boolean;
  onToggleInverter: () => void;
  hasBikeParking: boolean;
  onToggleBikeParking: () => void;
  curfewTime: string | null;
  onChangeCurfewTime: (value: string | null) => void;
}

/**
 * Shared tap-friendly pill controls for Property / Rental Essentials
 * used across both the live camera Post screen and Owner Edit modal.
 */
export function RentalEssentialsEditor({
  category = 'room_flat',
  listingPurpose = 'rent',
  waterSupply,
  onChangeWaterSupply,
  hasInverter,
  onToggleInverter,
  hasBikeParking,
  onToggleBikeParking,
  curfewTime,
  onChangeCurfewTime,
}: RentalEssentialsEditorProps) {
  const isHostel = category === 'hostel';
  const isLand = category === 'land';
  const heading = isLand
    ? 'Land Utilities & Access'
    : listingPurpose === 'sale'
      ? 'Property Features'
      : 'Nepal Rental Essentials';

  return (
    <View
      style={{
        gap: 14,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#EADDDD',
        backgroundColor: '#FFFFFF',
        padding: 14,
      }}>
      <Text
        style={{
          fontSize: 12,
          fontWeight: '800',
          letterSpacing: 0.6,
          textTransform: 'uppercase',
          color: '#A71930',
        }}>
        {heading}
      </Text>

      {/* Water Supply */}
      <View style={{ gap: 6 }}>
        <Text
          style={{
            fontSize: 11,
            fontWeight: '700',
            letterSpacing: 0.6,
            textTransform: 'uppercase',
            color: '#5C5454',
          }}>
          Water Supply
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {WATER_SUPPLY_OPTIONS.map((opt) => {
            const active = waterSupply === opt.value;
            return (
              <Pressable
                key={opt.value}
                onPress={() => onChangeWaterSupply(opt.value)}
                style={{
                  minHeight: 42,
                  justifyContent: 'center',
                  borderRadius: 999,
                  borderWidth: 1,
                  borderColor: active ? '#A71930' : '#EADDDD',
                  backgroundColor: active ? '#A71930' : '#FFFFFF',
                  paddingHorizontal: 14,
                  paddingVertical: 8,
                }}>
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: '600',
                    color: active ? '#FFFFFF' : '#242424',
                  }}>
                  {opt.shortLabel}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Power & Parking Toggles */}
      <View style={{ gap: 6 }}>
        <Text
          style={{
            fontSize: 11,
            fontWeight: '700',
            letterSpacing: 0.6,
            textTransform: 'uppercase',
            color: '#5C5454',
          }}>
          {isLand ? 'Road & Parking Access' : 'Power & Parking'}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {!isLand && (
            <Pressable
              onPress={onToggleInverter}
              style={{
                minHeight: 42,
                justifyContent: 'center',
                borderRadius: 999,
                borderWidth: 1,
                borderColor: hasInverter ? '#A71930' : '#EADDDD',
                backgroundColor: hasInverter ? '#A71930' : '#FFFFFF',
                paddingHorizontal: 14,
                paddingVertical: 8,
              }}>
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: '600',
                  color: hasInverter ? '#FFFFFF' : '#242424',
                }}>
                {hasInverter ? '✓ ⚡ Inverter / Solar' : '⚡ Inverter / Solar'}
              </Text>
            </Pressable>
          )}

          <Pressable
            onPress={onToggleBikeParking}
            style={{
              minHeight: 42,
              justifyContent: 'center',
              borderRadius: 999,
              borderWidth: 1,
              borderColor: hasBikeParking ? '#A71930' : '#EADDDD',
              backgroundColor: hasBikeParking ? '#A71930' : '#FFFFFF',
              paddingHorizontal: 14,
              paddingVertical: 8,
            }}>
            <Text
              style={{
                fontSize: 12,
                fontWeight: '600',
                color: hasBikeParking ? '#FFFFFF' : '#242424',
              }}>
              {hasBikeParking ? '✓ 🏍️ Bike Parking' : '🏍️ Bike Parking'}
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Gate Curfew (hidden for Land plots, visible for Hostel and optional for Room/Flat/House) */}
      {category !== 'land' && (
        <View style={{ gap: 6 }}>
          <Text
            style={{
              fontSize: 11,
              fontWeight: '700',
              letterSpacing: 0.6,
              textTransform: 'uppercase',
              color: '#5C5454',
            }}>
            {isHostel ? 'Hostel Gate Curfew' : 'Gate Curfew (Optional)'}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {CURFEW_OPTIONS.map((opt) => {
              const active =
                (opt === 'No Curfew' && (!curfewTime || curfewTime === 'No Curfew')) ||
                curfewTime === opt;
              return (
                <Pressable
                  key={opt}
                  onPress={() => onChangeCurfewTime(opt)}
                  style={{
                    minHeight: 42,
                    justifyContent: 'center',
                    borderRadius: 999,
                    borderWidth: 1,
                    borderColor: active ? '#A71930' : '#EADDDD',
                    backgroundColor: active ? '#A71930' : '#FFFFFF',
                    paddingHorizontal: 14,
                    paddingVertical: 8,
                  }}>
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '600',
                      color: active ? '#FFFFFF' : '#242424',
                    }}>
                    {opt}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}
    </View>
  );
}
