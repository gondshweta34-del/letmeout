import type { Prisma } from '@prisma/client';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import {
  APPLICATION_STATUSES,
  GATE_ACTION_TYPES,
  OUTPASS_TYPES,
} from '../constants/enums.js';
import { prisma } from '../db/prisma.js';
import {
  type ActiveHodBranchInfo,
  requireStaff,
  resolveActiveHodBranch,
} from '../middleware/auth.js';
import { writeAuditLog } from '../services/auditService.js';
import { readStoredFile } from '../services/fileStorage.js';
import { createQrPassForApprovedApplication } from '../services/qrPassService.js';
import { AppError } from '../utils/errors.js';
import { buildPaginationMeta, paginationQuerySchema } from '../utils/pagination.js';

const approveSchema = z.object({
  remarks: z
    .string()
    .trim()
    .max(500, 'Remarks must be 500 characters or fewer.')
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

const rejectSchema = z.object({
  rejection_reason: z
    .string()
    .trim()
    .min(5, 'Rejection reason is mandatory and must be at least 5 characters.')
    .max(500, 'Rejection reason must be 500 characters or fewer.'),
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

async function requireActiveHodBranchForRequest(
  request: FastifyRequest,
): Promise<ActiveHodBranchInfo> {
  const staff = request.staffAuth!.user;
  const active = await resolveActiveHodBranch(staff.id);
  if (!active) {
    throw new AppError(
      403,
      'HOD_NO_ACTIVE_BRANCH',
      'No active branch is currently assigned to your HOD account.',
    );
  }
  return active;
}

async function assertApplicationInHodBranch(
  applicationId: string,
  hodUserId: string,
  activeBranchId: string,
  request: FastifyRequest,
) {
  const appRecord = await prisma.outpassApplication.findUnique({
    where: { id: applicationId },
    include: {
      branch: { select: { id: true, code: true, name: true } },
      assigned_hod: { select: { id: true, full_name: true } },
      reviewed_by: { select: { id: true, full_name: true } },
      attachments: true,
      qr_pass: {
        select: {
          id: true,
          pass_code: true,
          pass_status: true,
          issued_at: true,
          valid_from: true,
          valid_until: true,
          exited_at: true,
          returned_at: true,
          revoked_at: true,
        },
      },
      gate_logs: {
        orderBy: { recorded_at: 'asc' },
        include: { watchman: { select: { id: true, full_name: true } } },
      },
    },
  });

  if (!appRecord) {
    throw new AppError(404, 'APPLICATION_NOT_FOUND', 'Outpass application not found.');
  }

  if (appRecord.branch_id !== activeBranchId) {
    await writeAuditLog(prisma, {
      actorType: 'HOD',
      actorId: hodUserId,
      action: 'CROSS_BRANCH_ACCESS_DENIED',
      entityType: 'outpass_applications',
      entityId: applicationId,
      metadata: {
        hod_active_branch_id: activeBranchId,
        target_branch_id: appRecord.branch_id,
        path: request.url,
      },
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'] ?? null,
    });
    throw new AppError(
      403,
      'CROSS_BRANCH_ACCESS_DENIED',
      'Access denied: this application belongs to another branch.',
    );
  }

  return appRecord;
}

function formatHodApplication(a: {
  id: string;
  reference_number: string;
  status: string;
  outpass_type: string;
  snapshot_student_name: string;
  snapshot_father_name: string;
  snapshot_academic_year: string;
  snapshot_roll_number: string | null;
  snapshot_mobile_number: string | null;
  snapshot_profile_photo_key: string | null;
  branch: { id: string; code: string; name: string };
  assigned_hod?: { id: string; full_name: string };
  reviewed_by?: { id: string; full_name: string } | null;
  reason: string;
  destination: string | null;
  departure_at: Date;
  expected_return_at: Date;
  actual_exit_at: Date | null;
  actual_return_at: Date | null;
  rejection_reason: string | null;
  reviewed_at: Date | null;
  created_at: Date;
  attachments: Array<{
    id: string;
    original_filename: string;
    mime_type: string;
    size_bytes: number;
    uploaded_at: Date;
  }>;
  qr_pass: {
    id: string;
    pass_code: string;
    pass_status: string;
    issued_at: Date;
    valid_from: Date;
    valid_until: Date;
    exited_at: Date | null;
    returned_at: Date | null;
    revoked_at: Date | null;
  } | null;
}) {
  return {
    id: a.id,
    reference_number: a.reference_number,
    status: a.status,
    outpass_type: a.outpass_type,
    snapshot_student_name: a.snapshot_student_name,
    snapshot_father_name: a.snapshot_father_name,
    snapshot_academic_year: a.snapshot_academic_year,
    snapshot_roll_number: a.snapshot_roll_number,
    snapshot_mobile_number: a.snapshot_mobile_number,
    snapshot_profile_photo_url: a.snapshot_profile_photo_key
      ? `/api/v1/hod/applications/${a.id}/snapshot-photo`
      : null,
    branch: a.branch,
    assigned_hod: a.assigned_hod,
    reviewed_by: a.reviewed_by ?? null,
    reason: a.reason,
    destination: a.destination,
    departure_at: a.departure_at,
    expected_return_at: a.expected_return_at,
    actual_exit_at: a.actual_exit_at,
    actual_return_at: a.actual_return_at,
    rejection_reason: a.rejection_reason,
    reviewed_at: a.reviewed_at,
    created_at: a.created_at,
    attachments: a.attachments.map((att) => ({
      id: att.id,
      original_filename: att.original_filename,
      mime_type: att.mime_type,
      size_bytes: att.size_bytes,
      uploaded_at: att.uploaded_at,
      download_url: `/api/v1/hod/applications/${a.id}/attachments/${att.id}`,
    })),
    qr_pass_summary: a.qr_pass,
  };
}

export async function hodRoutes(app: FastifyInstance): Promise<void> {
  app.register(async (scoped) => {
    scoped.addHook('preHandler', requireStaff(['HOD']));

    // 1. HOD Dashboard Summary (strictly active branch scoped)
    scoped.get('/api/v1/hod/dashboard/summary', async (request) => {
      const activeBranch = await requireActiveHodBranchForRequest(request);
      const branchId = activeBranch.branch.id;

      const [statusGroups, pendingPreview, recentGateLogs] = await Promise.all([
        prisma.outpassApplication.groupBy({
          by: ['status'],
          where: { branch_id: branchId },
          _count: { _all: true },
        }),
        prisma.outpassApplication.findMany({
          where: { branch_id: branchId, status: 'PENDING' },
          orderBy: { created_at: 'asc' },
          take: 5,
          include: {
            branch: { select: { id: true, code: true, name: true } },
            attachments: true,
            qr_pass: {
              select: {
                id: true,
                pass_code: true,
                pass_status: true,
                issued_at: true,
                valid_from: true,
                valid_until: true,
                exited_at: true,
                returned_at: true,
                revoked_at: true,
              },
            },
          },
        }),
        prisma.gateLog.findMany({
          where: { application: { branch_id: branchId } },
          orderBy: { recorded_at: 'desc' },
          take: 10,
          include: {
            watchman: { select: { id: true, full_name: true } },
            qr_pass: { select: { id: true, pass_code: true } },
            application: {
              select: {
                id: true,
                reference_number: true,
                snapshot_student_name: true,
                snapshot_roll_number: true,
                outpass_type: true,
              },
            },
          },
        }),
      ]);

      const countsByStatus: Record<string, number> = {
        PENDING: 0,
        APPROVED: 0,
        REJECTED: 0,
        EXITED: 0,
        RETURNED: 0,
      };
      for (const g of statusGroups) {
        countsByStatus[g.status] = g._count._all;
      }

      return {
        assigned_branch: activeBranch.branch,
        counts_by_status: countsByStatus,
        pending_preview: pendingPreview.map(formatHodApplication),
        recent_gate_activity: recentGateLogs,
      };
    });

    // 2. Branch-Scoped Applications Feed (including Pending GSAP Swipe Deck)
    scoped.get('/api/v1/hod/applications', async (request) => {
      const activeBranch = await requireActiveHodBranchForRequest(request);
      const q = request.query as Record<string, string | undefined>;
      const { page, limit } = paginationQuerySchema.parse(q);

      const status =
        q.status && APPLICATION_STATUSES.includes(q.status as (typeof APPLICATION_STATUSES)[number])
          ? q.status
          : undefined;
      const outpassType =
        q.outpass_type && OUTPASS_TYPES.includes(q.outpass_type as (typeof OUTPASS_TYPES)[number])
          ? q.outpass_type
          : undefined;
      const dateRange = parseDateRange(q.from_date, q.to_date);
      const search = q.search?.trim();

      const where: Prisma.OutpassApplicationWhereInput = {
        branch_id: activeBranch.branch.id,
        ...(status ? { status } : {}),
        ...(outpassType ? { outpass_type: outpassType } : {}),
        ...(dateRange ? { created_at: dateRange } : {}),
        ...(search
          ? {
              OR: [
                { reference_number: { contains: search.toUpperCase() } },
                { snapshot_student_name: { contains: search } },
                { snapshot_roll_number: { contains: search } },
              ],
            }
          : {}),
      };

      const [total, items] = await Promise.all([
        prisma.outpassApplication.count({ where }),
        prisma.outpassApplication.findMany({
          where,
          orderBy: status === 'PENDING' ? { created_at: 'asc' } : { created_at: 'desc' },
          skip: (page - 1) * limit,
          take: limit,
          include: {
            branch: { select: { id: true, code: true, name: true } },
            assigned_hod: { select: { id: true, full_name: true } },
            reviewed_by: { select: { id: true, full_name: true } },
            attachments: true,
            qr_pass: {
              select: {
                id: true,
                pass_code: true,
                pass_status: true,
                issued_at: true,
                valid_from: true,
                valid_until: true,
                exited_at: true,
                returned_at: true,
                revoked_at: true,
              },
            },
          },
        }),
      ]);

      return {
        items: items.map(formatHodApplication),
        pagination: buildPaginationMeta(page, limit, total),
      };
    });

    // 3. Branch-Scoped Application Detail
    scoped.get('/api/v1/hod/applications/:id', async (request) => {
      const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
      const activeBranch = await requireActiveHodBranchForRequest(request);
      const hod = request.staffAuth!.user;

      const appRecord = await assertApplicationInHodBranch(
        id,
        hod.id,
        activeBranch.branch.id,
        request,
      );

      const formatted = formatHodApplication(appRecord);
      return {
        application: formatted,
        attachments: formatted.attachments,
        qr_pass_summary: formatted.qr_pass_summary,
        gate_logs: appRecord.gate_logs,
      };
    });

    // 4. Branch-Scoped Snapshot Photo Stream
    scoped.get('/api/v1/hod/applications/:id/snapshot-photo', async (request, reply) => {
      const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
      const activeBranch = await requireActiveHodBranchForRequest(request);
      const hod = request.staffAuth!.user;

      const appRecord = await assertApplicationInHodBranch(
        id,
        hod.id,
        activeBranch.branch.id,
        request,
      );

      if (!appRecord.snapshot_profile_photo_key) {
        throw new AppError(404, 'PHOTO_NOT_FOUND', 'Snapshot photo not found.');
      }

      const buf = await readStoredFile(appRecord.snapshot_profile_photo_key);
      const ext = appRecord.snapshot_profile_photo_key.split('.').pop()?.toLowerCase();
      const mime = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
      reply.header('Content-Type', mime);
      reply.header('X-Content-Type-Options', 'nosniff');
      reply.header('Cache-Control', 'private, no-store');
      return reply.send(buf);
    });

    // 5. Branch-Scoped Attachment Download
    scoped.get('/api/v1/hod/applications/:id/attachments/:attachmentId', async (request, reply) => {
      const { id, attachmentId } = z
        .object({ id: z.string().uuid(), attachmentId: z.string().uuid() })
        .parse(request.params);
      const activeBranch = await requireActiveHodBranchForRequest(request);
      const hod = request.staffAuth!.user;

      await assertApplicationInHodBranch(id, hod.id, activeBranch.branch.id, request);

      const att = await prisma.applicationAttachment.findFirst({
        where: { id: attachmentId, application_id: id },
      });
      if (!att) {
        throw new AppError(404, 'ATTACHMENT_NOT_FOUND', 'Attachment not found.');
      }

      const buf = await readStoredFile(att.storage_key);
      const safeName = att.original_filename.replace(/["\r\n]/g, '_');
      reply.header('Content-Type', att.mime_type);
      reply.header('Content-Disposition', `attachment; filename="${safeName}"`);
      reply.header('X-Content-Type-Options', 'nosniff');
      reply.header('Cache-Control', 'private, no-store');
      return reply.send(buf);
    });

    // 6. Approve PENDING Application & Atomically Generate QR Pass
    scoped.post(
      '/api/v1/hod/applications/:id/approve',
      { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } },
      async (request) => {
        const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
        const { remarks } = approveSchema.parse(request.body ?? {});
        const activeBranch = await requireActiveHodBranchForRequest(request);
        const hod = request.staffAuth!.user;

        const appRecord = await assertApplicationInHodBranch(
          id,
          hod.id,
          activeBranch.branch.id,
          request,
        );

        const graceSetting = await prisma.systemSetting.findUnique({
          where: { key: 'pass_validity_grace_minutes' },
        });
        const graceMinutes = Number.parseInt(graceSetting?.value ?? '30', 10) || 30;
        const reviewedAt = new Date();

        const { qrPass } = await prisma.$transaction(async (tx) => {
          const updated = await tx.outpassApplication.updateMany({
            where: {
              id,
              branch_id: activeBranch.branch.id,
              status: 'PENDING',
            },
            data: {
              status: 'APPROVED',
              reviewed_by_id: hod.id,
              reviewed_at: reviewedAt,
            },
          });

          if (updated.count !== 1) {
            throw new AppError(
              409,
              'INVALID_APPLICATION_STATE',
              'Application is no longer PENDING and cannot be approved.',
            );
          }

          const createdPass = await createQrPassForApprovedApplication(tx, {
            applicationId: id,
            issuedById: hod.id,
            departureAt: appRecord.departure_at,
            expectedReturnAt: appRecord.expected_return_at,
            graceMinutes,
          });

          await tx.notification.create({
            data: {
              recipient_student_id: appRecord.student_user_id,
              application_id: id,
              channel: 'IN_APP',
              event_type: 'APPLICATION_APPROVED',
              title: `Outpass Approved (${appRecord.reference_number})`,
              message: `Your outpass request was approved by ${hod.full_name}. Digital QR pass ${createdPass.pass_code} is ready.`,
              delivery_status: 'SENT',
            },
          });

          await writeAuditLog(tx, {
            actorType: 'HOD',
            actorId: hod.id,
            action: 'OUTPASS_APPROVED',
            entityType: 'outpass_applications',
            entityId: id,
            metadata: {
              reference_number: appRecord.reference_number,
              branch_id: activeBranch.branch.id,
              pass_id: createdPass.id,
              pass_code: createdPass.pass_code,
              ...(remarks ? { remarks } : {}),
            },
            ipAddress: request.ip,
            userAgent: request.headers['user-agent'] ?? null,
          });

          return { qrPass: createdPass };
        });

        return {
          application: {
            id: appRecord.id,
            reference_number: appRecord.reference_number,
            status: 'APPROVED',
            reviewed_at: reviewedAt,
          },
          qr_pass: {
            id: qrPass.id,
            pass_code: qrPass.pass_code,
            pass_status: qrPass.pass_status,
            valid_from: qrPass.valid_from,
            valid_until: qrPass.valid_until,
          },
        };
      },
    );

    // 7. Reject PENDING Application (Mandatory rejection_reason >= 5 chars; NEVER creates qr_passes)
    scoped.post(
      '/api/v1/hod/applications/:id/reject',
      { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } },
      async (request) => {
        const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
        const { rejection_reason } = rejectSchema.parse(request.body ?? {});
        const activeBranch = await requireActiveHodBranchForRequest(request);
        const hod = request.staffAuth!.user;

        const appRecord = await assertApplicationInHodBranch(
          id,
          hod.id,
          activeBranch.branch.id,
          request,
        );

        const reviewedAt = new Date();

        await prisma.$transaction(async (tx) => {
          const updated = await tx.outpassApplication.updateMany({
            where: {
              id,
              branch_id: activeBranch.branch.id,
              status: 'PENDING',
            },
            data: {
              status: 'REJECTED',
              rejection_reason,
              reviewed_by_id: hod.id,
              reviewed_at: reviewedAt,
            },
          });

          if (updated.count !== 1) {
            throw new AppError(
              409,
              'INVALID_APPLICATION_STATE',
              'Application is no longer PENDING and cannot be rejected.',
            );
          }

          await tx.notification.create({
            data: {
              recipient_student_id: appRecord.student_user_id,
              application_id: id,
              channel: 'IN_APP',
              event_type: 'APPLICATION_REJECTED',
              title: `Outpass Rejected (${appRecord.reference_number})`,
              message: `Your outpass request was rejected by ${hod.full_name}. Reason: ${rejection_reason}`,
              delivery_status: 'SENT',
            },
          });

          await writeAuditLog(tx, {
            actorType: 'HOD',
            actorId: hod.id,
            action: 'OUTPASS_REJECTED',
            entityType: 'outpass_applications',
            entityId: id,
            metadata: {
              reference_number: appRecord.reference_number,
              branch_id: activeBranch.branch.id,
              rejection_reason,
            },
            ipAddress: request.ip,
            userAgent: request.headers['user-agent'] ?? null,
          });
        });

        return {
          application: {
            id: appRecord.id,
            reference_number: appRecord.reference_number,
            status: 'REJECTED',
            rejection_reason,
            reviewed_at: reviewedAt,
          },
        };
      },
    );

    // 8. Branch-Scoped Gate Activity
    scoped.get('/api/v1/hod/gate-activity', async (request) => {
      const activeBranch = await requireActiveHodBranchForRequest(request);
      const q = request.query as Record<string, string | undefined>;
      const { page, limit } = paginationQuerySchema.parse(q);
      const actionType =
        q.action_type && GATE_ACTION_TYPES.includes(q.action_type as (typeof GATE_ACTION_TYPES)[number])
          ? q.action_type
          : undefined;
      const dateRange = parseDateRange(q.from_date, q.to_date);
      const search = q.search?.trim();

      const where: Prisma.GateLogWhereInput = {
        application: {
          branch_id: activeBranch.branch.id,
          ...(search
            ? {
                OR: [
                  { reference_number: { contains: search.toUpperCase() } },
                  { snapshot_student_name: { contains: search } },
                  { snapshot_roll_number: { contains: search } },
                ],
              }
            : {}),
        },
        ...(actionType ? { action_type: actionType } : {}),
        ...(dateRange ? { recorded_at: dateRange } : {}),
      };

      const [total, items] = await Promise.all([
        prisma.gateLog.count({ where }),
        prisma.gateLog.findMany({
          where,
          orderBy: { recorded_at: 'desc' },
          skip: (page - 1) * limit,
          take: limit,
          include: {
            watchman: { select: { id: true, full_name: true } },
            qr_pass: { select: { id: true, pass_code: true, pass_status: true } },
            application: {
              select: {
                id: true,
                reference_number: true,
                snapshot_student_name: true,
                snapshot_roll_number: true,
                outpass_type: true,
              },
            },
          },
        }),
      ]);

      return {
        items,
        pagination: buildPaginationMeta(page, limit, total),
      };
    });

    // 9. HOD Notifications
    scoped.get('/api/v1/hod/notifications', async (request) => {
      const q = request.query as Record<string, string | undefined>;
      const { page, limit } = paginationQuerySchema.parse(q);
      const unreadOnly = q.unread_only === 'true';
      const hod = request.staffAuth!.user;

      const where: Prisma.NotificationWhereInput = {
        recipient_staff_id: hod.id,
        ...(unreadOnly ? { is_read: false } : {}),
      };

      const [total, unreadCount, items] = await Promise.all([
        prisma.notification.count({ where }),
        prisma.notification.count({ where: { recipient_staff_id: hod.id, is_read: false } }),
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

    scoped.patch('/api/v1/hod/notifications/:id/read', async (request) => {
      const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
      const hod = request.staffAuth!.user;

      const existing = await prisma.notification.findUnique({ where: { id } });
      if (!existing) {
        throw new AppError(404, 'NOTIFICATION_NOT_FOUND', 'Notification not found.');
      }
      if (existing.recipient_staff_id !== hod.id) {
        throw new AppError(403, 'FORBIDDEN', 'You can only update your own notifications.');
      }

      const notification = await prisma.notification.update({
        where: { id },
        data: { is_read: true, read_at: existing.read_at ?? new Date() },
      });
      return { notification };
    });

    scoped.post('/api/v1/hod/notifications/read-all', async (request) => {
      const hod = request.staffAuth!.user;
      const result = await prisma.notification.updateMany({
        where: { recipient_staff_id: hod.id, is_read: false },
        data: { is_read: true, read_at: new Date() },
      });
      return { updated_count: result.count };
    });
  });
}
