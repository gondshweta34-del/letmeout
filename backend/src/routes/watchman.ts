import type { Prisma } from '@prisma/client';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { GATE_ACTION_TYPES, VERIFICATION_METHODS } from '../constants/enums.js';
import { prisma } from '../db/prisma.js';
import { requireStaff } from '../middleware/auth.js';
import { writeAuditLog } from '../services/auditService.js';
import { readStoredFile } from '../services/fileStorage.js';
import { deriveQrToken, hashQrToken } from '../services/qrPassService.js';
import { AppError } from '../utils/errors.js';
import { buildPaginationMeta, paginationQuerySchema } from '../utils/pagination.js';

const verifyQuerySchema = z.object({
  pass_code: z.string().optional(),
  token: z.string().optional(),
});

function parseDateRange(fromDate?: string, toDate?: string) {
  const filter: { gte?: Date; lte?: Date } = {};
  if (fromDate) {
    const d = new Date(fromDate);
    if (!Number.isNaN(d.getTime())) filter.gte = d;
  }
  if (toDate) {
    const d = new Date(toDate);
    if (!Number.isNaN(d.getTime())) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(toDate)) {
        d.setUTCHours(23, 59, 59, 999);
      }
      filter.lte = d;
    }
  }
  return Object.keys(filter).length > 0 ? filter : undefined;
}

async function requireWatchmanForRequest(
  request: FastifyRequest,
) {
  const staff = request.staffAuth!.user;
  if (staff.role !== 'WATCHMAN') {
    throw new AppError(403, 'WATCHMAN_ONLY', 'Only Watchman role can access gate verification.');
  }
  return staff;
}

function formatWatchmanPassSummary(pass: {
  id: string;
  pass_code: string;
  pass_status: string;
  application: {
    id: string;
    reference_number: string;
    status: string;
    snapshot_student_name: string;
    snapshot_father_name: string;
    snapshot_roll_number: string | null;
    snapshot_academic_year: string;
    branch: { code: string; name: string };
    outpass_type: string;
    departure_at: Date;
    expected_return_at: Date;
    actual_exit_at: Date | null;
    actual_return_at: Date | null;
  };
  valid_from: Date;
  valid_until: Date;
  exited_at: Date | null;
  returned_at: Date | null;
}) {
  return {
    pass_id: pass.id,
    pass_code: pass.pass_code,
    pass_status: pass.pass_status,
    application: {
      id: pass.application.id,
      reference_number: pass.application.reference_number,
      status: pass.application.status,
      snapshot_student_name: pass.application.snapshot_student_name,
      snapshot_father_name: pass.application.snapshot_father_name,
      snapshot_roll_number: pass.application.snapshot_roll_number,
      snapshot_academic_year: pass.application.snapshot_academic_year,
      branch: pass.application.branch,
      outpass_type: pass.application.outpass_type,
      departure_at: pass.application.departure_at,
      expected_return_at: pass.application.expected_return_at,
      actual_exit_at: pass.application.actual_exit_at,
      actual_return_at: pass.application.actual_return_at,
    },
    valid_from: pass.valid_from,
    valid_until: pass.valid_until,
    exited_at: pass.exited_at,
    returned_at: pass.returned_at,
  };
}

export async function watchmanRoutes(app: FastifyInstance): Promise<void> {
  app.register(async (scoped) => {
    scoped.addHook('preHandler', requireStaff(['WATCHMAN']));

    // 1. Watchman Dashboard Summary
    scoped.get('/api/v1/watchman/dashboard/summary', async (request) => {
      const watchman = await requireWatchmanForRequest(request);
      const now = new Date();
      const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

      const [todayExits, todayReturns, activeExited, pendingCount] = await Promise.all([
        prisma.gateLog.count({
          where: {
            watchman_id: watchman.id,
            action_type: 'EXITED',
            recorded_at: { gte: todayStart, lte: todayEnd },
          },
        }),
        prisma.gateLog.count({
          where: {
            watchman_id: watchman.id,
            action_type: 'RETURNED',
            recorded_at: { gte: todayStart, lte: todayEnd },
          },
        }),
        prisma.qrPass.count({
          where: {
            pass_status: 'ACTIVE',
            application: { status: 'EXITED' },
          },
        }),
        prisma.qrPass.count({
          where: {
            pass_status: 'ACTIVE',
            application: { status: 'APPROVED' },
          },
        }),
      ]);

      return {
        watchman: { id: watchman.id, full_name: watchman.full_name },
        today_exits: todayExits,
        today_returns: todayReturns,
        currently_outside: activeExited,
        pending_verifications: pendingCount,
      };
    });

    // 2. Verify QR Pass (read-only check before exit/return)
    scoped.get('/api/v1/watchman/passes/verify', async (request) => {
      const watchman = await requireWatchmanForRequest(request);
      const q = verifyQuerySchema.parse(request.query);

      let qrPass = null;
      if (q.pass_code) {
        qrPass = await prisma.qrPass.findUnique({
          where: { pass_code: q.pass_code },
          include: {
            application: {
              select: {
                id: true,
                reference_number: true,
                status: true,
                snapshot_student_name: true,
                snapshot_father_name: true,
                snapshot_roll_number: true,
                snapshot_academic_year: true,
                snapshot_profile_photo_key: true,
                branch: { select: { code: true, name: true } },
                outpass_type: true,
                departure_at: true,
                expected_return_at: true,
                actual_exit_at: true,
                actual_return_at: true,
              },
            },
          },
        });
      } else if (q.token) {
        const tokenHash = hashQrToken(q.token);
        qrPass = await prisma.qrPass.findUnique({
          where: { token_hash: tokenHash },
          include: {
            application: {
              select: {
                id: true,
                reference_number: true,
                status: true,
                snapshot_student_name: true,
                snapshot_father_name: true,
                snapshot_roll_number: true,
                snapshot_academic_year: true,
                snapshot_profile_photo_key: true,
                branch: { select: { code: true, name: true } },
                outpass_type: true,
                departure_at: true,
                expected_return_at: true,
                actual_exit_at: true,
                actual_return_at: true,
              },
            },
          },
        });
      }

      if (!qrPass) {
        return {
          found: false,
          pass: null,
          allowed_action: null,
          message: 'QR pass not found or invalid token.',
        };
      }

      const now = new Date();
      const isExpired = now > qrPass.valid_until;
      const appRecord = qrPass.application;

      let allowedAction: 'CONFIRM_EXIT' | 'CONFIRM_RETURN' | null = null;
      let message = '';

      if (isExpired) {
        allowedAction = null;
        message = 'QR pass has expired and cannot be used for gate verification.';
      } else if (appRecord.status === 'APPROVED' && qrPass.pass_status === 'ACTIVE') {
        allowedAction = 'CONFIRM_EXIT';
        message = 'Pass is valid for exit confirmation.';
      } else if (appRecord.status === 'EXITED' && qrPass.pass_status === 'ACTIVE') {
        allowedAction = 'CONFIRM_RETURN';
        message = 'Pass is valid for return confirmation.';
      } else if (appRecord.status === 'RETURNED') {
        allowedAction = null;
        message = 'Student has already returned to campus.';
      } else if (appRecord.status === 'REJECTED') {
        allowedAction = null;
        message = 'Outpass application was rejected. No valid pass.';
      } else {
        allowedAction = null;
        message = `Pass status is ${appRecord.status}, no gate action available.`;
      }

      return {
        found: true,
        pass: formatWatchmanPassSummary(qrPass),
        allowed_action: allowedAction,
        message,
        student_photo_url: appRecord.snapshot_profile_photo_key
          ? `/api/v1/watchman/passes/${qrPass.id}/student-photo`
          : null,
      };
    });

    // 3. Student Photo for Visual Verification
    scoped.get(
      '/api/v1/watchman/passes/:passId/student-photo',
      async (request, reply) => {
        const watchman = await requireWatchmanForRequest(request);
        const { passId } = z.object({ passId: z.string().uuid() }).parse(request.params);

        const qrPass = await prisma.qrPass.findUnique({
          where: { id: passId },
          include: {
            application: {
              select: {
                snapshot_profile_photo_key: true,
                snapshot_student_name: true,
                status: true,
              },
            },
          },
        });

        if (!qrPass) {
          throw new AppError(404, 'PASS_NOT_FOUND', 'QR pass not found.');
        }

        const appRecord = qrPass.application;
        if (!appRecord.snapshot_profile_photo_key) {
          throw new AppError(404, 'PHOTO_NOT_FOUND', 'No student photo on record.');
        }

        const buf = await readStoredFile(appRecord.snapshot_profile_photo_key);
        const ext = appRecord.snapshot_profile_photo_key.split('.').pop()?.toLowerCase();
        const mime = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
        reply.header('Content-Type', mime);
        reply.header('X-Content-Type-Options', 'nosniff');
        reply.header('Cache-Control', 'private, no-store');
        return reply.send(buf);
      },
    );

    // 4. Confirm Exit (APPROVED -> EXITED) - atomic transaction
    scoped.post(
      '/api/v1/watchman/passes/:passId/exit',
      { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } },
      async (request) => {
        const watchman = await requireWatchmanForRequest(request);
        const body = z.object({ passId: z.string().uuid().optional() }).parse(request.body ?? {});
        const paramPassId = z.object({ passId: z.string().uuid() }).parse(request.params).passId;
        const targetPassId = body.passId ?? paramPassId;

        const now = new Date();
        const graceSetting = await prisma.systemSetting.findUnique({
          where: { key: 'pass_validity_grace_minutes' },
        });
        const graceMinutes = Number.parseInt(graceSetting?.value ?? '30', 10) || 30;

        const result = await prisma.$transaction(async (tx) => {
          const qrPass = await tx.qrPass.findUnique({
            where: { id: targetPassId },
            include: { application: true },
          });

          if (!qrPass) {
            throw new AppError(404, 'PASS_NOT_FOUND', 'QR pass not found.');
          }

          const appRecord = qrPass.application;
          if (appRecord.status !== 'APPROVED') {
            throw new AppError(
              409,
              'INVALID_APPLICATION_STATE',
              'Application must be APPROVED before exit can be confirmed.',
            );
          }

          if (qrPass.pass_status !== 'ACTIVE') {
            throw new AppError(
              409,
              'PASS_NOT_ACTIVE',
              'QR pass is not active and cannot be used for exit.',
            );
          }

          const isExpired = now > qrPass.valid_until;
          if (isExpired) {
            throw new AppError(
              409,
              'PASS_EXPIRED',
              'QR pass validity window has expired.',
            );
          }

          const [updatedApp, updatedPass] = await Promise.all([
            tx.outpassApplication.update({
              where: { id: appRecord.id },
              data: {
                status: 'EXITED',
                actual_exit_at: now,
              },
            }),
            tx.qrPass.update({
              where: { id: targetPassId },
              data: {
                pass_status: 'EXITED',
                exited_at: now,
              },
            }),
          ]);

          const gateLog = await tx.gateLog.create({
            data: {
              pass_id: targetPassId,
              application_id: appRecord.id,
              watchman_id: watchman.id,
              action_type: 'EXITED',
              verification_method: 'QR_SCAN',
              gate_name: null,
              remarks: null,
            },
          });

          await tx.notification.create({
            data: {
              recipient_student_id: appRecord.student_user_id,
              application_id: appRecord.id,
              channel: 'IN_APP',
              event_type: 'GATE_EXIT_CONFIRMED',
              title: `Exit Confirmed (${appRecord.reference_number})`,
              message: `Your campus exit was confirmed at ${now.toLocaleString()}.`,
              delivery_status: 'SENT',
            },
          });

          await writeAuditLog(tx, {
            actorType: 'WATCHMAN',
            actorId: watchman.id,
            action: 'GATE_EXIT_CONFIRMED',
            entityType: 'qr_passes',
            entityId: targetPassId,
            metadata: {
              reference_number: appRecord.reference_number,
              pass_code: qrPass.pass_code,
              verified_at: now.toISOString(),
            },
            ipAddress: request.ip,
            userAgent: request.headers['user-agent'] ?? null,
          });

          return { application: updatedApp, qr_pass: updatedPass, gate_log: gateLog };
        });

        return {
          application: {
            id: result.application.id,
            reference_number: result.application.reference_number,
            status: result.application.status,
            actual_exit_at: result.application.actual_exit_at,
          },
          qr_pass: {
            id: result.qr_pass.id,
            pass_code: result.qr_pass.pass_code,
            pass_status: result.qr_pass.pass_status,
            exited_at: result.qr_pass.exited_at,
          },
          gate_log: {
            id: result.gate_log.id,
            action_type: result.gate_log.action_type,
            recorded_at: result.gate_log.recorded_at,
          },
        };
      },
    );

    // 5. Confirm Return (EXITED -> RETURNED) - atomic transaction
    scoped.post(
      '/api/v1/watchman/passes/:passId/return',
      { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } },
      async (request) => {
        const watchman = await requireWatchmanForRequest(request);
        const body = z.object({ passId: z.string().uuid().optional() }).parse(request.body ?? {});
        const paramPassId = z.object({ passId: z.string().uuid() }).parse(request.params).passId;
        const targetPassId = body.passId ?? paramPassId;

        const now = new Date();

        const result = await prisma.$transaction(async (tx) => {
          const qrPass = await tx.qrPass.findUnique({
            where: { id: targetPassId },
            include: { application: true },
          });

          if (!qrPass) {
            throw new AppError(404, 'PASS_NOT_FOUND', 'QR pass not found.');
          }

          const appRecord = qrPass.application;
          if (appRecord.status !== 'EXITED') {
            throw new AppError(
              409,
              'INVALID_APPLICATION_STATE',
              'Application must be EXITED before return can be confirmed.',
            );
          }

          if (qrPass.pass_status !== 'EXITED') {
            throw new AppError(
              409,
              'PASS_NOT_EXITED',
              'QR pass is not in EXITED state and cannot be returned.',
            );
          }

          const [updatedApp, updatedPass] = await Promise.all([
            tx.outpassApplication.update({
              where: { id: appRecord.id },
              data: {
                status: 'RETURNED',
                actual_return_at: now,
              },
            }),
            tx.qrPass.update({
              where: { id: targetPassId },
              data: {
                pass_status: 'RETURNED',
                returned_at: now,
              },
            }),
          ]);

          const gateLog = await tx.gateLog.create({
            data: {
              pass_id: targetPassId,
              application_id: appRecord.id,
              watchman_id: watchman.id,
              action_type: 'RETURNED',
              verification_method: 'QR_SCAN',
              gate_name: null,
              remarks: null,
            },
          });

          await tx.notification.create({
            data: {
              recipient_student_id: appRecord.student_user_id,
              application_id: appRecord.id,
              channel: 'IN_APP',
              event_type: 'GATE_RETURN_CONFIRMED',
              title: `Return Confirmed (${appRecord.reference_number})`,
              message: `Your campus return was confirmed at ${now.toLocaleString()}.`,
              delivery_status: 'SENT',
            },
          });

          await writeAuditLog(tx, {
            actorType: 'WATCHMAN',
            actorId: watchman.id,
            action: 'GATE_RETURN_CONFIRMED',
            entityType: 'qr_passes',
            entityId: targetPassId,
            metadata: {
              reference_number: appRecord.reference_number,
              pass_code: qrPass.pass_code,
              verified_at: now.toISOString(),
            },
            ipAddress: request.ip,
            userAgent: request.headers['user-agent'] ?? null,
          });

          return { application: updatedApp, qr_pass: updatedPass, gate_log: gateLog };
        });

        return {
          application: {
            id: result.application.id,
            reference_number: result.application.reference_number,
            status: result.application.status,
            actual_return_at: result.application.actual_return_at,
          },
          qr_pass: {
            id: result.qr_pass.id,
            pass_code: result.qr_pass.pass_code,
            pass_status: result.qr_pass.pass_status,
            returned_at: result.qr_pass.returned_at,
          },
          gate_log: {
            id: result.gate_log.id,
            action_type: result.gate_log.action_type,
            recorded_at: result.gate_log.recorded_at,
          },
        };
      },
    );

    // 6. Watchman Exit Records
    scoped.get('/api/v1/watchman/exits', async (request) => {
      const watchman = await requireWatchmanForRequest(request);
      const q = request.query as Record<string, string | undefined>;
      const { page, limit } = paginationQuerySchema.parse(q);
      const search = q.search?.trim();

      const where: Prisma.GateLogWhereInput = {
        watchman_id: watchman.id,
        action_type: 'EXITED',
        ...(search
          ? {
              OR: [
                { qr_pass: { pass_code: { contains: search.toUpperCase() } } },
                { application: { snapshot_student_name: { contains: search } } },
              ],
            }
          : {}),
      };

      const [total, items] = await Promise.all([
        prisma.gateLog.count({ where }),
        prisma.gateLog.findMany({
          where,
          orderBy: { recorded_at: 'desc' },
          skip: (page - 1) * limit,
          take: limit,
          include: {
            qr_pass: { select: { id: true, pass_code: true, pass_status: true } },
            application: {
              select: {
                id: true,
                reference_number: true,
                snapshot_student_name: true,
                snapshot_roll_number: true,
                outpass_type: true,
                actual_exit_at: true,
              },
            },
          },
        }),
      ]);

      return {
        items: items.map((g) => ({
          id: g.id,
          pass_code: g.qr_pass.pass_code,
          pass_status: g.qr_pass.pass_status,
          reference_number: g.application.reference_number,
          student_name: g.application.snapshot_student_name,
          snapshot_roll_number: g.application.snapshot_roll_number,
          outpass_type: g.application.outpass_type,
          exited_at: g.application.actual_exit_at,
          recorded_at: g.recorded_at,
        })),
        pagination: buildPaginationMeta(page, limit, total),
      };
    });

    // 7. Watchman Return Records
    scoped.get('/api/v1/watchman/returns', async (request) => {
      const watchman = await requireWatchmanForRequest(request);
      const q = request.query as Record<string, string | undefined>;
      const { page, limit } = paginationQuerySchema.parse(q);
      const search = q.search?.trim();

      const where: Prisma.GateLogWhereInput = {
        watchman_id: watchman.id,
        action_type: 'RETURNED',
        ...(search
          ? {
              OR: [
                { qr_pass: { pass_code: { contains: search.toUpperCase() } } },
                { application: { snapshot_student_name: { contains: search } } },
              ],
            }
          : {}),
      };

      const [total, items] = await Promise.all([
        prisma.gateLog.count({ where }),
        prisma.gateLog.findMany({
          where,
          orderBy: { recorded_at: 'desc' },
          skip: (page - 1) * limit,
          take: limit,
          include: {
            qr_pass: { select: { id: true, pass_code: true, pass_status: true } },
            application: {
              select: {
                id: true,
                reference_number: true,
                snapshot_student_name: true,
                snapshot_roll_number: true,
                outpass_type: true,
                actual_return_at: true,
              },
            },
          },
        }),
      ]);

      return {
        items: items.map((g) => ({
          id: g.id,
          pass_code: g.qr_pass.pass_code,
          pass_status: g.qr_pass.pass_status,
          reference_number: g.application.reference_number,
          student_name: g.application.snapshot_student_name,
          snapshot_roll_number: g.application.snapshot_roll_number,
          outpass_type: g.application.outpass_type,
          returned_at: g.application.actual_return_at,
          recorded_at: g.recorded_at,
        })),
        pagination: buildPaginationMeta(page, limit, total),
      };
    });

    // 8. Watchman Gate History (all exit + return)
    scoped.get('/api/v1/watchman/history', async (request) => {
      const watchman = await requireWatchmanForRequest(request);
      const q = request.query as Record<string, string | undefined>;
      const { page, limit } = paginationQuerySchema.parse(q);
      const actionType = q.action_type && GATE_ACTION_TYPES.includes(q.action_type as (typeof GATE_ACTION_TYPES)[number])
        ? q.action_type
        : undefined;
      const dateRange = parseDateRange(q.from_date, q.to_date);
      const search = q.search?.trim();

      const where: Prisma.GateLogWhereInput = {
        watchman_id: watchman.id,
        ...(actionType ? { action_type: actionType } : {}),
        ...(dateRange ? { recorded_at: dateRange } : {}),
        ...(search
          ? {
              OR: [
                { qr_pass: { pass_code: { contains: search.toUpperCase() } } },
                { application: { snapshot_student_name: { contains: search } } },
              ],
            }
          : {}),
      };

      const [total, items] = await Promise.all([
        prisma.gateLog.count({ where }),
        prisma.gateLog.findMany({
          where,
          orderBy: { recorded_at: 'desc' },
          skip: (page - 1) * limit,
          take: limit,
          include: {
            qr_pass: { select: { id: true, pass_code: true, pass_status: true } },
            application: {
              select: {
                id: true,
                reference_number: true,
                snapshot_student_name: true,
                snapshot_roll_number: true,
                outpass_type: true,
                status: true,
              },
            },
          },
        }),
      ]);

      return {
        items: items.map((g) => ({
          id: g.id,
          pass_code: g.qr_pass.pass_code,
          pass_status: g.qr_pass.pass_status,
          reference_number: g.application.reference_number,
          student_name: g.application.snapshot_student_name,
          snapshot_roll_number: g.application.snapshot_roll_number,
          outpass_type: g.application.outpass_type,
          application_status: g.application.status,
          action_type: g.action_type,
          verification_method: g.verification_method,
          recorded_at: g.recorded_at,
        })),
        pagination: buildPaginationMeta(page, limit, total),
      };
    });

    // 9. Watchman Notifications
    scoped.get('/api/v1/watchman/notifications', async (request) => {
      const q = request.query as Record<string, string | undefined>;
      const { page, limit } = paginationQuerySchema.parse(q);
      const unreadOnly = q.unread_only === 'true';
      const watchman = await requireWatchmanForRequest(request);

      const where: Prisma.NotificationWhereInput = {
        recipient_staff_id: watchman.id,
        ...(unreadOnly ? { is_read: false } : {}),
      };

      const [total, unreadCount, items] = await Promise.all([
        prisma.notification.count({ where }),
        prisma.notification.count({ where: { recipient_staff_id: watchman.id, is_read: false } }),
        prisma.notification.findMany({
          where,
          orderBy: { created_at: 'desc' },
          skip: (page - 1) * limit,
          take: limit,
        }),
      ]);

      return {
        items,
        unread_count: unreadCount,
        pagination: buildPaginationMeta(page, limit, total),
      };
    });

    scoped.patch('/api/v1/watchman/notifications/:id/read', async (request) => {
      const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
      const watchman = await requireWatchmanForRequest(request);

      const existing = await prisma.notification.findUnique({ where: { id } });
      if (!existing) {
        throw new AppError(404, 'NOTIFICATION_NOT_FOUND', 'Notification not found.');
      }
      if (existing.recipient_staff_id !== watchman.id) {
        throw new AppError(403, 'FORBIDDEN', 'You can only update your own notifications.');
      }

      const notification = await prisma.notification.update({
        where: { id },
        data: { is_read: true, read_at: existing.read_at ?? new Date() },
      });
      return { notification };
    });

    scoped.post('/api/v1/watchman/notifications/read-all', async (request) => {
      const watchman = await requireWatchmanForRequest(request);
      const result = await prisma.notification.updateMany({
        where: { recipient_staff_id: watchman.id, is_read: false },
        data: { is_read: true, read_at: new Date() },
      });
      return { updated_count: result.count };
    });
  });
}