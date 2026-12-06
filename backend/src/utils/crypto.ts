import crypto from 'node:crypto';
import argon2 from 'argon2';
import type { FastifyReply } from 'fastify';
import { env } from '../config/env.js';

export const STUDENT_COOKIE_NAME = 'outpass_student_session';
export const STAFF_COOKIE_NAME = 'outpass_staff_session';
export const SESSION_TTL_SECONDS = 8 * 60 * 60;

// Unambiguous uppercase characters excluding 0, O, 1, I, L (and U)
const LOGIN_CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTVWXYZ';

export interface SessionTokenPayload {
  actorType: 'STUDENT' | 'STAFF';
  actorId: string;
  tokenVersion: number;
  iat: number;
  exp: number;
}

export async function hashPassword(plainPassword: string): Promise<string> {
  return argon2.hash(plainPassword, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1,
  });
}

export async function verifyPassword(hash: string, plainPassword: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, plainPassword);
  } catch {
    return false;
  }
}

export function generateStudentLoginCode(year = new Date().getUTCFullYear()): string {
  let suffix = '';
  for (let i = 0; i < 6; i += 1) {
    suffix += LOGIN_CODE_ALPHABET[crypto.randomInt(0, LOGIN_CODE_ALPHABET.length)];
  }
  return `STU-${year}-${suffix}`;
}

function signPayload(encodedPayload: string): string {
  return crypto
    .createHmac('sha256', env.SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');
}

export function createSessionToken(
  actorType: 'STUDENT' | 'STAFF',
  actorId: string,
  tokenVersion: number,
): string {
  const now = Math.floor(Date.now() / 1000);
  const payload: SessionTokenPayload = {
    actorType,
    actorId,
    tokenVersion,
    iat: now,
    exp: now + SESSION_TTL_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = signPayload(encoded);
  return `${encoded}.${signature}`;
}

export function verifySessionToken(
  token: string | undefined,
  expectedActorType: 'STUDENT' | 'STAFF',
): SessionTokenPayload | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [encoded, signature] = parts;
  if (!encoded || !signature) return null;

  const expectedSig = signPayload(encoded);
  const sigBuf = Buffer.from(signature, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8'),
    ) as Partial<SessionTokenPayload>;

    if (
      parsed.actorType !== expectedActorType ||
      typeof parsed.actorId !== 'string' ||
      typeof parsed.tokenVersion !== 'number' ||
      typeof parsed.exp !== 'number'
    ) {
      return null;
    }

    const now = Math.floor(Date.now() / 1000);
    if (parsed.exp <= now) {
      return null;
    }

    return parsed as SessionTokenPayload;
  } catch {
    return null;
  }
}

export function setSessionCookie(
  reply: FastifyReply,
  cookieName: typeof STUDENT_COOKIE_NAME | typeof STAFF_COOKIE_NAME,
  token: string,
): void {
  reply.setCookie(cookieName, token, {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  });
}

export function clearSessionCookie(
  reply: FastifyReply,
  cookieName: typeof STUDENT_COOKIE_NAME | typeof STAFF_COOKIE_NAME,
): void {
  reply.clearCookie(cookieName, {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: 'lax',
    path: '/',
  });
}
