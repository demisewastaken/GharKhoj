import { z } from 'zod';

import { NEPALI_PHONE_E164_REGEX, normalizeNepaliPhone } from '../utils/phone.js';

export const NepaliPhoneOutputSchema = z
  .string()
  .trim()
  .regex(
    NEPALI_PHONE_E164_REGEX,
    'Phone must be a valid Nepali mobile number (+97797XXXXXXXX or +97798XXXXXXXX)',
  );

export const NepaliPhoneSchema = z
  .string()
  .trim()
  .transform(normalizeNepaliPhone)
  .pipe(NepaliPhoneOutputSchema);

export const RequestOtpBodySchema = z.object({
  phoneE164: NepaliPhoneSchema,
});

export const RequestOtpResponseSchema = z.object({
  ok: z.literal(true),
  delivery: z.enum(['whatsapp', 'dev', 'demo']),
  deliveryMode: z.enum(['whatsapp', 'demo']).optional(),
  expiresInSeconds: z.number().int().positive(),
  retryAfterSeconds: z.number().int().positive(),
  devOtp: z.string().length(6).optional(),
  demoOtp: z.string().length(6).optional(),
});

export const VerifyOtpBodySchema = z.object({
  phoneE164: NepaliPhoneSchema,
  code: z.string().trim().regex(/^\d{6}$/, 'OTP code must be 6 digits'),
  fullName: z.string().trim().min(2).max(60).optional(),
});

export const UpdateProfileBodySchema = z.object({
  fullName: z.string().trim().min(2).max(60),
});

export const UserProfileSchema = z.object({
  id: z.string().uuid(),
  phoneE164: NepaliPhoneOutputSchema,
  maskedPhone: z.string(),
  phoneMasked: z.string().optional(),
  fullName: z.string().nullable(),
  createdAt: z.string(),
});

export const UpdateProfileResponseSchema = z.object({
  user: UserProfileSchema,
});

export const VerifyOtpResponseSchema = z.object({
  token: z.string().min(1),
  user: UserProfileSchema,
});
