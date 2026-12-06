import { View } from 'react-native';

export type NavTabId = 'index' | 'explore' | 'capture' | 'my-listings' | 'login';

/**
 * Crisp geometric tab icon shared between native (`app-tabs.tsx`) and web (`app-tabs.web.tsx`).
 */
export function NavIcon({ tab, active }: { tab: NavTabId; active: boolean }) {
  const color = active ? '#A71930' : '#5C5454';
  const pinInnerBg = active ? '#FCEBED' : '#FFFFFF';

  switch (tab) {
    case 'index':
      return (
        <View
          style={{
            width: 22,
            height: 22,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <View
            style={{
              width: 10,
              height: 10,
              borderTopWidth: 2,
              borderLeftWidth: 2,
              borderColor: color,
              transform: [{ rotate: '45deg' }],
              marginBottom: -4,
            }}
          />
          <View
            style={{
              width: 13,
              height: 9,
              borderLeftWidth: 1.8,
              borderRightWidth: 1.8,
              borderBottomWidth: 1.8,
              borderBottomLeftRadius: 2,
              borderBottomRightRadius: 2,
              borderColor: color,
            }}
          />
        </View>
      );

    case 'explore':
      return (
        <View
          style={{
            width: 22,
            height: 22,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <View
            style={{
              width: 13,
              height: 13,
              borderRadius: 7,
              borderWidth: 1.8,
              borderColor: color,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <View
              style={{
                width: 4,
                height: 4,
                borderRadius: 2,
                backgroundColor: color,
              }}
            />
          </View>
          <View
            style={{
              width: 5,
              height: 5,
              borderRightWidth: 1.8,
              borderBottomWidth: 1.8,
              borderColor: color,
              transform: [{ rotate: '45deg' }],
              marginTop: -3,
              backgroundColor: pinInnerBg,
            }}
          />
        </View>
      );

    case 'capture':
      return (
        <View
          style={{
            width: 22,
            height: 22,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <View
            style={{
              width: 17,
              height: 17,
              borderRadius: 5,
              borderWidth: 1.8,
              borderColor: color,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <View
              style={{
                width: 9,
                height: 1.8,
                backgroundColor: color,
                borderRadius: 1,
              }}
            />
            <View
              style={{
                position: 'absolute',
                width: 1.8,
                height: 9,
                backgroundColor: color,
                borderRadius: 1,
              }}
            />
          </View>
        </View>
      );

    case 'my-listings':
      return (
        <View
          style={{
            width: 22,
            height: 22,
            alignItems: 'center',
            justifyContent: 'center',
            gap: 3,
          }}>
          {[0, 1, 2].map((idx) => (
            <View
              key={idx}
              style={{
                width: 15,
                height: 2,
                borderRadius: 1,
                backgroundColor: color,
              }}
            />
          ))}
        </View>
      );

    case 'login':
      return (
        <View
          style={{
            width: 22,
            height: 22,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <View
            style={{
              width: 7,
              height: 7,
              borderRadius: 3.5,
              borderWidth: 1.8,
              borderColor: color,
              marginBottom: 1.5,
            }}
          />
          <View
            style={{
              width: 13,
              height: 6.5,
              borderTopLeftRadius: 6,
              borderTopRightRadius: 6,
              borderTopWidth: 1.8,
              borderLeftWidth: 1.8,
              borderRightWidth: 1.8,
              borderColor: color,
            }}
          />
        </View>
      );
  }
}
