import type { Branch, StaffUser, StudentProfile, StudentUser } from '@prisma/client';
import type { FastifyRequest } from 'fastify';
import type { StaffRole } from '../constants/enums.js';
import { prisma } from '../db/prisma.js';
import {
  STAFF_COOKIE_NAME,
  STUDENT_COOKIE_NAME,
  verifySessionToken,
} from '../utils/crypto.js';
import { AppError } from '../utils/errors.js';

export interface AuthenticatedStudent {
  user: StudentUser;
  profile: (StudentProfile & { branch: Branch }) | null;
}

export interface AuthenticatedStaff {
  user: StaffUser;
}

export interface ResolvedHodInfo {
  hod_mapping_id: string;
  hod_user_id: string;
  full_name: string;
}

export interface ActiveHodBranchInfo {
  mappingId: string;
  branch: {
    id: string;
    code: string;
    name: string;
  };
}

declare module 'fastify' {
  interface FastifyRequest {
    studentAuth?: AuthenticatedStudent;
    staffAuth?: AuthenticatedStaff;
  }
}

export async function requireStudent(request: FastifyRequest): Promise<void> {
  const token = request.cookies[STUDENT_COOKIE_NAME];
  const payload = verifySessionToken(token, 'STUDENT');
  if (!payload) {
    throw new AppError(401, 'UNAUTHORIZED', 'Student authentication required.');
  }

  const user = await prisma.studentUser.findUnique({
    where: { id: payload.actorId },
    include: {
      profile: {
        include: { branch: true },
      },
    },
  });

  if (!user || !user.is_active || user.token_version !== payload.tokenVersion) {
    throw new AppError(401, 'UNAUTHORIZED', 'Student session is invalid or expired.');
  }

  const { profile, ...studentUser } = user;
  request.studentAuth = { user: studentUser, profile };
}

export function requireStaff(allowedRoles?: readonly StaffRole[]) {
  return async function staffAuthGuard(request: FastifyRequest): Promise<void> {
    const token = request.cookies[STAFF_COOKIE_NAME];
    const payload = verifySessionToken(token, 'STAFF');
    if (!payload) {
      throw new AppError(401, 'UNAUTHORIZED', 'Staff authentication required.');
    }

    const staff = await prisma.staffUser.findUnique({
      where: { id: payload.actorId },
    });

    if (!staff || !staff.is_active || staff.token_version !== payload.tokenVersion) {
      throw new AppError(401, 'UNAUTHORIZED', 'Staff session is invalid or expired.');
    }

    if (allowedRoles && !allowedRoles.includes(staff.role as StaffRole)) {
      throw new AppError(403, 'FORBIDDEN', 'You do not have permission to perform this action.');
    }

    request.staffAuth = { user: staff };
  };
}

export async function resolveActiveHodBranch(
  hodUserId: string,
): Promise<ActiveHodBranchInfo | null> {
  const mapping = await prisma.branchHodMapping.findFirst({
    where: { hod_user_id: hodUserId, is_active: true },
    include: { branch: true },
  });
  if (!mapping || !mapping.branch.is_active) {
    return null;
  }
  return {
    mappingId: mapping.id,
    branch: {
      id: mapping.branch.id,
      code: mapping.branch.code,
      name: mapping.branch.name,
    },
  };
}

export async function resolveBranchActiveHod(
  branchId: string,
): Promise<ResolvedHodInfo | null> {
  const mapping = await prisma.branchHodMapping.findFirst({
    where: { branch_id: branchId, is_active: true },
    include: {
      hod_user: {
        select: { id: true, full_name: true, is_active: true },
      },
    },
  });

  if (!mapping || !mapping.hod_user.is_active) {
    return null;
  }

  return {
    hod_mapping_id: mapping.id,
    hod_user_id: mapping.hod_user.id,
    full_name: mapping.hod_user.full_name,
  };
}
