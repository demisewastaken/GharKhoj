import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { Platform, TextInput, type TextInputKeyPressEvent, View } from 'react-native';

interface OtpCodeBoxesProps {
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
  onComplete?: (code: string) => void;
}

const OTP_LENGTH = 6;
const ANDROID_EMPTY_SENTINEL = '\u200B';

function toSlots(code: string): string[] {
  const digits = code.replace(/\D/g, '').slice(0, OTP_LENGTH);
  return Array.from({ length: OTP_LENGTH }, (_, idx) => digits[idx] ?? '');
}

/**
 * 6 individual rounded OTP digit boxes supporting auto-advance, Backspace step-back,
 * full-code paste/autofill, and tap-to-edit across Web and native Android.
 */
export function OtpCodeBoxes({
  value,
  onChange,
  disabled = false,
  onComplete,
}: OtpCodeBoxesProps) {
  const inputsRef = useRef<Array<ComponentRef<typeof TextInput> | null>>([]);
  const [slots, setSlots] = useState<string[]>(() => toSlots(value));
  const [focusedIndex, setFocusedIndex] = useState<number | null>(null);
  const lastStepBackRef = useRef<{ index: number; at: number }>({ index: -1, at: 0 });

  useEffect(() => {
    const joined = slots.join('');
    const normalizedProp = value.replace(/\D/g, '').slice(0, OTP_LENGTH);
    if (normalizedProp === '') {
      if (joined !== '') {
        setSlots(Array(OTP_LENGTH).fill(''));
      }
      return;
    }
    if (normalizedProp !== joined && normalizedProp.length === OTP_LENGTH) {
      setSlots(toSlots(normalizedProp));
    }
  }, [value, slots]);

  function commitSlots(nextSlots: string[], completedCheck = true) {
    setSlots(nextSlots);
    const joined = nextSlots.join('');
    onChange(joined);
    if (completedCheck && nextSlots.every((d) => /^\d$/.test(d))) {
      onComplete?.(joined);
    }
  }

  function stepBackFromEmptyBox(index: number) {
    if (index <= 0) {
      return;
    }
    const now = Date.now();
    if (
      lastStepBackRef.current.index === index &&
      now - lastStepBackRef.current.at < 80
    ) {
      return;
    }
    lastStepBackRef.current = { index, at: now };
    const next = [...slots];
    next[index - 1] = '';
    commitSlots(next, false);
    inputsRef.current[index - 1]?.focus();
  }

  function handleChangeText(index: number, rawText: string) {
    const cleaned = rawText.replace(/\D/g, '');

    // Handle Backspace / clearing current digit (including Android sentinel deletion on empty box)
    if (cleaned.length === 0) {
      if (!slots[index]) {
        if (Platform.OS === 'android' && rawText === '') {
          stepBackFromEmptyBox(index);
        }
        return;
      }
      const next = [...slots];
      next[index] = '';
      commitSlots(next, false);
      return;
    }

    // Handle paste or SMS/keyboard autofill (multiple digits)
    if (cleaned.length > 1) {
      if (cleaned.length >= OTP_LENGTH) {
        const full = cleaned.slice(0, OTP_LENGTH).split('');
        commitSlots(full, true);
        inputsRef.current[index]?.blur();
        return;
      }

      const next = [...slots];
      let cursor = index;
      for (const ch of cleaned) {
        if (cursor >= OTP_LENGTH) break;
        next[cursor] = ch;
        cursor += 1;
      }
      commitSlots(next, true);
      if (cursor < OTP_LENGTH) {
        inputsRef.current[cursor]?.focus();
      } else {
        inputsRef.current[OTP_LENGTH - 1]?.blur();
      }
      return;
    }

    // Single digit typed
    const next = [...slots];
    next[index] = cleaned;
    commitSlots(next, true);

    if (index < OTP_LENGTH - 1) {
      inputsRef.current[index + 1]?.focus();
    } else {
      inputsRef.current[index]?.blur();
    }
  }

  function handleKeyPress(index: number, event: TextInputKeyPressEvent) {
    if (event.nativeEvent.key !== 'Backspace') {
      return;
    }

    if (!slots[index] && index > 0) {
      stepBackFromEmptyBox(index);
    }
  }

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 6,
        width: '100%',
      }}>
      {slots.map((digit, index) => {
        const isFocused = focusedIndex === index;
        const androidDisplayValue =
          Platform.OS === 'android' ? digit || ANDROID_EMPTY_SENTINEL : digit;
        return (
          <TextInput
            key={`otp-box-${index}`}
            ref={(el) => {
              inputsRef.current[index] = el;
            }}
            editable={!disabled}
            value={androidDisplayValue}
            selection={
              Platform.OS === 'android' && !digit ? { start: 1, end: 1 } : undefined
            }
            onChangeText={(text) => handleChangeText(index, text)}
            onKeyPress={(e) => handleKeyPress(index, e)}
            onFocus={() => setFocusedIndex(index)}
            onBlur={() => setFocusedIndex((curr) => (curr === index ? null : curr))}
            keyboardType="number-pad"
            textContentType={index === 0 ? 'oneTimeCode' : 'none'}
            autoComplete={index === 0 ? 'one-time-code' : 'off'}
            selectTextOnFocus={Platform.OS !== 'android' || Boolean(digit)}
            accessibilityLabel={`OTP digit ${index + 1}`}
            style={{
              flex: 1,
              maxWidth: 46,
              height: 54,
              borderRadius: 12,
              borderWidth: 1.5,
              borderColor: isFocused ? '#A71930' : '#E5D4D6',
              backgroundColor: isFocused ? '#FFF5F5' : '#FAF6F6',
              textAlign: 'center',
              fontSize: 20,
              fontWeight: '700',
              color: '#1F1A1A',
              paddingHorizontal: 0,
              paddingVertical: 0,
            }}
          />
        );
      })}
    </View>
  );
}
