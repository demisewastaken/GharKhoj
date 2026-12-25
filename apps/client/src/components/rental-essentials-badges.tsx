import { Text, View } from 'react-native';

import { resolveRentalEssentials, type RoomListing } from '@/lib/listings';

interface RentalEssentialsGridProps {
  listing: RoomListing;
}

/**
 * Compact utility pills shown on ListingCard rows.
 */
export function RentalEssentialsPills({ listing }: RentalEssentialsGridProps) {
  const { waterBadgeLabel, hasInverter, hasBikeParking, curfewTime, isNoCurfew } =
    resolveRentalEssentials(listing);

  const curfewLabel = isNoCurfew ? '🔓 No Curfew' : `🕒 Curfew: ${curfewTime}`;

  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      <View
        style={{
          backgroundColor: '#EFF6FF',
          borderWidth: 1,
          borderColor: '#BFDBFE',
          borderRadius: 999,
          paddingHorizontal: 9,
          paddingVertical: 3,
        }}>
        <Text style={{ fontSize: 11, fontWeight: '600', color: '#1D4ED8' }}>{waterBadgeLabel}</Text>
      </View>

      {hasInverter && (
        <View
          style={{
            backgroundColor: '#FEF9C3',
            borderWidth: 1,
            borderColor: '#FDE047',
            borderRadius: 999,
            paddingHorizontal: 9,
            paddingVertical: 3,
          }}>
          <Text style={{ fontSize: 11, fontWeight: '600', color: '#854D0E' }}>
            ⚡ Inverter Backup
          </Text>
        </View>
      )}

      {hasBikeParking && (
        <View
          style={{
            backgroundColor: '#F0FDF4',
            borderWidth: 1,
            borderColor: '#BBF7D0',
            borderRadius: 999,
            paddingHorizontal: 9,
            paddingVertical: 3,
          }}>
          <Text style={{ fontSize: 11, fontWeight: '600', color: '#15803D' }}>
            🏍️ Bike Parking
          </Text>
        </View>
      )}

      {(listing.category === 'hostel' || !isNoCurfew) && (
        <View
          style={{
            backgroundColor: '#FAF6F6',
            borderWidth: 1,
            borderColor: '#EADDDD',
            borderRadius: 999,
            paddingHorizontal: 9,
            paddingVertical: 3,
          }}>
          <Text style={{ fontSize: 11, fontWeight: '600', color: '#5C5454' }}>{curfewLabel}</Text>
        </View>
      )}
    </View>
  );
}

/**
 * Full 2-column structured Rental Essentials section displayed on the Listing Detail screen.
 */
export function RentalEssentialsGrid({ listing }: RentalEssentialsGridProps) {
  const { waterBadgeLabel, hasInverter, hasBikeParking, curfewTime, isNoCurfew } =
    resolveRentalEssentials(listing);

  const isLand = listing.category === 'land';
  const items = [
    {
      label: 'Water Supply',
      value: waterBadgeLabel,
      active: true,
    },
    ...(!isLand
      ? [
          {
            label: 'Power Backup',
            value: hasInverter ? '⚡ Inverter Backup' : 'Standard Grid Only',
            active: hasInverter,
          },
        ]
      : []),
    {
      label: isLand ? 'Parking / Access' : 'Parking',
      value: hasBikeParking ? '🏍️ Bike Parking' : isLand ? 'Plot Road Frontage' : 'Street / No Bike Parking',
      active: hasBikeParking,
    },
    ...(!isLand
      ? [
          {
            label: 'Gate Curfew',
            value: isNoCurfew ? '🔓 No Curfew' : `🕒 Curfew: ${curfewTime}`,
            active: isNoCurfew,
          },
        ]
      : []),
  ];

  const sectionTitle = isLand
    ? 'Land Utilities & Access'
    : listing.listingPurpose === 'sale'
      ? 'Property Features'
      : 'Rental Essentials';

  return (
    <View style={{ gap: 10, borderTopWidth: 1, borderTopColor: '#F0E6E6', paddingTop: 14 }}>
      <Text
        style={{
          fontSize: 12,
          fontWeight: '700',
          letterSpacing: 0.6,
          textTransform: 'uppercase',
          color: '#A71930',
        }}>
        {sectionTitle}
      </Text>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {items.map((item) => (
          <View
            key={item.label}
            style={{
              minWidth: 140,
              flex: 1,
              flexBasis: '45%',
              borderRadius: 12,
              borderWidth: 1,
              borderColor: item.active ? '#EADDDD' : '#F0E6E6',
              backgroundColor: item.active ? '#FAF6F6' : '#FFFFFF',
              paddingHorizontal: 12,
              paddingVertical: 10,
            }}>
            <Text
              style={{
                fontSize: 11,
                fontWeight: '700',
                letterSpacing: 0.5,
                textTransform: 'uppercase',
                color: '#5C5454',
              }}>
              {item.label}
            </Text>
            <Text
              style={{
                marginTop: 4,
                fontSize: 13,
                fontWeight: '700',
                color: item.active ? '#242424' : '#7A7171',
              }}>
              {item.value}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}
