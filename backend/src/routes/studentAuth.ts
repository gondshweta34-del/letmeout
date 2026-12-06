import type { Branch, StudentProfile, StudentUser } from '@prisma/client';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { prisma } from '../db/prisma.js';
import {
  requireStudent,
  resolveBranchActiveHod,
} from '../middleware/auth.js';
import { writeAuditLog } from '../services/auditService.js';
import {
  deleteStoredFileQuietly,
  PROFILE_PHOTO_ALLOWED_MIMES,
  readStoredFile,
  validateAndStoreFile,
} from '../services/fileStorage.js';
import { studentLoginLimiter } from '../services/loginRateLimiter.js';
import {
  clearSessionCookie,
  createSessionToken,
  generateStudentLoginCode,
  hashPassword,
  setSessionCookie,
  STUDENT_COOKIE_NAME,
  verifyPassword,
  verifySessionToken,
} from '../utils/crypto.js';
import { AppError } from '../utils/errors.js';

const signupSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.').max(255).transform((v) => v.toLowerCase()),
  password: z.string().min(10, 'Password must be at least 10 characters.').max(128),
  full_name: z.string().trim().min(2, 'Full name is required.').max(120),
  father_name: z.string().trim().min(2, "Father's name is required.").max(120),
  branch_id: z.string().uuid('Select a valid branch.'),
  academic_year: z.string().trim().min(2, 'Academic year is required.').max(32),
  roll_number: z
    .string()
    .trim()
    .max(40)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  mobile_number: z
    .string()
    .trim()
    .regex(/^[0-9+\-\s()]{7,20}$/, 'Enter a valid mobile number.')
    .optional()
    .nullable()
    .or(z.literal(''))
    .transform((v) => (v && v.length > 0 ? v : null)),
});

const loginSchema = z.object({
  login_code: z
    .string()
    .trim()
    .min(4, 'Student Login ID is required.')
    .max(32)
    .transform((v) => v.toUpperCase()),
  password: z.string().min(1, 'Password is required.').max(128),
});

const changePasswordSchema = z.object({
  current_password: z.string().min(1, 'Current password is required.').max(128),
  new_password: z.string().min(10, 'New password must be at least 10 characters.').max(128),
});

function formatStudentUser(user: StudentUser) {
  return {
    id: user.id,
    login_code: user.login_code,
    email: user.email,
    is_active: user.is_active,
  };
}

function formatStudentProfile(profile: StudentProfile & { branch: Branch }) {
  return {
    id: profile.id,
    full_name: profile.full_name,
    father_name: profile.father_name,
    roll_number: profile.roll_number,
    branch: {
      id: profile.branch.id,
      code: profile.branch.code,
      name: profile.branch.name,
    },
    academic_year: profile.academic_year,
    mobile_number: profile.mobile_number,
    profile_photo_url: profile.profile_photo_key ? '/api/v1/student/profile/photo' : null,
  };
}

async function extractSignupInput(request: FastifyRequest): Promise<{
  fields: Record<string, unknown>;
  photoBuffer: Buffer | null;
}> {
  if (!request.isMultipart()) {
    const body = (request.body ?? {}) as Record<string, unknown>;
    return { fields: body, photoBuffer: null };
  }

  const fields: Record<string, unknown> = {};
  let photoBuffer: Buffer | null = null;

  for await (const part of request.parts()) {
    if (part.type === 'file') {
      if (part.fieldname === 'profile_photo' || part.fieldname === 'photo') {
        const buf = await part.toBuffer();
        if (buf.length > 0) {
          photoBuffer = buf;
        }
      } else {
        // Consume unused file stream
        await part.toBuffer();
      }
    } else {
      fields[part.fieldname] = part.value;
    }
  }

  return { fields, photoBuffer };
}

export async function studentAuthRoutes(app: FastifyInstance): Promise<void> {
  // 1. Public active branches lookup with read-only resolved HOD
  app.get(
    '/api/v1/student/branches',
    {
      config: {
        rateLimit: { max: 60, timeWindow: '1 minute' },
      },
    },
    async () => {
      const branches = await prisma.branch.findMany({
        where: { is_active: true },
        orderBy: { code: 'asc' },
        include: {
          hod_mappings: {
            where: { is_active: true },
            take: 1,
            include: {
              hod_user: {
                select: { id: true, full_name: true, is_active: true },
              },
            },
          },
        },
      });

      return {
        branches: branches.map((b) => {
          const activeMapping = b.hod_mappings[0];
          const resolvedHod =
            activeMapping && activeMapping.hod_user.is_active
              ? {
                  hod_mapping_id: activeMapping.id,
                  hod_user_id: activeMapping.hod_user.id,
                  full_name: activeMapping.hod_user.full_name,
                }
              : null;

          return {
            id: b.id,
            code: b.code,
            name: b.name,
            resolved_hod: resolvedHod,
            is_selectable: resolvedHod !== null,
          };
        }),
      };
    },
  );

  // 2. Student Signup (Email + Password + Optional Photo -> Generates Unique login_code)
  app.post(
    '/api/v1/student/auth/signup',
    {
      config: {
        rateLimit: { max: 5, timeWindow: '15 minutes' },
      },
    },
    async (request, reply) => {
      const { fields, photoBuffer } = await extractSignupInput(request);

      if ('student_id' in fields || 'studentId' in fields) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Manual Student ID field is not permitted.', [
          { field: 'student_id', reason: 'Manual student_id field is prohibited by specification.' },
        ]);
      }

      const data = signupSchema.parse(fields);

      let storedPhoto: Awaited<ReturnType<typeof validateAndStoreFile>> | null = null;
      if (photoBuffer) {
        storedPhoto = await validateAndStoreFile(
          photoBuffer,
          'profile-photos',
          PROFILE_PHOTO_ALLOWED_MIMES,
        );
      }

      try {
        const result = await prisma.$transaction(async (tx) => {
          const branch = await tx.branch.findUnique({ where: { id: data.branch_id } });
          if (!branch || !branch.is_active) {
            throw new AppError(400, 'INVALID_BRANCH', 'Selected branch is invalid or inactive.', [
              { field: 'branch_id', reason: 'Branch does not exist or is inactive' },
            ]);
          }

          const existingEmail = await tx.studentUser.findUnique({
            where: { email: data.email },
          });
          if (existingEmail) {
            throw new AppError(
              409,
              'DUPLICATE_EMAIL',
              'Unable to register with this email address. If you already have an account, please log in.',
              [{ field: 'email', reason: 'Email already registered' }],
            );
          }

          if (data.roll_number) {
            const existingRoll = await tx.$queryRaw<Array<{ id: string }>>`
              SELECT id FROM student_profiles
              WHERE branch_id = ${data.branch_id}
                AND academic_year = ${data.academic_year}
                AND lower(roll_number) = lower(${data.roll_number})
              LIMIT 1
            `;
            if (existingRoll.length > 0) {
              throw new AppError(
                409,
                'DUPLICATE_ROLL_NUMBER',
                'An account with this roll number already exists for the selected branch and academic year.',
                [{ field: 'roll_number', reason: 'Roll number already registered' }],
              );
            }
          }

          const passwordHash = await hashPassword(data.password);

          let loginCode = generateStudentLoginCode();
          for (let attempt = 0; attempt < 5; attempt += 1) {
            const clash = await tx.studentUser.findUnique({ where: { login_code: loginCode } });
            if (!clash) break;
            loginCode = generateStudentLoginCode();
          }

          const user = await tx.studentUser.create({
            data: {
              login_code: loginCode,
              email: data.email,
              password_hash: passwordHash,
              is_active: true,
              token_version: 1,
            },
          });

          const profile = await tx.studentProfile.create({
            data: {
              student_user_id: user.id,
              full_name: data.full_name,
              father_name: data.father_name,
              roll_number: data.roll_number,
              branch_id: data.branch_id,
              academic_year: data.academic_year,
              mobile_number: data.mobile_number,
              profile_photo_key: storedPhoto?.storageKey ?? null,
              profile_photo_mime: storedPhoto?.mimeType ?? null,
              profile_photo_size: storedPhoto?.sizeBytes ?? null,
              profile_photo_checksum: storedPhoto?.sha256Checksum ?? null,
            },
            include: { branch: true },
          });

          await writeAuditLog(tx, {
            actorType: 'STUDENT',
            actorId: user.id,
            action: 'STUDENT_REGISTERED',
            entityType: 'student_users',
            entityId: user.id,
            metadata: {
              login_code: user.login_code,
              branch_id: data.branch_id,
              academic_year: data.academic_year,
              has_photo: Boolean(storedPhoto),
            },
            ipAddress: request.ip,
            userAgent: request.headers['user-agent'] ?? null,
          });

          return { user, profile };
        });

        const resolvedHod = await resolveBranchActiveHod(result.profile.branch_id);
        const token = createSessionToken('STUDENT', result.user.id, result.user.token_version);
        setSessionCookie(reply, STUDENT_COOKIE_NAME, token);

        return reply.status(201).send({
          student: formatStudentUser(result.user),
          profile: formatStudentProfile(result.profile),
          resolved_hod: resolvedHod,
          notice:
            'Save your unique Student Login ID (login_code). You will use it with your password for future logins.',
        });
      } catch (err) {
        if (storedPhoto) {
          await deleteStoredFileQuietly(storedPhoto.storageKey);
        }
        throw err;
      }
    },
  );

  // 3. Student Login (login_code + password)
  app.post(
    '/api/v1/student/auth/login',
    {
      config: {
        rateLimit: { max: 30, timeWindow: '15 minutes' },
      },
    },
    async (request, reply) => {
      const { login_code, password } = loginSchema.parse(request.body ?? {});
      const limiterKey = `${request.ip}:${login_code}`;

      const blockStatus = studentLoginLimiter.isBlocked(limiterKey);
      if (blockStatus.blocked) {
        throw new AppError(
          429,
          'RATE_LIMIT_EXCEEDED',
          `Too many failed login attempts. Try again in ${blockStatus.retryAfterSeconds} seconds.`,
        );
      }

      const user = await prisma.studentUser.findUnique({
        where: { login_code },
        include: {
          profile: {
            include: { branch: true },
          },
        },
      });

      const passwordValid = user ? await verifyPassword(user.password_hash, password) : false;

      if (!user || !user.is_active || !passwordValid) {
        studentLoginLimiter.recordFailure(limiterKey);
        await writeAuditLog(prisma, {
          actorType: 'STUDENT',
          actorId: user?.id ?? null,
          action: 'AUTH_LOGIN_FAILED',
          entityType: 'student_users',
          entityId: user?.id ?? null,
          metadata: {
            login_code,
            reason: !user ? 'NOT_FOUND' : !user.is_active ? 'INACTIVE' : 'BAD_PASSWORD',
          },
          ipAddress: request.ip,
          userAgent: request.headers['user-agent'] ?? null,
        });
        throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid Student Login ID or credentials.');
      }

      studentLoginLimiter.reset(limiterKey);
      const updatedUser = await prisma.studentUser.update({
        where: { id: user.id },
        data: { last_login_at: new Date() },
      });

      await writeAuditLog(prisma, {
        actorType: 'STUDENT',
        actorId: user.id,
        action: 'AUTH_LOGIN_SUCCESS',
        entityType: 'student_users',
        entityId: user.id,
        metadata: { login_code: user.login_code },
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'] ?? null,
      });

      const token = createSessionToken('STUDENT', updatedUser.id, updatedUser.token_version);
      setSessionCookie(reply, STUDENT_COOKIE_NAME, token);

      const resolvedHod = user.profile
        ? await resolveBranchActiveHod(user.profile.branch_id)
        : null;

      return reply.status(200).send({
        student: formatStudentUser(updatedUser),
        profile: user.profile ? formatStudentProfile(user.profile) : null,
        resolved_hod: resolvedHod,
      });
    },
  );

  // 4. Student Logout
  app.post('/api/v1/student/auth/logout', async (request, reply) => {
    const payload = verifySessionToken(request.cookies[STUDENT_COOKIE_NAME], 'STUDENT');
    if (payload) {
      await writeAuditLog(prisma, {
        actorType: 'STUDENT',
        actorId: payload.actorId,
        action: 'AUTH_LOGOUT',
        entityType: 'student_users',
        entityId: payload.actorId,
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'] ?? null,
      });
    }
    clearSessionCookie(reply, STUDENT_COOKIE_NAME);
    return reply.status(200).send({ message: 'Logged out successfully.' });
  });

  // 5. Current Student Session
  app.get(
    '/api/v1/student/auth/me',
    { preHandler: requireStudent },
    async (request) => {
      const auth = request.studentAuth!;
      const resolvedHod = auth.profile
        ? await resolveBranchActiveHod(auth.profile.branch_id)
        : null;

      return {
        student: formatStudentUser(auth.user),
        profile: auth.profile ? formatStudentProfile(auth.profile) : null,
        resolved_hod: resolvedHod,
      };
    },
  );

  // 6. Student Change Password (increments token_version and re-issues current session cookie)
  app.post(
    '/api/v1/student/auth/change-password',
    {
      preHandler: requireStudent,
      config: { rateLimit: { max: 5, timeWindow: '15 minutes' } },
    },
    async (request, reply) => {
      const { current_password, new_password } = changePasswordSchema.parse(request.body ?? {});
      const auth = request.studentAuth!;

      const validCurrent = await verifyPassword(auth.user.password_hash, current_password);
      if (!validCurrent) {
        throw new AppError(401, 'INVALID_CREDENTIALS', 'Current password is incorrect.');
      }

      const newHash = await hashPassword(new_password);
      const updated = await prisma.studentUser.update({
        where: { id: auth.user.id },
        data: {
          password_hash: newHash,
          token_version: { increment: 1 },
        },
      });

      await writeAuditLog(prisma, {
        actorType: 'STUDENT',
        actorId: auth.user.id,
        action: 'STUDENT_PASSWORD_CHANGED',
        entityType: 'student_users',
        entityId: auth.user.id,
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'] ?? null,
      });

      const refreshedToken = createSessionToken(
        'STUDENT',
        updated.id,
        updated.token_version,
      );
      setSessionCookie(reply, STUDENT_COOKIE_NAME, refreshedToken);

      return reply.status(200).send({ message: 'Password updated successfully.' });
    },
  );

  // 7. Stream Authenticated Student's Own Profile Photo
  app.get(
    '/api/v1/student/profile/photo',
    { preHandler: requireStudent },
    async (request, reply) => {
      const profile = request.studentAuth!.profile;
      if (!profile?.profile_photo_key) {
        throw new AppError(404, 'PHOTO_NOT_FOUND', 'No profile photo uploaded.');
      }

      const fileBuffer = await readStoredFile(profile.profile_photo_key);
      reply.header('Content-Type', profile.profile_photo_mime ?? 'application/octet-stream');
      reply.header('X-Content-Type-Options', 'nosniff');
      reply.header('Cache-Control', 'private, no-store');
      return reply.send(fileBuffer);
    },
  );
}
