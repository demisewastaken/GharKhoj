import crypto from 'node:crypto';
import type { QueryResult, QueryResultRow } from 'pg';

export interface QueryableDb {
  query<R extends QueryResultRow = QueryResultRow>(
    text: string,
    values?: unknown[],
  ): Promise<QueryResult<R>>;
}

export interface UserRecord {
  id: string;
  phone_e164: string;
  full_name: string | null;
  created_at: Date | string;
}

interface OtpRow {
  id: string;
  phone_e164: string;
  code_hash: string;
  expires_at: Date | string;
  attempts: number;
}

export interface OtpDispatchResult {
  delivery: 'whatsapp' | 'dev' | 'demo';
  deliveryMode: 'whatsapp' | 'demo';
  expiresInSeconds: number;
  devOtp?: string;
  demoOtp?: string;
}

export interface OtpConfig {
  hashSecret: string;
  whatsappAccessToken?: string;
  whatsappPhoneNumberId?: string;
  whatsappTemplateName?: string;
  nodeEnv?: string;
}

const OTP_TTL_SECONDS = 300;
const MAX_OTP_ATTEMPTS = 5;

export class OtpVerificationError extends Error {
  constructor(
    message: string,
    public readonly statusCode: 400 | 401 | 410 | 429,
    public readonly code?: string,
  ) {
    super(message);
  }
}

export class OtpService {
  constructor(
    private readonly db: QueryableDb,
    private readonly config: OtpConfig,
  ) {}

  private hashCode(phoneE164: string, code: string): string {
    return crypto
      .createHmac('sha256', this.config.hashSecret)
      .update(`${phoneE164}:${code}`)
      .digest('hex');
  }

  private safeEqualHex(a: string, b: string): boolean {
    const bufA = Buffer.from(a, 'hex');
    const bufB = Buffer.from(b, 'hex');
    if (bufA.length !== bufB.length) {
      return false;
    }
    return crypto.timingSafeEqual(bufA, bufB);
  }

  async purgeExpiredOtps(): Promise<number> {
    const result = await this.db.query(`DELETE FROM otp_codes WHERE expires_at <= NOW()`);
    return result.rowCount ?? 0;
  }

  async requestOtp(phoneE164: string): Promise<OtpDispatchResult> {
    const configuredDemoOtp = process.env.DEMO_OTP_CODE?.trim();
    const token = this.config.whatsappAccessToken?.trim();
    const phoneNumberId = this.config.whatsappPhoneNumberId?.trim();
    const hasWhatsAppCreds = Boolean(token && phoneNumberId);

    const code =
      !hasWhatsAppCreds && configuredDemoOtp && /^\d{6}$/.test(configuredDemoOtp)
        ? configuredDemoOtp
        : crypto.randomInt(100000, 1000000).toString();
    const codeHash = this.hashCode(phoneE164, code);
    const expiresAt = new Date(Date.now() + OTP_TTL_SECONDS * 1000);

    await this.purgeExpiredOtps();

    await this.db.query(
      `INSERT INTO otp_codes (phone_e164, code_hash, expires_at)
       VALUES ($1, $2, $3)`,
      [phoneE164, codeHash, expiresAt.toISOString()],
    );

    if (token && phoneNumberId) {
      await this.sendViaWhatsAppCloudApi(phoneE164, code, token, phoneNumberId);
      return {
        delivery: 'whatsapp',
        deliveryMode: 'whatsapp',
        expiresInSeconds: OTP_TTL_SECONDS,
      };
    }

    if (this.config.nodeEnv !== 'production') {
      console.log(`[DEV WHATSAPP OTP] ${phoneE164} -> ${code}`);
    }

    return {
      delivery: this.config.nodeEnv === 'production' ? 'demo' : 'dev',
      deliveryMode: 'demo',
      expiresInSeconds: OTP_TTL_SECONDS,
      demoOtp: code,
      ...(this.config.nodeEnv !== 'production' ? { devOtp: code } : {}),
    };
  }

  private async sendViaWhatsAppCloudApi(
    phoneE164: string,
    code: string,
    accessToken: string,
    phoneNumberId: string,
  ): Promise<void> {
    const recipient = phoneE164.replace(/^\+/, '');
    const templateName = this.config.whatsappTemplateName || 'authentication';
    const response = await fetch(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: recipient,
          type: 'template',
          template: {
            name: templateName,
            language: { code: 'en_US' },
            components: [
              {
                type: 'body',
                parameters: [{ type: 'text', text: code }],
              },
              {
                type: 'button',
                sub_type: 'url',
                index: '0',
                parameters: [{ type: 'text', text: code }],
              },
            ],
          },
        }),
      },
    );

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`WhatsApp Cloud API error (${response.status}): ${errorText}`);
    }
  }

  async verifyOtp(phoneE164: string, code: string, fullName?: string): Promise<UserRecord> {
    const result = await this.db.query<OtpRow>(
      `SELECT id, phone_e164, code_hash, expires_at, attempts
       FROM otp_codes
       WHERE phone_e164 = $1
       ORDER BY created_at DESC
       LIMIT 1`,
      [phoneE164],
    );

    const latest = result.rows[0];
    if (!latest) {
      throw new OtpVerificationError('No OTP requested for this phone number', 401);
    }

    const expiresAtMs = new Date(latest.expires_at).getTime();
    if (Date.now() >= expiresAtMs) {
      await this.purgeExpiredOtps();
      throw new OtpVerificationError(
        'OTP expired. Please request a new code.',
        410,
        'OTP_EXPIRED',
      );
    }

    if (latest.attempts >= MAX_OTP_ATTEMPTS) {
      throw new OtpVerificationError('Too many invalid OTP attempts. Request a new code.', 429);
    }

    const expectedHash = this.hashCode(phoneE164, code);
    if (!this.safeEqualHex(latest.code_hash, expectedHash)) {
      const nextAttempts = latest.attempts + 1;
      await this.db.query(
        `UPDATE otp_codes SET attempts = attempts + 1 WHERE id = $1`,
        [latest.id],
      );
      if (nextAttempts >= MAX_OTP_ATTEMPTS) {
        throw new OtpVerificationError('Too many invalid OTP attempts. Request a new code.', 429);
      }
      throw new OtpVerificationError('Invalid OTP code', 401);
    }

    await this.db.query(`DELETE FROM otp_codes WHERE phone_e164 = $1`, [phoneE164]);

    const trimmedName = fullName?.trim() ? fullName.trim() : null;
    const userResult = await this.db.query<UserRecord>(
      `INSERT INTO users (phone_e164, full_name)
       VALUES ($1, $2)
       ON CONFLICT (phone_e164)
       DO UPDATE SET full_name = COALESCE(EXCLUDED.full_name, users.full_name)
       RETURNING id, phone_e164, full_name, created_at`,
      [phoneE164, trimmedName],
    );

    const user = userResult.rows[0];
    if (!user) {
      throw new Error('Failed to create or load user');
    }
    return user;
  }
}
