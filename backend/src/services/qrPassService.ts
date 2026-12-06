import crypto from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { env } from '../config/env.js';

const PASS_CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTVWXYZ';

export function generatePassCode(): string {
  let part1 = '';
  let part2 = '';
  for (let i = 0; i < 4; i += 1) {
    part1 += PASS_CODE_ALPHABET[crypto.randomInt(0, PASS_CODE_ALPHABET.length)];
    part2 += PASS_CODE_ALPHABET[crypto.randomInt(0, PASS_CODE_ALPHABET.length)];
  }
  return `PASS-${part1}-${part2}`;
}

export function deriveQrToken(passId: string, tokenSalt: string): string {
  const mac = crypto
    .createHmac('sha256', env.PASS_MASTER_KEY)
    .update(`${passId}:${tokenSalt}`)
    .digest('base64url');
  return `OP1.${mac}`;
}

export function hashQrToken(qrToken: string): string {
  return crypto.createHash('sha256').update(qrToken, 'utf8').digest('hex');
}

export function computeValidityWindow(
  departureAt: Date,
  expectedReturnAt: Date,
  graceMinutes: number,
): { validFrom: Date; validUntil: Date } {
  const graceMs = Math.max(0, graceMinutes) * 60_000;
  const validFrom = new Date(departureAt.getTime() - graceMs);
  const validUntil = new Date(expectedReturnAt.getTime() + graceMs);
  return { validFrom, validUntil };
}

export async function createQrPassForApprovedApplication(
  tx: Prisma.TransactionClient,
  params: {
    applicationId: string;
    issuedById: string;
    departureAt: Date;
    expectedReturnAt: Date;
    graceMinutes: number;
  },
) {
  const passId = crypto.randomUUID();
  const tokenSalt = crypto.randomBytes(16).toString('hex');
  const qrToken = deriveQrToken(passId, tokenSalt);
  const tokenHash = hashQrToken(qrToken);
  const { validFrom, validUntil } = computeValidityWindow(
    params.departureAt,
    params.expectedReturnAt,
    params.graceMinutes,
  );

  let passCode = generatePassCode();
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const clash = await tx.qrPass.findUnique({ where: { pass_code: passCode } });
    if (!clash) break;
    passCode = generatePassCode();
  }

  return tx.qrPass.create({
    data: {
      id: passId,
      application_id: params.applicationId,
      pass_code: passCode,
      token_salt: tokenSalt,
      token_hash: tokenHash,
      pass_status: 'ACTIVE',
      issued_by_id: params.issuedById,
      valid_from: validFrom,
      valid_until: validUntil,
    },
  });
}
