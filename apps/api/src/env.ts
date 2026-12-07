import { z } from 'zod';

const DEV_FALLBACK_JWT_SECRET = 'gharkhoj-dev-jwt-secret-change-in-production';

const EnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    HOST: z.string().min(1).default('0.0.0.0'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3001),
    DATABASE_URL: z
      .string()
      .min(1)
      .default('postgres://gharkhoj:gharkhoj_dev@localhost:5432/gharkhoj'),
    DATABASE_SSL: z.enum(['true', 'false']).optional().default('false'),
    JWT_SECRET: z.string().min(16).default(DEV_FALLBACK_JWT_SECRET),
    CORS_ORIGINS: z.string().optional().default('*'),
    WHATSAPP_ACCESS_TOKEN: z.string().optional().default(''),
    WHATSAPP_PHONE_NUMBER_ID: z.string().optional().default(''),
    WHATSAPP_OTP_TEMPLATE: z.string().min(1).default('authentication'),
    UPLOAD_DIR: z.string().min(1).default('uploads'),
    S3_BUCKET: z.string().optional().default(''),
    S3_ENDPOINT: z.string().optional().default(''),
    S3_REGION: z.string().optional().default('auto'),
    S3_ACCESS_KEY_ID: z.string().optional().default(''),
    S3_SECRET_ACCESS_KEY: z.string().optional().default(''),
    S3_PUBLIC_BASE_URL: z.string().optional().default(''),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV === 'production') {
      if (data.JWT_SECRET === DEV_FALLBACK_JWT_SECRET || data.JWT_SECRET.length < 32) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['JWT_SECRET'],
          message:
            'In production, JWT_SECRET must be explicitly configured with at least 32 characters.',
        });
      }
    }
  });

export type AppEnv = z.infer<typeof EnvSchema>;

export function loadEnv(rawEnv: NodeJS.ProcessEnv = process.env): AppEnv {
  return EnvSchema.parse(rawEnv);
}
