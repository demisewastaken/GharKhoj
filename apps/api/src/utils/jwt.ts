import { SignJWT, jwtVerify } from 'jose';

export interface AccessTokenPayload {
  sub: string;
  phoneE164: string;
}

function getSecretKey(secret: string): Uint8Array {
  return new TextEncoder().encode(secret);
}

export async function signAccessToken(
  user: { id: string; phoneE164: string },
  secret: string,
): Promise<string> {
  return new SignJWT({ phoneE164: user.phoneE164 })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(getSecretKey(secret));
}

export async function verifyAccessToken(
  token: string,
  secret: string,
): Promise<AccessTokenPayload> {
  const { payload } = await jwtVerify(token, getSecretKey(secret), {
    algorithms: ['HS256'],
  });

  if (typeof payload.sub !== 'string' || typeof payload.phoneE164 !== 'string') {
    throw new Error('Invalid JWT claims');
  }

  return {
    sub: payload.sub,
    phoneE164: payload.phoneE164,
  };
}
