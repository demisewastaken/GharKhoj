export const NEPALI_PHONE_E164_REGEX = /^\+9779[78]\d{8}$/;

/**
 * Normalizes Nepali mobile numbers (+97798..., 97798..., 0097798..., 098..., 98...)
 * into strict E.164 format (+9779[78]XXXXXXXX) before validation/rate-limiting.
 */
export function normalizeNepaliPhone(raw: string): string {
  const cleaned = raw.trim().replace(/[\s()-]+/g, '');
  if (cleaned.startsWith('00977')) {
    return `+977${cleaned.slice(5)}`;
  }
  if (cleaned.startsWith('977') && /^9779[78]\d{8}$/.test(cleaned)) {
    return `+${cleaned}`;
  }
  if (/^09[78]\d{8}$/.test(cleaned)) {
    return `+977${cleaned.slice(1)}`;
  }
  if (/^9[78]\d{8}$/.test(cleaned)) {
    return `+977${cleaned}`;
  }
  return cleaned;
}

/**
 * Masks a Nepali E.164 phone number (+97798XXXXXXXX) to 98********
 * (first 2 local digits visible, remaining digits masked with *).
 */
export function maskPhone(phoneE164: string): string {
  const local = phoneE164.startsWith('+977') ? phoneE164.slice(4) : phoneE164.replace(/^\+/, '');
  if (local.length <= 2) {
    return local;
  }
  return `${local.slice(0, 2)}${'*'.repeat(local.length - 2)}`;
}

/**
 * Formats a Nepali E.164 phone number (+97798XXXXXXXX) as `+977 98XXXXXXXX`.
 */
export function formatPhoneDisplay(phoneE164: string): string {
  if (phoneE164.startsWith('+977') && phoneE164.length === 14) {
    return `+977 ${phoneE164.slice(4)}`;
  }
  return phoneE164;
}
