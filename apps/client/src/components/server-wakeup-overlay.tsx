import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  Platform,
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BrandLogoPlaceholder } from '@/components/brand-logo-placeholder';
import { useApiHealth } from '@/lib/api-health';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

const WAKEUP_STAGES = [
  { id: 'api', label: 'Connecting to GharKhoj Cloud API', startSec: 0, doneSec: 6 },
  {
    id: 'render-pg',
    label: 'Waking Render instance & PostgreSQL database',
    startSec: 6,
    doneSec: 22,
  },
  { id: 'sync', label: 'Syncing verified Nepal rooms & GPS pins', startSec: 22, doneSec: Infinity },
] as const;

function formatElapsedMinSec(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function ServerWakeupOverlay() {
  const { status, elapsedSeconds, attemptCount, dismissedWakeup, retryNow, dismissWakeup } =
    useApiHealth();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isCompact = width < 480;

  const shouldShow = (status === 'waking' || status === 'offline') && !dismissedWakeup;
  const [isMounted, setIsMounted] = useState(shouldShow);
  const [trackWidth, setTrackWidth] = useState(280);

  const fadeAnim = useRef(new Animated.Value(shouldShow ? 1 : 0)).current;
  const pulseAnim = useRef(new Animated.Value(0)).current;
  const progressAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let active = true;

    if (shouldShow) {
      setIsMounted(true);
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 240,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE_DRIVER,
      }).start();
      return () => {
        active = false;
      };
    }

    if (!isMounted) {
      return;
    }

    const fallbackUnmount = setTimeout(() => {
      if (active) {
        setIsMounted(false);
      }
    }, 300);

    Animated.timing(fadeAnim, {
      toValue: 0,
      duration: 260,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start(() => {
      clearTimeout(fallbackUnmount);
      if (active) {
        setIsMounted(false);
      }
    });

    return () => {
      active = false;
      clearTimeout(fallbackUnmount);
    };
  }, [shouldShow, isMounted, fadeAnim]);

  useEffect(() => {
    if (!isMounted || status !== 'waking') {
      pulseAnim.setValue(0);
      progressAnim.setValue(0);
      return;
    }

    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1400,
          easing: Easing.out(Easing.ease),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0,
          duration: 0,
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]),
    );

    const progressLoop = Animated.loop(
      Animated.timing(progressAnim, {
        toValue: 1,
        duration: 1650,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
    );

    pulseLoop.start();
    progressLoop.start();

    return () => {
      pulseLoop.stop();
      progressLoop.stop();
    };
  }, [isMounted, status, pulseAnim, progressAnim]);

  if (!isMounted) {
    return null;
  }

  const isOffline = status === 'offline';
  const runnerWidth = Math.max(72, Math.round(trackWidth * 0.38));

  const pulseScale = pulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.58],
  });
  const pulseOpacity = pulseAnim.interpolate({
    inputRange: [0, 0.25, 1],
    outputRange: [0.65, 0.45, 0],
  });
  const runnerTranslateX = progressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-runnerWidth, trackWidth],
  });

  return (
    <Animated.View
      pointerEvents={shouldShow ? 'auto' : 'none'}
      accessibilityViewIsModal={shouldShow}
      style={{
        position: 'absolute',
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        zIndex: 9999,
        elevation: 24,
        backgroundColor: '#FFF5F5',
        opacity: fadeAnim,
      }}>
      {/* Soft Architectural Blush & Mountain Backdrop */}
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: -90,
          right: -70,
          width: 280,
          height: 280,
          borderRadius: 140,
          backgroundColor: '#FCEBED',
          opacity: 0.75,
        }}
      />
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          bottom: 40,
          left: -90,
          width: 240,
          height: 240,
          borderRadius: 120,
          backgroundColor: '#FCEBED',
          opacity: 0.55,
        }}
      />
      <Image
        source={require('../../assets/images/ghar_khoj_mountain_panorama.png')}
        resizeMode="contain"
        pointerEvents="none"
        style={{
          position: 'absolute',
          bottom: 0,
          right: 0,
          width: isCompact ? 340 : 540,
          height: isCompact ? 130 : 210,
          opacity: 0.16,
        }}
      />

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          flexGrow: 1,
          alignItems: 'center',
          justifyContent: 'center',
          paddingTop: Math.max(insets.top, 20),
          paddingBottom: Math.max(insets.bottom, 24),
          paddingHorizontal: 14,
          gap: 14,
        }}
        keyboardShouldPersistTaps="handled">
        {/* Main Elevated White Wake-Up Card */}
        <View
          style={{
            width: '92%',
            maxWidth: 440,
            borderRadius: 24,
            borderWidth: 1,
            borderColor: '#EADDDD',
            backgroundColor: '#FFFFFF',
            overflow: 'hidden',
            shadowColor: '#A71930',
            shadowOffset: { width: 0, height: 10 },
            shadowOpacity: 0.08,
            shadowRadius: 24,
            elevation: 8,
          }}>
          <View style={{ height: 5, width: '100%', backgroundColor: '#A71930' }} />

          <View style={{ padding: isCompact ? 22 : 28, alignItems: 'center', gap: 18 }}>
            {/* Brand Header */}
            <View style={{ alignItems: 'center', gap: 8 }}>
              <BrandLogoPlaceholder size="md" />
              <Text
                style={{
                  fontSize: 10.5,
                  fontWeight: '800',
                  letterSpacing: 1.4,
                  color: '#A71930',
                  textAlign: 'center',
                }}>
                FIND YOUR PLACE. FIND YOUR HOME.
              </Text>
            </View>

            {/* Animated Pulse Beacon */}
            <View
              style={{
                width: 64,
                height: 64,
                alignItems: 'center',
                justifyContent: 'center',
                marginTop: 2,
              }}>
              {!isOffline && (
                <Animated.View
                  style={{
                    position: 'absolute',
                    width: 48,
                    height: 48,
                    borderRadius: 24,
                    backgroundColor: '#FCEBED',
                    borderWidth: 1.5,
                    borderColor: '#F3C7CE',
                    opacity: pulseOpacity,
                    transform: [{ scale: pulseScale }],
                  }}
                />
              )}
              <View
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: 24,
                  backgroundColor: isOffline ? '#FEF3C7' : '#FCEBED',
                  borderWidth: 1.5,
                  borderColor: isOffline ? '#FDE68A' : '#F3C7CE',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                {/* Crisp Geometric Server / Database Stack Icon */}
                <View style={{ gap: 3.5, alignItems: 'center' }}>
                  {[0, 1, 2].map((bar) => (
                    <View
                      key={bar}
                      style={{
                        width: 20,
                        height: 4.5,
                        borderRadius: 2.5,
                        backgroundColor: isOffline ? '#B45309' : '#A71930',
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'flex-end',
                        paddingRight: 2.5,
                      }}>
                      <View
                        style={{
                          width: 2,
                          height: 2,
                          borderRadius: 1,
                          backgroundColor: '#FFFFFF',
                        }}
                      />
                    </View>
                  ))}
                </View>
              </View>
            </View>

            {/* Heading & Reassuring Copy */}
            <View style={{ gap: 8, alignItems: 'center' }}>
              <Text
                style={{
                  fontSize: 21,
                  fontWeight: '800',
                  color: '#1F1A1A',
                  textAlign: 'center',
                  letterSpacing: -0.2,
                }}>
                {isOffline
                  ? 'Connection Taking Longer Than Usual'
                  : 'Waking Up Server & Database'}
              </Text>
              <Text
                style={{
                  fontSize: 14,
                  lineHeight: 21,
                  color: '#5C4F51',
                  textAlign: 'center',
                }}>
                {isOffline
                  ? 'The Render backend did not respond within 75 seconds. Check your internet connection or tap Retry Connection—you can also preview cached listings below.'
                  : "Our cloud server spins down during quiet hours to conserve energy. Waking up the Render server and PostgreSQL database usually takes 20–40 seconds—you'll enter GharKhoj automatically as soon as it's ready."}
              </Text>
            </View>

            {/* Indeterminate Burgundy Progress Bar */}
            <View
              onLayout={(event) => {
                const measured = Math.round(event.nativeEvent.layout.width);
                if (measured > 0 && measured !== trackWidth) {
                  setTrackWidth(measured);
                }
              }}
              style={{
                width: '100%',
                height: 6,
                borderRadius: 999,
                backgroundColor: '#F3E6E8',
                overflow: 'hidden',
              }}>
              {isOffline ? (
                <View
                  style={{
                    width: '100%',
                    height: '100%',
                    borderRadius: 999,
                    backgroundColor: '#F59E0B',
                  }}
                />
              ) : (
                <Animated.View
                  style={{
                    width: runnerWidth,
                    height: '100%',
                    borderRadius: 999,
                    backgroundColor: '#A71930',
                    transform: [{ translateX: runnerTranslateX }],
                  }}
                />
              )}
            </View>

            {/* Dynamic 3-Stage Checklist */}
            <View
              style={{
                width: '100%',
                borderRadius: 16,
                borderWidth: 1,
                borderColor: '#F0E4E5',
                backgroundColor: '#FAF6F6',
                padding: 14,
                gap: 10,
              }}>
              {WAKEUP_STAGES.map((stage) => {
                const isDone = !isOffline && elapsedSeconds >= stage.doneSec;
                const isActive =
                  !isOffline &&
                  elapsedSeconds >= stage.startSec &&
                  elapsedSeconds < stage.doneSec;

                return (
                  <View
                    key={stage.id}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 10,
                    }}>
                    <View
                      style={{
                        width: 22,
                        height: 22,
                        borderRadius: 11,
                        alignItems: 'center',
                        justifyContent: 'center',
                        borderWidth: isDone || isActive ? 0 : 1.5,
                        borderColor: '#D6C7C9',
                        backgroundColor: isDone
                          ? '#DCFCE7'
                          : isActive
                            ? '#FCEBED'
                            : '#FFFFFF',
                      }}>
                      {isDone ? (
                        <Text style={{ fontSize: 12, fontWeight: '800', color: '#15803D' }}>
                          ✓
                        </Text>
                      ) : isActive ? (
                        <View
                          style={{
                            width: 8,
                            height: 8,
                            borderRadius: 4,
                            backgroundColor: '#A71930',
                          }}
                        />
                      ) : (
                        <View
                          style={{
                            width: 6,
                            height: 6,
                            borderRadius: 3,
                            backgroundColor: '#D6C7C9',
                          }}
                        />
                      )}
                    </View>
                    <Text
                      style={{
                        flex: 1,
                        flexShrink: 1,
                        fontSize: 13,
                        fontWeight: isActive ? '700' : isDone ? '600' : '500',
                        color: isActive ? '#1F1A1A' : isDone ? '#15803D' : '#7A6E70',
                      }}>
                      {stage.label}
                    </Text>
                  </View>
                );
              })}
            </View>

            {/* Elapsed Timer Pill */}
            <View
              style={{
                borderRadius: 999,
                borderWidth: 1,
                borderColor: isOffline ? '#FDE68A' : '#EADDDD',
                backgroundColor: isOffline ? '#FFFBEB' : '#FAF6F6',
                paddingHorizontal: 14,
                paddingVertical: 6,
              }}>
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: '600',
                  fontFamily: Platform.select({
                    ios: 'Menlo',
                    android: 'monospace',
                    default: 'monospace',
                  }),
                  fontVariant: ['tabular-nums'],
                  color: isOffline ? '#B45309' : '#5C4F51',
                }}>
                {`Elapsed: ${formatElapsedMinSec(elapsedSeconds)} • ${
                  isOffline
                    ? `Timed out (${attemptCount} checks)`
                    : 'Auto-checking...'
                }`}
              </Text>
            </View>

            {/* Offline Retry CTA */}
            {isOffline && (
              <Pressable
                onPress={retryNow}
                style={{
                  width: '100%',
                  minHeight: 46,
                  borderRadius: 12,
                  backgroundColor: '#A71930',
                  alignItems: 'center',
                  justifyContent: 'center',
                  paddingVertical: 12,
                  paddingHorizontal: 18,
                }}>
                <Text style={{ fontSize: 14, fontWeight: '700', color: '#FFFFFF' }}>
                  Retry Connection
                </Text>
              </Pressable>
            )}
          </View>
        </View>

        {/* Non-Blocking Preview Escape Hatch */}
        <Pressable
          onPress={dismissWakeup}
          style={{
            minHeight: 44,
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: 18,
            paddingVertical: 10,
            borderRadius: 999,
          }}>
          <Text
            style={{
              fontSize: 13,
              fontWeight: '700',
              color: '#A71930',
              textAlign: 'center',
            }}>
            Browse Preview Listings While Waiting →
          </Text>
        </Pressable>
      </ScrollView>
    </Animated.View>
  );
}
