import { createHash, randomBytes } from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import { env } from '../env.js';

const accessSecret = new TextEncoder().encode(env.JWT_ACCESS_SECRET);
const ISSUER = 'dietary-companion-api';
const AUDIENCE = 'dietary-companion-app';

export interface AccessPayload {
  sub: string; // user id
  role: string;
}

export async function signAccessToken(payload: AccessPayload): Promise<string> {
  return new SignJWT({ role: payload.role })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(payload.sub)
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${env.JWT_ACCESS_TTL_SECONDS}s`)
    .sign(accessSecret);
}

export async function verifyAccessToken(token: string): Promise<AccessPayload> {
  // pin the algorithm (defends against alg-confusion) and require our issuer/audience so a token minted for another service cant be replayed
  const { payload } = await jwtVerify(token, accessSecret, {
    algorithms: ['HS256'],
    issuer: ISSUER,
    audience: AUDIENCE,
  });
  if (typeof payload.sub !== 'string' || typeof payload.role !== 'string') {
    throw new Error('invalid_token_payload');
  }
  return { sub: payload.sub, role: payload.role };
}

// opaque refresh token, we store only its sha256 hash, the raw value goes to the client
export function generateRefreshToken(): { raw: string; hash: string } {
  const raw = randomBytes(48).toString('base64url');
  const hash = createHash('sha256').update(raw).digest('hex');
  return { raw, hash };
}

export function hashRefreshToken(raw: string): string {
  return createHash('sha256').update(raw).digest('hex');
}
