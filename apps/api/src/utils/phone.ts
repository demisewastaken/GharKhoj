export const NEPALI_PHONE_E164_REGEX = /^\+9779[78]\d{8}$/;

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
