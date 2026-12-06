import type { Prisma, PrismaClient } from '@prisma/client';
import type { ActorType } from '../constants/enums.js';

type DbClient = PrismaClient | Prisma.TransactionClient;

const SENSITIVE_KEYS = new Set([
  'password',
  'password_hash',
  'current_password',
  'new_password',
  'token',
  'qr_token',
  'reset_token',
  'password_reset_token_hash',
  'secret',
  'session',
]);

function sanitizeMetadata(input: Record<string, unknown>): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (SENSITIVE_KEYS.has(key.toLowerCase())) {
      continue;
    }
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      clean[key] = sanitizeMetadata(value as Record<string, unknown>);
    } else {
      clean[key] = value;
    }
  }
  return clean;
}

export interface AuditInput {
  actorType: ActorType;
  actorId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
  userAgent?: string | null;
}

export async function writeAuditLog(db: DbClient, input: AuditInput): Promise<void> {
  const sanitized = input.metadata ? sanitizeMetadata(input.metadata) : {};
  await db.auditLog.create({
    data: {
      actor_type: input.actorType,
      actor_id: input.actorId ?? null,
      action: input.action,
      entity_type: input.entityType,
      entity_id: input.entityId ?? null,
      metadata: JSON.stringify(sanitized),
      ip_address: input.ipAddress ?? null,
      user_agent: input.userAgent ?? null,
    },
  });
}
