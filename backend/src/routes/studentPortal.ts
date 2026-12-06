import crypto from 'node:crypto';
import type { Prisma } from '@prisma/client';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { APPLICATION_STATUSES, OUTPASS_TYPES } from '../constants/enums.js';
import { prisma } from '../db/prisma.js';
import { requireStudent, resolveBranchActiveHod } from '../middleware/auth.js';
import { writeAuditLog } from '../services/auditService.js';
import {
  ATTACHMENT_ALLOWED_MIMES,
  deleteStoredFileQuietly,
  PROFILE_PHOTO_ALLOWED_MIMES,
  readStoredFile,
  validateAndStoreFile,
} from '../services/fileStorage.js';
import { AppError } from '../utils/errors.js';
import { buildPaginationMeta, paginationQuerySchema } from '../utils/pagination.js';

const REF_ALPHABET = '23456789ABCDEFGHJKMNPQRSTVWXYZ';

function generateReferenceNumber(year = new Date().getUTCFullYear()): string {
  let suffix = '';
  for (let i = 0; i < 6; i += 1) {
    suffix += REF_ALPHABET[crypto.randomInt(0, REF_ALPHABET.length)];
  }
  return `OP-${year}-${suffix}`;
}

const updateProfileSchema = z.object({
  full_name: z.string().trim().min(2).max(120).optional(),
  father_name: z.string().trim().min(2).max(120).optional(),
  roll_number: z
    .string()
    .trim()
    .max(40)
    .optional()
    .nullable()
    .transform((v) => (v === undefined ? undefined : v && v.length > 0 ? v : null)),
  branch_id: z.string().uuid().optional(),
  academic_year: z.string().trim().min(2).max(32).optional(),
  mobile_number: z
    .string()
    .trim()
    .regex(/^[0-9+\-\s()]{7,20}$/, 'Enter a valid mobile number.')
    .optional()
    .nullable()
    .or(z.literal(''))
    .transform((v) => (v === undefined ? undefined : v && v.length > 0 ? v : null)),
});

const createApplicationSchema = z.object({
  outpass_type: z.enum(OUTPASS_TYPES),
  departure_at: z.string().datetime({ offset: true }).or(z.string().datetime()),
  expected_return_at: z.string().datetime({ offset: true }).or(z.string().datetime()),
  destination: z
    .string()
    .trim()
    .max(200)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  reason: z.string().trim().min(5, 'Reason must be at least 5 characters.').max(1000),
});

function getLocalDateAndTime(date: Date, timeZone: string): { dateStr: string; hhmm: string } {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = formatter.formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  const hour = get('hour') === '24' ? '00' : get('hour');
  return {
    dateStr: `${get('year')}-${get('month')}-${get('day')}`,
    hhmm: `${hour}:${get('minute')}`,
  };
}

function formatProfileDto(
  profile: {
    id: string;
    full_name: string;
    father_name: string;
    roll_number: string | null;
    academic_year: string;
    mobile_number: string | null;
    profile_photo_key: string | null;
    branch: { id: string; code: string; name: string };
  },
) {
  return {
    id: profile.id,
    full_name: profile.full_name,
    father_name: profile.father_name,
    roll_number: profile.roll_number,
    branch: profile.branch,
    academic_year: profile.academic_year,
    mobile_number: profile.mobile_number,
    profile_photo_url: profile.profile_photo_key ? '/api/v1/student/profile/photo' : null,
  };
}

function formatApplicationDto(appRecord: {
  id: string;
  reference_number: string;
  status: string;
  outpass_type: string;
  student_user_id: string;
  snapshot_student_name: string;
  snapshot_father_name: string;
  snapshot_roll_number: string | null;
  snapshot_academic_year: string;
  snapshot_mobile_number: string | null;
  snapshot_profile_photo_key: string | null;
  branch: { id: string; code: string; name: string };
  assigned_hod: { id: string; full_name: string };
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
  attachments?: Array<{ id: string }>;
  qr_pass?: { id: string } | null;
}) {
  return {
    id: appRecord.id,
    reference_number: appRecord.reference_number,
    status: appRecord.status,
    outpass_type: appRecord.outpass_type,
    student_user_id: appRecord.student_user_id,
    snapshot_student_name: appRecord.snapshot_student_name,
    snapshot_father_name: appRecord.snapshot_father_name,
    snapshot_roll_number: appRecord.snapshot_roll_number,
    snapshot_academic_year: appRecord.snapshot_academic_year,
    snapshot_mobile_number: appRecord.snapshot_mobile_number,
    snapshot_profile_photo_url: appRecord.snapshot_profile_photo_key
      ? `/api/v1/student/applications/${appRecord.id}/snapshot-photo`
      : null,
    branch: appRecord.branch,
    assigned_hod: appRecord.assigned_hod,
    reviewed_by: appRecord.reviewed_by ?? null,
    reason: appRecord.reason,
    destination: appRecord.destination,
    departure_at: appRecord.departure_at,
    expected_return_at: appRecord.expected_return_at,
    actual_exit_at: appRecord.actual_exit_at,
    actual_return_at: appRecord.actual_return_at,
    rejection_reason: appRecord.rejection_reason,
    reviewed_at: appRecord.reviewed_at,
    has_attachment: (appRecord.attachments?.length ?? 0) > 0,
    qr_pass_available:
      Boolean(appRecord.qr_pass) &&
      ['APPROVED', 'EXITED', 'RETURNED'].includes(appRecord.status),
    created_at: appRecord.created_at,
  };
}

async function readSingleMultipartFile(
  request: FastifyRequest,
  acceptedFieldNames: readonly string[],
): Promise<{
  fields: Record<string, unknown>;
  file: { buffer: Buffer; originalFilename: string } | null;
}> {
  if (!request.isMultipart()) {
    return { fields: (request.body ?? {}) as Record<string, unknown>, file: null };
  }

  const fields: Record<string, unknown> = {};
  let file: { buffer: Buffer; originalFilename: string } | null = null;

  for await (const part of request.parts()) {
    if (part.type === 'file') {
      const buf = await part.toBuffer();
      if (acceptedFieldNames.includes(part.fieldname) && buf.length > 0) {
        file = {
          buffer: buf,
          originalFilename: part.filename || 'upload',
        };
      }
    } else {
      fields[part.fieldname] = part.value;
    }
  }

  return { fields, file };
}

export async function studentPortalRoutes(app: FastifyInstance): Promise<void> {
  app.register(async (scoped) => {
    scoped.addHook('preHandler', requireStudent);

    // 1. Get Own Profile + Auto-Resolved HOD
    scoped.get('/api/v1/student/profile', async (request) => {
      const auth = request.studentAuth!;
      if (!auth.profile) {
        throw new AppError(404, 'PROFILE_NOT_FOUND', 'Student profile not found.');
      }
      const resolvedHod = await resolveBranchActiveHod(auth.profile.branch_id);
      return {
        profile: formatProfileDto(auth.profile),
        resolved_hod: resolvedHod,
      };
    });

    // 2. Update Own Profile (never mutates historical application snapshots)
    scoped.patch('/api/v1/student/profile', async (request) => {
      const body = (request.body ?? {}) as Record<string, unknown>;
      if ('student_id' in body || 'studentId' in body) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Manual Student ID field is not permitted.', [
          { field: 'student_id', reason: 'Manual student_id field is prohibited.' },
        ]);
      }

      const data = updateProfileSchema.parse(body);
      const auth = request.studentAuth!;
      if (!auth.profile) {
        throw new AppError(404, 'PROFILE_NOT_FOUND', 'Student profile not found.');
      }
      const currentProfile = auth.profile;

      const updated = await prisma.$transaction(async (tx) => {
        const nextBranchId = data.branch_id ?? currentProfile.branch_id;
        if (data.branch_id && data.branch_id !== currentProfile.branch_id) {
          const branch = await tx.branch.findUnique({ where: { id: data.branch_id } });
          if (!branch || !branch.is_active) {
            throw new AppError(400, 'INVALID_BRANCH', 'Selected branch is invalid or inactive.');
          }
        }

        const nextAcademicYear = data.academic_year ?? currentProfile.academic_year;
        const nextRollNumber =
          data.roll_number !== undefined ? data.roll_number : currentProfile.roll_number;

        if (nextRollNumber) {
          const clash = await tx.$queryRaw<Array<{ id: string }>>`
            SELECT id FROM student_profiles
            WHERE branch_id = ${nextBranchId}
              AND academic_year = ${nextAcademicYear}
              AND lower(roll_number) = lower(${nextRollNumber})
              AND id != ${currentProfile.id}
            LIMIT 1
          `;
          if (clash.length > 0) {
            throw new AppError(
              409,
              'DUPLICATE_ROLL_NUMBER',
              'Another student profile already uses this roll number in the selected branch and academic year.',
              [{ field: 'roll_number', reason: 'Roll number already in use' }],
            );
          }
        }

        const profile = await tx.studentProfile.update({
          where: { id: currentProfile.id },
          data: {
            ...(data.full_name !== undefined ? { full_name: data.full_name } : {}),
            ...(data.father_name !== undefined ? { father_name: data.father_name } : {}),
            ...(data.roll_number !== undefined ? { roll_number: data.roll_number } : {}),
            ...(data.branch_id !== undefined ? { branch_id: data.branch_id } : {}),
            ...(data.academic_year !== undefined ? { academic_year: data.academic_year } : {}),
            ...(data.mobile_number !== undefined ? { mobile_number: data.mobile_number } : {}),
          },
          include: { branch: { select: { id: true, code: true, name: true } } },
        });

        await writeAuditLog(tx, {
          actorType: 'STUDENT',
          actorId: auth.user.id,
          action: 'PROFILE_UPDATED',
          entityType: 'student_profiles',
          entityId: profile.id,
          metadata: { updated_fields: Object.keys(data) },
          ipAddress: request.ip,
          userAgent: request.headers['user-agent'] ?? null,
        });

        return profile;
      });

      const resolvedHod = await resolveBranchActiveHod(updated.branch_id);
      return {
        profile: formatProfileDto(updated),
        resolved_hod: resolvedHod,
      };
    });

    // 3. Upload / Replace Profile Photo (immutable key rule preserves historical application snapshots)
    scoped.post('/api/v1/student/profile/photo', async (request) => {
      const auth = request.studentAuth!;
      if (!auth.profile) {
        throw new AppError(404, 'PROFILE_NOT_FOUND', 'Student profile not found.');
      }
      if (!request.isMultipart()) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Expected multipart/form-data upload.');
      }

      const { file } = await readSingleMultipartFile(request, ['photo', 'profile_photo']);
      if (!file) {
        throw new AppError(400, 'VALIDATION_ERROR', 'No photo file provided.');
      }

      const stored = await validateAndStoreFile(
        file.buffer,
        'profile-photos',
        PROFILE_PHOTO_ALLOWED_MIMES,
      );

      const previousKey = auth.profile.profile_photo_key;

      try {
        await prisma.$transaction(async (tx) => {
          await tx.studentProfile.update({
            where: { id: auth.profile!.id },
            data: {
              profile_photo_key: stored.storageKey,
              profile_photo_mime: stored.mimeType,
              profile_photo_size: stored.sizeBytes,
              profile_photo_checksum: stored.sha256Checksum,
            },
          });

          await writeAuditLog(tx, {
            actorType: 'STUDENT',
            actorId: auth.user.id,
            action: 'PROFILE_PHOTO_UPDATED',
            entityType: 'student_profiles',
            entityId: auth.profile!.id,
            metadata: { mime_type: stored.mimeType, size_bytes: stored.sizeBytes },
            ipAddress: request.ip,
            userAgent: request.headers['user-agent'] ?? null,
          });
        });

        // Clean up prior photo ONLY if zero historical outpass_applications snapshot it
        if (previousKey) {
          const snapshotRefs = await prisma.outpassApplication.count({
            where: { snapshot_profile_photo_key: previousKey },
          });
          if (snapshotRefs === 0) {
            await deleteStoredFileQuietly(previousKey);
          }
        }
      } catch (err) {
        await deleteStoredFileQuietly(stored.storageKey);
        throw err;
      }

      return {
        profile_photo_url: '/api/v1/student/profile/photo',
        profile_photo_mime: stored.mimeType,
        profile_photo_size: stored.sizeBytes,
      };
    });

    // 4. Student Dashboard Summary
    scoped.get('/api/v1/student/dashboard/summary', async (request) => {
      const auth = request.studentAuth!;
      if (!auth.profile) {
        throw new AppError(404, 'PROFILE_NOT_FOUND', 'Student profile not found.');
      }

      const [statusGroups, recentApps, unreadCount, resolvedHod] = await Promise.all([
        prisma.outpassApplication.groupBy({
          by: ['status'],
          where: { student_user_id: auth.user.id },
          _count: { _all: true },
        }),
        prisma.outpassApplication.findMany({
          where: { student_user_id: auth.user.id },
          take: 5,
          orderBy: { created_at: 'desc' },
          include: {
            branch: { select: { id: true, code: true, name: true } },
            assigned_hod: { select: { id: true, full_name: true } },
            attachments: { select: { id: true } },
            qr_pass: { select: { id: true } },
          },
        }),
        prisma.notification.count({
          where: { recipient_student_id: auth.user.id, is_read: false },
        }),
        resolveBranchActiveHod(auth.profile.branch_id),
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
        student: {
          id: auth.user.id,
          login_code: auth.user.login_code,
          email: auth.user.email,
          is_active: auth.user.is_active,
        },
        profile: formatProfileDto(auth.profile),
        resolved_hod: resolvedHod,
        counts_by_status: countsByStatus,
        recent_applications: recentApps.map(formatApplicationDto),
        unread_notifications_count: unreadCount,
      };
    });

    // 5. Submit Outpass Application
    scoped.post(
      '/api/v1/student/applications',
      {
        config: { rateLimit: { max: 10, timeWindow: '15 minutes' } },
      },
      async (request, reply) => {
        const auth = request.studentAuth!;
        if (!auth.profile) {
          throw new AppError(422, 'PROFILE_INCOMPLETE', 'Student profile is required.');
        }
        const profile = auth.profile;

        const { fields, file } = await readSingleMultipartFile(request, ['attachment', 'file']);

        for (const forbidden of [
          'assigned_hod_id',
          'hod_id',
          'hod_mapping_id',
          'student_id',
          'studentId',
          'status',
        ]) {
          if (forbidden in fields) {
            throw new AppError(
              400,
              'VALIDATION_ERROR',
              `Field "${forbidden}" cannot be supplied by the client.`,
              [{ field: forbidden, reason: 'Server-controlled or prohibited field' }],
            );
          }
        }

        const data = createApplicationSchema.parse(fields);

        if (!profile.profile_photo_key) {
          throw new AppError(
            422,
            'PROFILE_PHOTO_REQUIRED',
            'Please upload your profile photo in My Profile before submitting an outpass application.',
          );
        }

        const departureDate = new Date(data.departure_at);
        const returnDate = new Date(data.expected_return_at);
        if (returnDate.getTime() <= departureDate.getTime()) {
          throw new AppError(
            400,
            'INVALID_TIME_RANGE',
            'Expected return time must be after departure time.',
            [{ field: 'expected_return_at', reason: 'Must be strictly after departure_at' }],
          );
        }

        const settingRows = await prisma.systemSetting.findMany({
          where: {
            key: {
              in: ['timezone', 'college_timezone', 'college_hours_start', 'college_hours_end'],
            },
          },
        });
        const settingsMap = new Map(settingRows.map((s) => [s.key, s.value]));
        const tz =
          settingsMap.get('college_timezone') ?? settingsMap.get('timezone') ?? 'Asia/Kolkata';
        const hoursStart = settingsMap.get('college_hours_start') ?? '09:00';
        const hoursEnd = settingsMap.get('college_hours_end') ?? '17:00';

        if (data.outpass_type === 'TEMPORARY') {
          const depLocal = getLocalDateAndTime(departureDate, tz);
          const retLocal = getLocalDateAndTime(returnDate, tz);
          if (
            depLocal.dateStr !== retLocal.dateStr ||
            depLocal.hhmm < hoursStart ||
            retLocal.hhmm > hoursEnd
          ) {
            throw new AppError(
              422,
              'TEMPORARY_OUTPASS_WINDOW_INVALID',
              `Temporary Outpass must depart and return on the same campus day within college hours (${hoursStart}–${hoursEnd} ${tz}). Choose Full-Day Outpass for overnight or after-hours return.`,
              [{ field: 'expected_return_at', reason: 'Exceeds temporary campus hours window' }],
            );
          }
        }

        const resolvedHod = await resolveBranchActiveHod(profile.branch_id);
        if (!resolvedHod) {
          throw new AppError(
            422,
            'BRANCH_HOD_UNASSIGNED',
            'Selected branch currently has no active HOD assigned.',
          );
        }

        let storedAttachment: Awaited<ReturnType<typeof validateAndStoreFile>> | null = null;
        if (file) {
          storedAttachment = await validateAndStoreFile(
            file.buffer,
            'attachments',
            ATTACHMENT_ALLOWED_MIMES,
          );
        }

        try {
          const created = await prisma.$transaction(async (tx) => {
            let referenceNumber = generateReferenceNumber();
            for (let attempt = 0; attempt < 5; attempt += 1) {
              const clash = await tx.outpassApplication.findUnique({
                where: { reference_number: referenceNumber },
              });
              if (!clash) break;
              referenceNumber = generateReferenceNumber();
            }

            const appRecord = await tx.outpassApplication.create({
              data: {
                reference_number: referenceNumber,
                student_user_id: auth.user.id,
                snapshot_student_name: profile.full_name,
                snapshot_father_name: profile.father_name,
                snapshot_roll_number: profile.roll_number,
                snapshot_academic_year: profile.academic_year,
                snapshot_mobile_number: profile.mobile_number,
                snapshot_profile_photo_key: profile.profile_photo_key,
                branch_id: profile.branch_id,
                hod_mapping_id: resolvedHod.hod_mapping_id,
                assigned_hod_id: resolvedHod.hod_user_id,
                outpass_type: data.outpass_type,
                reason: data.reason,
                destination: data.destination,
                departure_at: departureDate,
                expected_return_at: returnDate,
                status: 'PENDING',
              },
              include: {
                branch: { select: { id: true, code: true, name: true } },
                assigned_hod: { select: { id: true, full_name: true } },
              },
            });

            const attachments: Array<{ id: string }> = [];
            if (storedAttachment && file) {
              const att = await tx.applicationAttachment.create({
                data: {
                  application_id: appRecord.id,
                  original_filename: file.originalFilename.slice(0, 255),
                  storage_key: storedAttachment.storageKey,
                  mime_type: storedAttachment.mimeType,
                  size_bytes: storedAttachment.sizeBytes,
                  sha256_checksum: storedAttachment.sha256Checksum,
                },
              });
              attachments.push({ id: att.id });
            }

            await tx.notification.create({
              data: {
                recipient_staff_id: resolvedHod.hod_user_id,
                application_id: appRecord.id,
                channel: 'IN_APP',
                event_type: 'APPLICATION_SUBMITTED',
                title: `New Outpass Request (${appRecord.reference_number})`,
                message: `${profile.full_name} submitted a ${data.outpass_type} outpass request.`,
                delivery_status: 'SENT',
              },
            });

            await writeAuditLog(tx, {
              actorType: 'STUDENT',
              actorId: auth.user.id,
              action: 'OUTPASS_SUBMITTED',
              entityType: 'outpass_applications',
              entityId: appRecord.id,
              metadata: {
                reference_number: appRecord.reference_number,
                outpass_type: data.outpass_type,
                branch_id: profile.branch_id,
                assigned_hod_id: resolvedHod.hod_user_id,
                has_attachment: attachments.length > 0,
              },
              ipAddress: request.ip,
              userAgent: request.headers['user-agent'] ?? null,
            });

            return { ...appRecord, attachments, qr_pass: null };
          });

          return reply.status(201).send({ application: formatApplicationDto(created) });
        } catch (err) {
          if (storedAttachment) {
            await deleteStoredFileQuietly(storedAttachment.storageKey);
          }
          throw err;
        }
      },
    );

    // 6. List Own Applications
    scoped.get('/api/v1/student/applications', async (request) => {
      const q = request.query as Record<string, string | undefined>;
      const { page, limit } = paginationQuerySchema.parse(q);
      const auth = request.studentAuth!;

      const status =
        q.status && APPLICATION_STATUSES.includes(q.status as (typeof APPLICATION_STATUSES)[number])
          ? q.status
          : undefined;
      const outpassType =
        q.outpass_type && OUTPASS_TYPES.includes(q.outpass_type as (typeof OUTPASS_TYPES)[number])
          ? q.outpass_type
          : undefined;
      const search = q.search?.trim();

      const where: Prisma.OutpassApplicationWhereInput = {
        student_user_id: auth.user.id,
        ...(status ? { status } : {}),
        ...(outpassType ? { outpass_type: outpassType } : {}),
        ...(search
          ? {
              OR: [
                { reference_number: { contains: search.toUpperCase() } },
                { reason: { contains: search } },
              ],
            }
          : {}),
      };

      const [total, items] = await Promise.all([
        prisma.outpassApplication.count({ where }),
        prisma.outpassApplication.findMany({
          where,
          orderBy: { created_at: 'desc' },
          skip: (page - 1) * limit,
          take: limit,
          include: {
            branch: { select: { id: true, code: true, name: true } },
            assigned_hod: { select: { id: true, full_name: true } },
            reviewed_by: { select: { id: true, full_name: true } },
            attachments: { select: { id: true } },
            qr_pass: { select: { id: true } },
          },
        }),
      ]);

      return {
        items: items.map(formatApplicationDto),
        pagination: buildPaginationMeta(page, limit, total),
      };
    });

    // 7. Own Application Detail (ownership-scoped)
    scoped.get('/api/v1/student/applications/:id', async (request) => {
      const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
      const auth = request.studentAuth!;

      const appRecord = await prisma.outpassApplication.findUnique({
        where: { id },
        include: {
          branch: { select: { id: true, code: true, name: true } },
          assigned_hod: { select: { id: true, full_name: true } },
          reviewed_by: { select: { id: true, full_name: true } },
          attachments: true,
          qr_pass: { select: { id: true } },
          gate_logs: {
            orderBy: { recorded_at: 'asc' },
            include: { watchman: { select: { id: true, full_name: true } } },
          },
        },
      });

      if (!appRecord) {
        throw new AppError(404, 'APPLICATION_NOT_FOUND', 'Outpass application not found.');
      }
      if (appRecord.student_user_id !== auth.user.id) {
        throw new AppError(403, 'FORBIDDEN', 'You can only view your own applications.');
      }

      const dto = formatApplicationDto(appRecord);
      return {
        application: dto,
        attachments: appRecord.attachments.map((att) => ({
          id: att.id,
          original_filename: att.original_filename,
          mime_type: att.mime_type,
          size_bytes: att.size_bytes,
          uploaded_at: att.uploaded_at,
          download_url: `/api/v1/student/applications/${appRecord.id}/attachments/${att.id}`,
        })),
        qr_pass_available: dto.qr_pass_available,
        gate_logs: appRecord.gate_logs,
      };
    });

    // 8. Upload Attachment While PENDING (ownership-scoped)
    scoped.post('/api/v1/student/applications/:id/attachments', async (request, reply) => {
      const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
      const auth = request.studentAuth!;

      const appRecord = await prisma.outpassApplication.findUnique({ where: { id } });
      if (!appRecord) {
        throw new AppError(404, 'APPLICATION_NOT_FOUND', 'Outpass application not found.');
      }
      if (appRecord.student_user_id !== auth.user.id) {
        throw new AppError(403, 'FORBIDDEN', 'You can only modify your own applications.');
      }
      if (appRecord.status !== 'PENDING') {
        throw new AppError(
          409,
          'APPLICATION_NOT_PENDING',
          'Attachments can only be added while the application is PENDING.',
        );
      }
      if (!request.isMultipart()) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Expected multipart/form-data upload.');
      }

      const { file } = await readSingleMultipartFile(request, ['attachment', 'file']);
      if (!file) {
        throw new AppError(400, 'VALIDATION_ERROR', 'No attachment file provided.');
      }

      const stored = await validateAndStoreFile(
        file.buffer,
        'attachments',
        ATTACHMENT_ALLOWED_MIMES,
      );

      try {
        const attachment = await prisma.$transaction(async (tx) => {
          const att = await tx.applicationAttachment.create({
            data: {
              application_id: id,
              original_filename: file.originalFilename.slice(0, 255),
              storage_key: stored.storageKey,
              mime_type: stored.mimeType,
              size_bytes: stored.sizeBytes,
              sha256_checksum: stored.sha256Checksum,
            },
          });

          await writeAuditLog(tx, {
            actorType: 'STUDENT',
            actorId: auth.user.id,
            action: 'ATTACHMENT_ADDED',
            entityType: 'application_attachments',
            entityId: att.id,
            metadata: { application_id: id, mime_type: stored.mimeType, size_bytes: stored.sizeBytes },
            ipAddress: request.ip,
            userAgent: request.headers['user-agent'] ?? null,
          });

          return att;
        });

        return reply.status(201).send({
          attachment: {
            id: attachment.id,
            original_filename: attachment.original_filename,
            mime_type: attachment.mime_type,
            size_bytes: attachment.size_bytes,
            uploaded_at: attachment.uploaded_at,
            download_url: `/api/v1/student/applications/${id}/attachments/${attachment.id}`,
          },
        });
      } catch (err) {
        await deleteStoredFileQuietly(stored.storageKey);
        throw err;
      }
    });

    // 9. Download Own Attachment
    scoped.get(
      '/api/v1/student/applications/:id/attachments/:attachmentId',
      async (request, reply) => {
        const { id, attachmentId } = z
          .object({ id: z.string().uuid(), attachmentId: z.string().uuid() })
          .parse(request.params);
        const auth = request.studentAuth!;

        const appRecord = await prisma.outpassApplication.findUnique({ where: { id } });
        if (!appRecord) {
          throw new AppError(404, 'APPLICATION_NOT_FOUND', 'Outpass application not found.');
        }
        if (appRecord.student_user_id !== auth.user.id) {
          throw new AppError(403, 'FORBIDDEN', 'You can only download your own attachments.');
        }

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
      },
    );

    // 10. View Own Immutable Application Snapshot Photo
    scoped.get('/api/v1/student/applications/:id/snapshot-photo', async (request, reply) => {
      const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
      const auth = request.studentAuth!;

      const appRecord = await prisma.outpassApplication.findUnique({
        where: { id },
        select: { student_user_id: true, snapshot_profile_photo_key: true },
      });
      if (!appRecord) {
        throw new AppError(404, 'APPLICATION_NOT_FOUND', 'Outpass application not found.');
      }
      if (appRecord.student_user_id !== auth.user.id) {
        throw new AppError(403, 'FORBIDDEN', 'You can only view your own application photo.');
      }
      if (!appRecord.snapshot_profile_photo_key) {
        throw new AppError(404, 'PHOTO_NOT_FOUND', 'No snapshot photo recorded on application.');
      }

      const buf = await readStoredFile(appRecord.snapshot_profile_photo_key);
      const ext = appRecord.snapshot_profile_photo_key.split('.').pop()?.toLowerCase();
      const mime = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
      reply.header('Content-Type', mime);
      reply.header('X-Content-Type-Options', 'nosniff');
      reply.header('Cache-Control', 'private, no-store');
      return reply.send(buf);
    });

    // 11. Student Notifications
    scoped.get('/api/v1/student/notifications', async (request) => {
      const q = request.query as Record<string, string | undefined>;
      const { page, limit } = paginationQuerySchema.parse(q);
      const unreadOnly = q.unread_only === 'true';
      const auth = request.studentAuth!;

      const where: Prisma.NotificationWhereInput = {
        recipient_student_id: auth.user.id,
        ...(unreadOnly ? { is_read: false } : {}),
      };

      const [total, unreadCount, items] = await Promise.all([
        prisma.notification.count({ where }),
        prisma.notification.count({ where: { recipient_student_id: auth.user.id, is_read: false } }),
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

    scoped.patch('/api/v1/student/notifications/:id/read', async (request) => {
      const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
      const auth = request.studentAuth!;

      const existing = await prisma.notification.findUnique({ where: { id } });
      if (!existing) {
        throw new AppError(404, 'NOTIFICATION_NOT_FOUND', 'Notification not found.');
      }
      if (existing.recipient_student_id !== auth.user.id) {
        throw new AppError(403, 'FORBIDDEN', 'You can only update your own notifications.');
      }

      const notification = await prisma.notification.update({
        where: { id },
        data: { is_read: true, read_at: existing.read_at ?? new Date() },
      });
      return { notification };
    });

    scoped.post('/api/v1/student/notifications/read-all', async (request) => {
      const auth = request.studentAuth!;
      const result = await prisma.notification.updateMany({
        where: { recipient_student_id: auth.user.id, is_read: false },
        data: { is_read: true, read_at: new Date() },
      });
      return { updated_count: result.count };
    });
  });
}
