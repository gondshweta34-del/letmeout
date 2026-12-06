import type { Prisma } from '@prisma/client';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  ACTOR_TYPES,
  APPLICATION_STATUSES,
  GATE_ACTION_TYPES,
  OUTPASS_TYPES,
  STAFF_ROLES,
  VERIFICATION_METHODS,
} from '../constants/enums.js';
import { prisma } from '../db/prisma.js';
import { requireStaff } from '../middleware/auth.js';
import { writeAuditLog } from '../services/auditService.js';
import { readStoredFile } from '../services/fileStorage.js';
import { hashPassword } from '../utils/crypto.js';
import { AppError } from '../utils/errors.js';
import { buildPaginationMeta, paginationQuerySchema } from '../utils/pagination.js';

const createStaffSchema = z.object({
  full_name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(255).transform((v) => v.toLowerCase()),
  role: z.enum(STAFF_ROLES),
  phone_number: z
    .string()
    .trim()
    .regex(/^[0-9+\-\s()]{7,20}$/, 'Enter a valid phone number.')
    .optional()
    .nullable()
    .or(z.literal(''))
    .transform((v) => (v && v.length > 0 ? v : null)),
  password: z.string().min(10, 'Password must be at least 10 characters.').max(128),
});

const updateStaffSchema = z.object({
  full_name: z.string().trim().min(2).max(120).optional(),
  email: z.string().trim().email().max(255).transform((v) => v.toLowerCase()).optional(),
  role: z.enum(STAFF_ROLES).optional(),
  phone_number: z
    .string()
    .trim()
    .regex(/^[0-9+\-\s()]{7,20}$/, 'Enter a valid phone number.')
    .optional()
    .nullable()
    .or(z.literal(''))
    .transform((v) => (v === undefined ? undefined : v && v.length > 0 ? v : null)),
  is_active: z.boolean().optional(),
});

const resetPasswordSchema = z.object({
  new_password: z.string().min(10, 'New password must be at least 10 characters.').max(128),
});

const updateStudentStatusSchema = z.object({
  is_active: z.boolean(),
});

const createBranchSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(20)
    .regex(/^[A-Za-z0-9_-]+$/, 'Branch code must be alphanumeric.')
    .transform((v) => v.toUpperCase()),
  name: z.string().trim().min(2).max(120),
  is_active: z.boolean().optional().default(true),
});

const updateBranchSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(20)
    .regex(/^[A-Za-z0-9_-]+$/, 'Branch code must be alphanumeric.')
    .transform((v) => v.toUpperCase())
    .optional(),
  name: z.string().trim().min(2).max(120).optional(),
  is_active: z.boolean().optional(),
});

const createMappingSchema = z.object({
  branch_id: z.string().uuid(),
  hod_user_id: z.string().uuid(),
});

const updateSettingsSchema = z.object({
  timezone: z.string().trim().min(2).max(64).optional(),
  college_hours_start: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:MM format.').optional(),
  college_hours_end: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:MM format.').optional(),
  pass_validity_grace_minutes: z.coerce.number().int().min(0).max(1440).optional(),
  max_upload_bytes: z.coerce.number().int().min(102400).max(10 * 1024 * 1024).optional(),
  college_name: z.string().trim().min(2).max(150).optional(),
  academic_year_label: z.string().trim().min(2).max(40).optional(),
});

function parseBooleanQuery(val: unknown): boolean | undefined {
  if (val === 'true' || val === true) return true;
  if (val === 'false' || val === false) return false;
  return undefined;
}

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

function formatStaffPublic(
  staff: {
    id: string;
    full_name: string;
    email: string;
    role: string;
    phone_number: string | null;
    is_active: boolean;
    last_login_at: Date | null;
    created_at: Date;
    hod_mappings?: Array<{
      id: string;
      branch: { id: string; code: string; name: string };
      assigned_at: Date;
    }>;
  },
) {
  const activeMapping = staff.hod_mappings?.[0] ?? null;
  return {
    id: staff.id,
    full_name: staff.full_name,
    email: staff.email,
    role: staff.role,
    phone_number: staff.phone_number,
    is_active: staff.is_active,
    last_login_at: staff.last_login_at,
    created_at: staff.created_at,
    assigned_branch: activeMapping ? activeMapping.branch : null,
  };
}

function safeParseMetadata(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export async function adminRoutes(app: FastifyInstance): Promise<void> {
  app.register(async (scoped) => {
    scoped.addHook('preHandler', requireStaff(['ADMIN']));

    // 1. Dashboard Summary
    scoped.get('/api/v1/admin/dashboard/summary', async () => {
      const [
        statusGroups,
        activeBranchesCount,
        unassignedBranchesCount,
        staffGroups,
        activeStudentsCount,
        recentApplications,
        recentGateLogs,
      ] = await Promise.all([
        prisma.outpassApplication.groupBy({
          by: ['status'],
          _count: { _all: true },
        }),
        prisma.branch.count({ where: { is_active: true } }),
        prisma.branch.count({
          where: {
            is_active: true,
            hod_mappings: { none: { is_active: true } },
          },
        }),
        prisma.staffUser.groupBy({
          by: ['role'],
          where: { is_active: true },
          _count: { _all: true },
        }),
        prisma.studentUser.count({ where: { is_active: true } }),
        prisma.outpassApplication.findMany({
          take: 10,
          orderBy: { created_at: 'desc' },
          include: {
            branch: { select: { id: true, code: true, name: true } },
            assigned_hod: { select: { id: true, full_name: true } },
          },
        }),
        prisma.gateLog.findMany({
          take: 10,
          orderBy: { recorded_at: 'desc' },
          include: {
            watchman: { select: { id: true, full_name: true } },
            qr_pass: { select: { id: true, pass_code: true } },
            application: {
              select: {
                id: true,
                reference_number: true,
                snapshot_student_name: true,
                branch: { select: { code: true, name: true } },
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

      const activeStaffCounts: Record<string, number> = {
        ADMIN: 0,
        HOD: 0,
        WATCHMAN: 0,
        total: 0,
      };
      for (const s of staffGroups) {
        activeStaffCounts[s.role] = s._count._all;
        activeStaffCounts.total = (activeStaffCounts.total ?? 0) + s._count._all;
      }

      return {
        counts_by_status: countsByStatus,
        active_branches_count: activeBranchesCount,
        unassigned_branches_count: unassignedBranchesCount,
        active_staff_counts: activeStaffCounts,
        active_students_count: activeStudentsCount,
        recent_applications: recentApplications.map((a) => ({
          id: a.id,
          reference_number: a.reference_number,
          status: a.status,
          outpass_type: a.outpass_type,
          snapshot_student_name: a.snapshot_student_name,
          branch: a.branch,
          assigned_hod: a.assigned_hod,
          departure_at: a.departure_at,
          expected_return_at: a.expected_return_at,
          created_at: a.created_at,
        })),
        recent_gate_logs: recentGateLogs.map((g) => ({
          id: g.id,
          action_type: g.action_type,
          verification_method: g.verification_method,
          gate_name: g.gate_name,
          recorded_at: g.recorded_at,
          watchman: g.watchman,
          pass_code: g.qr_pass.pass_code,
          application: g.application,
        })),
      };
    });

    // 2. Staff Directory & CRUD
    scoped.get('/api/v1/admin/staff', async (request) => {
      const q = request.query as Record<string, string | undefined>;
      const { page, limit } = paginationQuerySchema.parse(q);
      const isActive = parseBooleanQuery(q.is_active);
      const role = q.role && STAFF_ROLES.includes(q.role as (typeof STAFF_ROLES)[number]) ? q.role : undefined;
      const search = q.search?.trim();

      const where: Prisma.StaffUserWhereInput = {
        ...(role ? { role } : {}),
        ...(isActive !== undefined ? { is_active: isActive } : {}),
        ...(search
          ? {
              OR: [
                { full_name: { contains: search } },
                { email: { contains: search.toLowerCase() } },
              ],
            }
          : {}),
      };

      const [total, items] = await Promise.all([
        prisma.staffUser.count({ where }),
        prisma.staffUser.findMany({
          where,
          orderBy: [{ role: 'asc' }, { full_name: 'asc' }],
          skip: (page - 1) * limit,
          take: limit,
          include: {
            hod_mappings: {
              where: { is_active: true },
              take: 1,
              include: { branch: { select: { id: true, code: true, name: true } } },
            },
          },
        }),
      ]);

      return {
        items: items.map(formatStaffPublic),
        pagination: buildPaginationMeta(page, limit, total),
      };
    });

    scoped.post('/api/v1/admin/staff', async (request, reply) => {
      const data = createStaffSchema.parse(request.body ?? {});
      const admin = request.staffAuth!.user;

      const existing = await prisma.staffUser.findUnique({ where: { email: data.email } });
      if (existing) {
        throw new AppError(409, 'DUPLICATE_EMAIL', 'A staff account with this email already exists.', [
          { field: 'email', reason: 'Email already in use' },
        ]);
      }

      const passwordHash = await hashPassword(data.password);
      const created = await prisma.$transaction(async (tx) => {
        const user = await tx.staffUser.create({
          data: {
            full_name: data.full_name,
            email: data.email,
            role: data.role,
            phone_number: data.phone_number,
            password_hash: passwordHash,
            is_active: true,
            token_version: 1,
          },
        });

        await writeAuditLog(tx, {
          actorType: 'ADMIN',
          actorId: admin.id,
          action: 'STAFF_CREATED',
          entityType: 'staff_users',
          entityId: user.id,
          metadata: { role: user.role, email: user.email },
          ipAddress: request.ip,
          userAgent: request.headers['user-agent'] ?? null,
        });

        return user;
      });

      return reply.status(201).send({ user: formatStaffPublic(created) });
    });

    scoped.get('/api/v1/admin/staff/:id', async (request) => {
      const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
      const staff = await prisma.staffUser.findUnique({
        where: { id },
        include: {
          hod_mappings: {
            where: { is_active: true },
            take: 1,
            include: { branch: { select: { id: true, code: true, name: true } } },
          },
        },
      });
      if (!staff) {
        throw new AppError(404, 'STAFF_NOT_FOUND', 'Staff user not found.');
      }

      return {
        user: formatStaffPublic(staff),
        active_branch_mapping: staff.hod_mappings[0] ?? null,
      };
    });

    scoped.patch('/api/v1/admin/staff/:id', async (request) => {
      const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
      const data = updateStaffSchema.parse(request.body ?? {});
      const admin = request.staffAuth!.user;

      const target = await prisma.staffUser.findUnique({ where: { id } });
      if (!target) {
        throw new AppError(404, 'STAFF_NOT_FOUND', 'Staff user not found.');
      }

      if (id === admin.id && data.is_active === false) {
        throw new AppError(
          409,
          'SELF_DEACTIVATION_BLOCKED',
          'You cannot deactivate your own Admin account.',
        );
      }

      const willStillBeActiveAdmin =
        (data.role ?? target.role) === 'ADMIN' && (data.is_active ?? target.is_active);
      if (target.role === 'ADMIN' && target.is_active && !willStillBeActiveAdmin) {
        const otherActiveAdmins = await prisma.staffUser.count({
          where: { role: 'ADMIN', is_active: true, NOT: { id } },
        });
        if (otherActiveAdmins === 0) {
          throw new AppError(
            409,
            'LAST_ADMIN_PROTECTED',
            'Cannot deactivate or demote the last active Administrator.',
          );
        }
      }

      if (data.email && data.email !== target.email) {
        const clash = await prisma.staffUser.findUnique({ where: { email: data.email } });
        if (clash) {
          throw new AppError(409, 'DUPLICATE_EMAIL', 'Email is already assigned to another staff member.', [
            { field: 'email', reason: 'Email already exists' },
          ]);
        }
      }

      const shouldInvalidateSessions = data.is_active === false;
      const shouldDeactivateHodMapping =
        target.role === 'HOD' &&
        (data.is_active === false || (data.role !== undefined && data.role !== 'HOD'));

      const updated = await prisma.$transaction(async (tx) => {
        if (shouldDeactivateHodMapping) {
          await tx.branchHodMapping.updateMany({
            where: { hod_user_id: id, is_active: true },
            data: { is_active: false, unassigned_at: new Date() },
          });
        }

        const user = await tx.staffUser.update({
          where: { id },
          data: {
            ...(data.full_name !== undefined ? { full_name: data.full_name } : {}),
            ...(data.email !== undefined ? { email: data.email } : {}),
            ...(data.role !== undefined ? { role: data.role } : {}),
            ...(data.phone_number !== undefined ? { phone_number: data.phone_number } : {}),
            ...(data.is_active !== undefined ? { is_active: data.is_active } : {}),
            ...(shouldInvalidateSessions ? { token_version: { increment: 1 } } : {}),
          },
          include: {
            hod_mappings: {
              where: { is_active: true },
              take: 1,
              include: { branch: { select: { id: true, code: true, name: true } } },
            },
          },
        });

        await writeAuditLog(tx, {
          actorType: 'ADMIN',
          actorId: admin.id,
          action: 'STAFF_UPDATED',
          entityType: 'staff_users',
          entityId: id,
          metadata: { changes: data },
          ipAddress: request.ip,
          userAgent: request.headers['user-agent'] ?? null,
        });

        return user;
      });

      return { user: formatStaffPublic(updated) };
    });

    scoped.post('/api/v1/admin/staff/:id/reset-password', async (request) => {
      const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
      const { new_password } = resetPasswordSchema.parse(request.body ?? {});
      const admin = request.staffAuth!.user;

      const target = await prisma.staffUser.findUnique({ where: { id } });
      if (!target) {
        throw new AppError(404, 'STAFF_NOT_FOUND', 'Staff user not found.');
      }

      const passwordHash = await hashPassword(new_password);
      await prisma.$transaction(async (tx) => {
        await tx.staffUser.update({
          where: { id },
          data: {
            password_hash: passwordHash,
            token_version: { increment: 1 },
          },
        });

        await writeAuditLog(tx, {
          actorType: 'ADMIN',
          actorId: admin.id,
          action: 'STAFF_PASSWORD_RESET',
          entityType: 'staff_users',
          entityId: id,
          metadata: { target_email: target.email, target_role: target.role },
          ipAddress: request.ip,
          userAgent: request.headers['user-agent'] ?? null,
        });
      });

      return { message: 'Staff password reset successfully.' };
    });

    // 3. Student Directory & Admin-Assisted Recovery
    scoped.get('/api/v1/admin/students', async (request) => {
      const q = request.query as Record<string, string | undefined>;
      const { page, limit } = paginationQuerySchema.parse(q);
      const isActive = parseBooleanQuery(q.is_active);
      const branchId = q.branch_id?.trim() || undefined;
      const academicYear = q.academic_year?.trim() || undefined;
      const search = q.search?.trim();

      const profileFilter: Prisma.StudentProfileWhereInput = {
        ...(branchId ? { branch_id: branchId } : {}),
        ...(academicYear ? { academic_year: academicYear } : {}),
      };

      const where: Prisma.StudentUserWhereInput = {
        ...(isActive !== undefined ? { is_active: isActive } : {}),
        ...(branchId || academicYear ? { profile: { is: profileFilter } } : {}),
        ...(search
          ? {
              OR: [
                { login_code: { contains: search.toUpperCase() } },
                { email: { contains: search.toLowerCase() } },
                { profile: { is: { full_name: { contains: search } } } },
                { profile: { is: { roll_number: { contains: search } } } },
              ],
            }
          : {}),
      };

      const [total, items] = await Promise.all([
        prisma.studentUser.count({ where }),
        prisma.studentUser.findMany({
          where,
          orderBy: { created_at: 'desc' },
          skip: (page - 1) * limit,
          take: limit,
          include: {
            profile: {
              include: {
                branch: { select: { id: true, code: true, name: true } },
              },
            },
          },
        }),
      ]);

      return {
        items: items.map((s) => ({
          id: s.id,
          login_code: s.login_code,
          email: s.email,
          is_active: s.is_active,
          last_login_at: s.last_login_at,
          created_at: s.created_at,
          profile: s.profile
            ? {
                id: s.profile.id,
                full_name: s.profile.full_name,
                father_name: s.profile.father_name,
                roll_number: s.profile.roll_number,
                academic_year: s.profile.academic_year,
                mobile_number: s.profile.mobile_number,
                branch: s.profile.branch,
                has_profile_photo: Boolean(s.profile.profile_photo_key),
              }
            : null,
        })),
        pagination: buildPaginationMeta(page, limit, total),
      };
    });

    scoped.patch('/api/v1/admin/students/:id', async (request) => {
      const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
      const { is_active } = updateStudentStatusSchema.parse(request.body ?? {});
      const admin = request.staffAuth!.user;

      const existing = await prisma.studentUser.findUnique({ where: { id } });
      if (!existing) {
        throw new AppError(404, 'STUDENT_NOT_FOUND', 'Student account not found.');
      }

      const updated = await prisma.$transaction(async (tx) => {
        const student = await tx.studentUser.update({
          where: { id },
          data: {
            is_active,
            ...(is_active === false ? { token_version: { increment: 1 } } : {}),
          },
        });

        await writeAuditLog(tx, {
          actorType: 'ADMIN',
          actorId: admin.id,
          action: 'ADMIN_STUDENT_STATUS_UPDATED',
          entityType: 'student_users',
          entityId: id,
          metadata: { login_code: student.login_code, is_active },
          ipAddress: request.ip,
          userAgent: request.headers['user-agent'] ?? null,
        });

        return student;
      });

      return {
        student: {
          id: updated.id,
          login_code: updated.login_code,
          email: updated.email,
          is_active: updated.is_active,
        },
      };
    });

    scoped.post('/api/v1/admin/students/:id/reset-password', async (request) => {
      const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
      const { new_password } = resetPasswordSchema.parse(request.body ?? {});
      const admin = request.staffAuth!.user;

      const existing = await prisma.studentUser.findUnique({ where: { id } });
      if (!existing) {
        throw new AppError(404, 'STUDENT_NOT_FOUND', 'Student account not found.');
      }

      const passwordHash = await hashPassword(new_password);
      await prisma.$transaction(async (tx) => {
        await tx.studentUser.update({
          where: { id },
          data: {
            password_hash: passwordHash,
            token_version: { increment: 1 },
            password_reset_token_hash: null,
            password_reset_expires_at: null,
          },
        });

        await writeAuditLog(tx, {
          actorType: 'ADMIN',
          actorId: admin.id,
          action: 'ADMIN_STUDENT_PASSWORD_RESET',
          entityType: 'student_users',
          entityId: id,
          metadata: { login_code: existing.login_code },
          ipAddress: request.ip,
          userAgent: request.headers['user-agent'] ?? null,
        });
      });

      return {
        student: {
          id: existing.id,
          login_code: existing.login_code,
        },
        message: 'Student password reset successfully.',
      };
    });

    // 4. Branches & Strict 1:1 Branch-HOD Mappings
    scoped.get('/api/v1/admin/branches', async (request) => {
      const q = request.query as Record<string, string | undefined>;
      const { page, limit } = paginationQuerySchema.parse(q);
      const isActive = parseBooleanQuery(q.is_active);
      const search = q.search?.trim();

      const where: Prisma.BranchWhereInput = {
        ...(isActive !== undefined ? { is_active: isActive } : {}),
        ...(search
          ? {
              OR: [
                { code: { contains: search.toUpperCase() } },
                { name: { contains: search } },
              ],
            }
          : {}),
      };

      const [total, items] = await Promise.all([
        prisma.branch.count({ where }),
        prisma.branch.findMany({
          where,
          orderBy: { code: 'asc' },
          skip: (page - 1) * limit,
          take: limit,
          include: {
            hod_mappings: {
              where: { is_active: true },
              take: 1,
              include: {
                hod_user: { select: { id: true, full_name: true, email: true, is_active: true } },
              },
            },
          },
        }),
      ]);

      return {
        items: items.map((b) => {
          const m = b.hod_mappings[0];
          return {
            id: b.id,
            code: b.code,
            name: b.name,
            is_active: b.is_active,
            created_at: b.created_at,
            active_hod_mapping: m
              ? {
                  id: m.id,
                  hod_user_id: m.hod_user_id,
                  full_name: m.hod_user.full_name,
                  email: m.hod_user.email,
                  assigned_at: m.assigned_at,
                }
              : null,
          };
        }),
        pagination: buildPaginationMeta(page, limit, total),
      };
    });

    scoped.post('/api/v1/admin/branches', async (request, reply) => {
      const data = createBranchSchema.parse(request.body ?? {});
      const admin = request.staffAuth!.user;

      const clash = await prisma.branch.findFirst({
        where: { OR: [{ code: data.code }, { name: data.name }] },
      });
      if (clash) {
        throw new AppError(409, 'DUPLICATE_BRANCH', 'Branch code or name already exists.');
      }

      const branch = await prisma.$transaction(async (tx) => {
        const created = await tx.branch.create({
          data: { code: data.code, name: data.name, is_active: data.is_active },
        });
        await writeAuditLog(tx, {
          actorType: 'ADMIN',
          actorId: admin.id,
          action: 'BRANCH_CREATED',
          entityType: 'branches',
          entityId: created.id,
          metadata: { code: created.code, name: created.name },
          ipAddress: request.ip,
          userAgent: request.headers['user-agent'] ?? null,
        });
        return created;
      });

      return reply.status(201).send({ branch });
    });

    scoped.patch('/api/v1/admin/branches/:id', async (request) => {
      const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
      const data = updateBranchSchema.parse(request.body ?? {});
      const admin = request.staffAuth!.user;

      const existing = await prisma.branch.findUnique({ where: { id } });
      if (!existing) {
        throw new AppError(404, 'BRANCH_NOT_FOUND', 'Branch not found.');
      }

      if (data.code || data.name) {
        const clash = await prisma.branch.findFirst({
          where: {
            NOT: { id },
            OR: [
              ...(data.code ? [{ code: data.code }] : []),
              ...(data.name ? [{ name: data.name }] : []),
            ],
          },
        });
        if (clash) {
          throw new AppError(409, 'DUPLICATE_BRANCH', 'Branch code or name already exists.');
        }
      }

      const branch = await prisma.$transaction(async (tx) => {
        const updated = await tx.branch.update({
          where: { id },
          data: {
            ...(data.code !== undefined ? { code: data.code } : {}),
            ...(data.name !== undefined ? { name: data.name } : {}),
            ...(data.is_active !== undefined ? { is_active: data.is_active } : {}),
          },
        });
        await writeAuditLog(tx, {
          actorType: 'ADMIN',
          actorId: admin.id,
          action: 'BRANCH_UPDATED',
          entityType: 'branches',
          entityId: id,
          metadata: { changes: data },
          ipAddress: request.ip,
          userAgent: request.headers['user-agent'] ?? null,
        });
        return updated;
      });

      return { branch };
    });

    scoped.get('/api/v1/admin/branch-hod-mappings', async (request) => {
      const q = request.query as Record<string, string | undefined>;
      const { page, limit } = paginationQuerySchema.parse(q);
      const isActive = parseBooleanQuery(q.is_active);
      const branchId = q.branch_id?.trim() || undefined;
      const hodUserId = q.hod_user_id?.trim() || undefined;

      const where: Prisma.BranchHodMappingWhereInput = {
        ...(branchId ? { branch_id: branchId } : {}),
        ...(hodUserId ? { hod_user_id: hodUserId } : {}),
        ...(isActive !== undefined ? { is_active: isActive } : {}),
      };

      const [total, items] = await Promise.all([
        prisma.branchHodMapping.count({ where }),
        prisma.branchHodMapping.findMany({
          where,
          orderBy: [{ is_active: 'desc' }, { assigned_at: 'desc' }],
          skip: (page - 1) * limit,
          take: limit,
          include: {
            branch: { select: { id: true, code: true, name: true, is_active: true } },
            hod_user: { select: { id: true, full_name: true, email: true, is_active: true } },
            assigned_by: { select: { id: true, full_name: true, email: true } },
          },
        }),
      ]);

      return {
        items,
        pagination: buildPaginationMeta(page, limit, total),
      };
    });

    scoped.post('/api/v1/admin/branch-hod-mappings', async (request, reply) => {
      const data = createMappingSchema.parse(request.body ?? {});
      const admin = request.staffAuth!.user;

      const mapping = await prisma.$transaction(async (tx) => {
        const branch = await tx.branch.findUnique({ where: { id: data.branch_id } });
        if (!branch || !branch.is_active) {
          throw new AppError(422, 'INVALID_BRANCH', 'Branch does not exist or is inactive.');
        }

        const hodUser = await tx.staffUser.findUnique({ where: { id: data.hod_user_id } });
        if (!hodUser || hodUser.role !== 'HOD' || !hodUser.is_active) {
          throw new AppError(
            422,
            'INVALID_HOD_USER',
            'Selected user must be an active staff account with HOD role.',
          );
        }

        const hodExistingElsewhere = await tx.branchHodMapping.findFirst({
          where: {
            hod_user_id: data.hod_user_id,
            is_active: true,
            NOT: { branch_id: data.branch_id },
          },
          include: { branch: { select: { code: true, name: true } } },
        });

        if (hodExistingElsewhere) {
          throw new AppError(
            409,
            'HOD_ALREADY_ASSIGNED',
            `This HOD is already actively assigned to ${hodExistingElsewhere.branch.code}. Unassign them first under the 1:1 policy.`,
          );
        }

        const priorActiveOnBranch = await tx.branchHodMapping.findFirst({
          where: { branch_id: data.branch_id, is_active: true },
        });

        if (priorActiveOnBranch?.hod_user_id === data.hod_user_id) {
          throw new AppError(
            409,
            'MAPPING_ALREADY_ACTIVE',
            'This HOD is already actively assigned to the selected branch.',
          );
        }

        if (priorActiveOnBranch) {
          await tx.branchHodMapping.update({
            where: { id: priorActiveOnBranch.id },
            data: { is_active: false, unassigned_at: new Date() },
          });
        }

        const created = await tx.branchHodMapping.create({
          data: {
            branch_id: data.branch_id,
            hod_user_id: data.hod_user_id,
            is_active: true,
            assigned_by_id: admin.id,
          },
          include: {
            branch: { select: { id: true, code: true, name: true, is_active: true } },
            hod_user: { select: { id: true, full_name: true, email: true, is_active: true } },
            assigned_by: { select: { id: true, full_name: true, email: true } },
          },
        });

        await writeAuditLog(tx, {
          actorType: 'ADMIN',
          actorId: admin.id,
          action: 'HOD_MAPPING_CHANGED',
          entityType: 'branch_hod_mapping',
          entityId: created.id,
          metadata: {
            branch_id: data.branch_id,
            previous_hod_user_id: priorActiveOnBranch?.hod_user_id ?? null,
            new_hod_user_id: data.hod_user_id,
          },
          ipAddress: request.ip,
          userAgent: request.headers['user-agent'] ?? null,
        });

        return created;
      });

      return reply.status(201).send({ mapping });
    });

    scoped.patch('/api/v1/admin/branch-hod-mappings/:id/deactivate', async (request) => {
      const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
      const admin = request.staffAuth!.user;

      const existing = await prisma.branchHodMapping.findUnique({ where: { id } });
      if (!existing) {
        throw new AppError(404, 'MAPPING_NOT_FOUND', 'Branch-HOD mapping not found.');
      }
      if (!existing.is_active) {
        throw new AppError(409, 'MAPPING_ALREADY_INACTIVE', 'This mapping is already inactive.');
      }

      const mapping = await prisma.$transaction(async (tx) => {
        const updated = await tx.branchHodMapping.update({
          where: { id },
          data: { is_active: false, unassigned_at: new Date() },
          include: {
            branch: { select: { id: true, code: true, name: true, is_active: true } },
            hod_user: { select: { id: true, full_name: true, email: true, is_active: true } },
          },
        });

        await writeAuditLog(tx, {
          actorType: 'ADMIN',
          actorId: admin.id,
          action: 'HOD_MAPPING_DEACTIVATED',
          entityType: 'branch_hod_mapping',
          entityId: id,
          metadata: {
            branch_id: existing.branch_id,
            hod_user_id: existing.hod_user_id,
          },
          ipAddress: request.ip,
          userAgent: request.headers['user-agent'] ?? null,
        });

        return updated;
      });

      return { mapping };
    });

    // 5. Cross-Branch Read-Only Applications Oversight
    scoped.get('/api/v1/admin/applications', async (request) => {
      const q = request.query as Record<string, string | undefined>;
      const { page, limit } = paginationQuerySchema.parse(q);
      const branchId = q.branch_id?.trim() || undefined;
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
        ...(branchId ? { branch_id: branchId } : {}),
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
          orderBy: { created_at: 'desc' },
          skip: (page - 1) * limit,
          take: limit,
          include: {
            branch: { select: { id: true, code: true, name: true } },
            assigned_hod: { select: { id: true, full_name: true } },
            reviewed_by: { select: { id: true, full_name: true } },
          },
        }),
      ]);

      return {
        items: items.map((a) => ({
          id: a.id,
          reference_number: a.reference_number,
          status: a.status,
          outpass_type: a.outpass_type,
          student_user_id: a.student_user_id,
          snapshot_student_name: a.snapshot_student_name,
          snapshot_father_name: a.snapshot_father_name,
          snapshot_roll_number: a.snapshot_roll_number,
          snapshot_academic_year: a.snapshot_academic_year,
          snapshot_mobile_number: a.snapshot_mobile_number,
          snapshot_profile_photo_url: a.snapshot_profile_photo_key
            ? `/api/v1/admin/applications/${a.id}/snapshot-photo`
            : null,
          branch: a.branch,
          assigned_hod: a.assigned_hod,
          reviewed_by: a.reviewed_by,
          reason: a.reason,
          destination: a.destination,
          departure_at: a.departure_at,
          expected_return_at: a.expected_return_at,
          actual_exit_at: a.actual_exit_at,
          actual_return_at: a.actual_return_at,
          rejection_reason: a.rejection_reason,
          reviewed_at: a.reviewed_at,
          created_at: a.created_at,
        })),
        pagination: buildPaginationMeta(page, limit, total),
      };
    });

    scoped.get('/api/v1/admin/applications/:id', async (request) => {
      const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
      const appRecord = await prisma.outpassApplication.findUnique({
        where: { id },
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

      return {
        application: {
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
            ? `/api/v1/admin/applications/${appRecord.id}/snapshot-photo`
            : null,
          branch: appRecord.branch,
          assigned_hod: appRecord.assigned_hod,
          reviewed_by: appRecord.reviewed_by,
          reason: appRecord.reason,
          destination: appRecord.destination,
          departure_at: appRecord.departure_at,
          expected_return_at: appRecord.expected_return_at,
          actual_exit_at: appRecord.actual_exit_at,
          actual_return_at: appRecord.actual_return_at,
          rejection_reason: appRecord.rejection_reason,
          reviewed_at: appRecord.reviewed_at,
          created_at: appRecord.created_at,
        },
        attachments: appRecord.attachments.map((att) => ({
          id: att.id,
          original_filename: att.original_filename,
          mime_type: att.mime_type,
          size_bytes: att.size_bytes,
          uploaded_at: att.uploaded_at,
          download_url: `/api/v1/admin/applications/${appRecord.id}/attachments/${att.id}`,
        })),
        qr_pass: appRecord.qr_pass,
        gate_logs: appRecord.gate_logs,
      };
    });

    scoped.get('/api/v1/admin/applications/:id/attachments/:attachmentId', async (request, reply) => {
      const { id, attachmentId } = z
        .object({ id: z.string().uuid(), attachmentId: z.string().uuid() })
        .parse(request.params);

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

    scoped.get('/api/v1/admin/applications/:id/snapshot-photo', async (request, reply) => {
      const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
      const appRecord = await prisma.outpassApplication.findUnique({
        where: { id },
        select: { snapshot_profile_photo_key: true },
      });
      if (!appRecord?.snapshot_profile_photo_key) {
        throw new AppError(404, 'PHOTO_NOT_FOUND', 'Snapshot photo not found.');
      }

      const buf = await readStoredFile(appRecord.snapshot_profile_photo_key);
      const ext = appRecord.snapshot_profile_photo_key.split('.').pop()?.toLowerCase();
      const mime =
        ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
      reply.header('Content-Type', mime);
      reply.header('X-Content-Type-Options', 'nosniff');
      reply.header('Cache-Control', 'private, no-store');
      return reply.send(buf);
    });

    // 6. Gate Logs, Notifications, Audit Logs & System Settings
    scoped.get('/api/v1/admin/gate-logs', async (request) => {
      const q = request.query as Record<string, string | undefined>;
      const { page, limit } = paginationQuerySchema.parse(q);
      const branchId = q.branch_id?.trim() || undefined;
      const watchmanId = q.watchman_id?.trim() || undefined;
      const actionType =
        q.action_type && GATE_ACTION_TYPES.includes(q.action_type as (typeof GATE_ACTION_TYPES)[number])
          ? q.action_type
          : undefined;
      const verificationMethod =
        q.verification_method &&
        VERIFICATION_METHODS.includes(q.verification_method as (typeof VERIFICATION_METHODS)[number])
          ? q.verification_method
          : undefined;
      const dateRange = parseDateRange(q.from_date, q.to_date);
      const search = q.search?.trim();

      const where: Prisma.GateLogWhereInput = {
        ...(actionType ? { action_type: actionType } : {}),
        ...(verificationMethod ? { verification_method: verificationMethod } : {}),
        ...(watchmanId ? { watchman_id: watchmanId } : {}),
        ...(dateRange ? { recorded_at: dateRange } : {}),
        ...(branchId ? { application: { branch_id: branchId } } : {}),
        ...(search
          ? {
              OR: [
                { qr_pass: { pass_code: { contains: search.toUpperCase() } } },
                { application: { reference_number: { contains: search.toUpperCase() } } },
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
            watchman: { select: { id: true, full_name: true } },
            qr_pass: { select: { id: true, pass_code: true, pass_status: true } },
            application: {
              select: {
                id: true,
                reference_number: true,
                snapshot_student_name: true,
                snapshot_roll_number: true,
                outpass_type: true,
                branch: { select: { id: true, code: true, name: true } },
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

    scoped.get('/api/v1/admin/notifications', async (request) => {
      const q = request.query as Record<string, string | undefined>;
      const { page, limit } = paginationQuerySchema.parse(q);
      const unreadOnly = parseBooleanQuery(q.unread_only) === true;
      const admin = request.staffAuth!.user;

      const where: Prisma.NotificationWhereInput = {
        recipient_staff_id: admin.id,
        ...(unreadOnly ? { is_read: false } : {}),
      };

      const [total, unreadCount, items] = await Promise.all([
        prisma.notification.count({ where }),
        prisma.notification.count({ where: { recipient_staff_id: admin.id, is_read: false } }),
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

    scoped.patch('/api/v1/admin/notifications/:id/read', async (request) => {
      const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
      const admin = request.staffAuth!.user;

      const existing = await prisma.notification.findFirst({
        where: { id, recipient_staff_id: admin.id },
      });
      if (!existing) {
        throw new AppError(404, 'NOTIFICATION_NOT_FOUND', 'Notification not found.');
      }

      const notification = await prisma.notification.update({
        where: { id },
        data: { is_read: true, read_at: existing.read_at ?? new Date() },
      });
      return { notification };
    });

    scoped.post('/api/v1/admin/notifications/read-all', async (request) => {
      const admin = request.staffAuth!.user;
      const result = await prisma.notification.updateMany({
        where: { recipient_staff_id: admin.id, is_read: false },
        data: { is_read: true, read_at: new Date() },
      });
      return { updated_count: result.count };
    });

    scoped.get('/api/v1/admin/audit-logs', async (request) => {
      const q = request.query as Record<string, string | undefined>;
      const { page, limit } = paginationQuerySchema.parse(q);
      const actorType =
        q.actor_type && ACTOR_TYPES.includes(q.actor_type as (typeof ACTOR_TYPES)[number])
          ? q.actor_type
          : undefined;
      const actorId = q.actor_id?.trim() || undefined;
      const action = q.action?.trim() || undefined;
      const entityType = q.entity_type?.trim() || undefined;
      const dateRange = parseDateRange(q.from_date, q.to_date);

      const where: Prisma.AuditLogWhereInput = {
        ...(actorType ? { actor_type: actorType } : {}),
        ...(actorId ? { actor_id: actorId } : {}),
        ...(action ? { action: { contains: action } } : {}),
        ...(entityType ? { entity_type: entityType } : {}),
        ...(dateRange ? { created_at: dateRange } : {}),
      };

      const [total, items] = await Promise.all([
        prisma.auditLog.count({ where }),
        prisma.auditLog.findMany({
          where,
          orderBy: { created_at: 'desc' },
          skip: (page - 1) * limit,
          take: limit,
        }),
      ]);

      return {
        items: items.map((row) => ({
          id: row.id,
          actor_type: row.actor_type,
          actor_id: row.actor_id,
          action: row.action,
          entity_type: row.entity_type,
          entity_id: row.entity_id,
          metadata: safeParseMetadata(row.metadata),
          ip_address: row.ip_address,
          user_agent: row.user_agent,
          created_at: row.created_at,
        })),
        pagination: buildPaginationMeta(page, limit, total),
      };
    });

    scoped.get('/api/v1/admin/settings', async () => {
      const rows = await prisma.systemSetting.findMany({ orderBy: { key: 'asc' } });
      const settings: Record<string, string> = {};
      for (const r of rows) {
        settings[r.key] = r.value;
      }
      return { settings, items: rows };
    });

    scoped.patch('/api/v1/admin/settings', async (request) => {
      const data = updateSettingsSchema.parse(request.body ?? {});
      const admin = request.staffAuth!.user;

      const entries = Object.entries(data).filter(([, v]) => v !== undefined);
      if (entries.length === 0) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Provide at least one setting to update.');
      }

      await prisma.$transaction(async (tx) => {
        for (const [key, value] of entries) {
          await tx.systemSetting.upsert({
            where: { key },
            update: { value: String(value), updated_by_id: admin.id },
            create: { key, value: String(value), updated_by_id: admin.id },
          });
        }

        await writeAuditLog(tx, {
          actorType: 'ADMIN',
          actorId: admin.id,
          action: 'SYSTEM_SETTINGS_UPDATED',
          entityType: 'system_settings',
          entityId: null,
          metadata: { updated_keys: entries.map(([k]) => k), values: Object.fromEntries(entries) },
          ipAddress: request.ip,
          userAgent: request.headers['user-agent'] ?? null,
        });
      });

      const rows = await prisma.systemSetting.findMany({ orderBy: { key: 'asc' } });
      const settings: Record<string, string> = {};
      for (const r of rows) {
        settings[r.key] = r.value;
      }
      return { settings, items: rows };
    });
  });
}
