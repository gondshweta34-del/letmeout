import type { StaffUser } from '@prisma/client';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { ActorType } from '../constants/enums.js';
import { prisma } from '../db/prisma.js';
import { requireStaff, resolveActiveHodBranch } from '../middleware/auth.js';
import { writeAuditLog } from '../services/auditService.js';
import { staffLoginLimiter } from '../services/loginRateLimiter.js';
import {
  clearSessionCookie,
  createSessionToken,
  hashPassword,
  setSessionCookie,
  STAFF_COOKIE_NAME,
  verifyPassword,
  verifySessionToken,
} from '../utils/crypto.js';
import { AppError } from '../utils/errors.js';

const staffLoginSchema = z.object({
  email: z.string().trim().email('Valid email is required.').max(255).transform((v) => v.toLowerCase()),
  password: z.string().min(1, 'Password is required.').max(128),
});

const changePasswordSchema = z.object({
  current_password: z.string().min(1, 'Current password is required.').max(128),
  new_password: z.string().min(10, 'New password must be at least 10 characters.').max(128),
});

async function formatStaffResponse(staff: StaffUser) {
  let assignedBranch: { id: string; code: string; name: string } | null = null;
  if (staff.role === 'HOD') {
    const active = await resolveActiveHodBranch(staff.id);
    assignedBranch = active ? active.branch : null;
  }

  return {
    id: staff.id,
    full_name: staff.full_name,
    email: staff.email,
    role: staff.role,
    phone_number: staff.phone_number,
    is_active: staff.is_active,
    ...(staff.role === 'HOD' ? { assigned_branch: assignedBranch } : {}),
  };
}

export async function staffAuthRoutes(app: FastifyInstance): Promise<void> {
  // 1. Staff Login (ADMIN / HOD / WATCHMAN)
  app.post(
    '/api/v1/auth/login',
    {
      config: {
        rateLimit: { max: 30, timeWindow: '15 minutes' },
      },
    },
    async (request, reply) => {
      const { email, password } = staffLoginSchema.parse(request.body ?? {});
      const limiterKey = `${request.ip}:${email}`;

      const blockStatus = staffLoginLimiter.isBlocked(limiterKey);
      if (blockStatus.blocked) {
        throw new AppError(
          429,
          'RATE_LIMIT_EXCEEDED',
          `Too many failed login attempts. Try again in ${blockStatus.retryAfterSeconds} seconds.`,
        );
      }

      const staff = await prisma.staffUser.findUnique({ where: { email } });
      const passwordValid = staff ? await verifyPassword(staff.password_hash, password) : false;

      if (!staff || !staff.is_active || !passwordValid) {
        staffLoginLimiter.recordFailure(limiterKey);
        await writeAuditLog(prisma, {
          actorType: (staff?.role as ActorType) ?? 'SYSTEM',
          actorId: staff?.id ?? null,
          action: 'STAFF_LOGIN_FAILED',
          entityType: 'staff_users',
          entityId: staff?.id ?? null,
          metadata: {
            email,
            reason: !staff ? 'NOT_FOUND' : !staff.is_active ? 'INACTIVE' : 'BAD_PASSWORD',
          },
          ipAddress: request.ip,
          userAgent: request.headers['user-agent'] ?? null,
        });
        throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
      }

      staffLoginLimiter.reset(limiterKey);
      const updated = await prisma.staffUser.update({
        where: { id: staff.id },
        data: { last_login_at: new Date() },
      });

      await writeAuditLog(prisma, {
        actorType: staff.role as ActorType,
        actorId: staff.id,
        action: 'STAFF_LOGIN_SUCCESS',
        entityType: 'staff_users',
        entityId: staff.id,
        metadata: { role: staff.role },
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'] ?? null,
      });

      const token = createSessionToken('STAFF', updated.id, updated.token_version);
      setSessionCookie(reply, STAFF_COOKIE_NAME, token);

      return reply.status(200).send({
        user: await formatStaffResponse(updated),
      });
    },
  );

  // 2. Staff Logout
  app.post('/api/v1/auth/logout', async (request, reply) => {
    const payload = verifySessionToken(request.cookies[STAFF_COOKIE_NAME], 'STAFF');
    if (payload) {
      const staff = await prisma.staffUser.findUnique({ where: { id: payload.actorId } });
      if (staff) {
        await writeAuditLog(prisma, {
          actorType: staff.role as ActorType,
          actorId: staff.id,
          action: 'STAFF_LOGOUT',
          entityType: 'staff_users',
          entityId: staff.id,
          ipAddress: request.ip,
          userAgent: request.headers['user-agent'] ?? null,
        });
      }
    }
    clearSessionCookie(reply, STAFF_COOKIE_NAME);
    return reply.status(200).send({ message: 'Logged out successfully.' });
  });

  // 3. Current Staff Session
  app.get(
    '/api/v1/auth/me',
    { preHandler: requireStaff() },
    async (request) => {
      return {
        user: await formatStaffResponse(request.staffAuth!.user),
      };
    },
  );

  // 4. Staff Change Password (increments token_version and re-issues cookie)
  app.post(
    '/api/v1/auth/change-password',
    {
      preHandler: requireStaff(),
      config: { rateLimit: { max: 5, timeWindow: '15 minutes' } },
    },
    async (request, reply) => {
      const { current_password, new_password } = changePasswordSchema.parse(request.body ?? {});
      const staff = request.staffAuth!.user;

      const validCurrent = await verifyPassword(staff.password_hash, current_password);
      if (!validCurrent) {
        throw new AppError(401, 'INVALID_CREDENTIALS', 'Current password is incorrect.');
      }

      const newHash = await hashPassword(new_password);
      const updated = await prisma.staffUser.update({
        where: { id: staff.id },
        data: {
          password_hash: newHash,
          token_version: { increment: 1 },
        },
      });

      await writeAuditLog(prisma, {
        actorType: staff.role as ActorType,
        actorId: staff.id,
        action: 'STAFF_PASSWORD_CHANGED',
        entityType: 'staff_users',
        entityId: staff.id,
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'] ?? null,
      });

      const refreshedToken = createSessionToken('STAFF', updated.id, updated.token_version);
      setSessionCookie(reply, STAFF_COOKIE_NAME, refreshedToken);

      return reply.status(200).send({ message: 'Password updated successfully.' });
    },
  );
}
