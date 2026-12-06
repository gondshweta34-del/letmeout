import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type { PrismaClient } from '@prisma/client';

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'outpass-phase3-'));
const tempDbPath = path.join(tempDir, 'test.db');
const devDbPath = path.resolve(process.cwd(), 'prisma', 'dev.db');

let app: FastifyInstance;
let prisma: PrismaClient;

beforeAll(async () => {
  if (!fs.existsSync(devDbPath)) {
    throw new Error(`Expected migrated SQLite database at ${devDbPath}`);
  }
  fs.copyFileSync(devDbPath, tempDbPath);

  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL = `file:${tempDbPath}`;
  process.env.SESSION_SECRET = 'test-session-secret-minimum-32-chars-0001';
  process.env.PASS_MASTER_KEY = 'test-pass-master-key-minimum-32-chars-0002';

  const prismaMod = await import('../src/db/prisma.js');
  const appMod = await import('../src/app.js');
  prisma = prismaMod.prisma;
  app = appMod.buildApp();
  await prisma.$connect();
});

afterAll(async () => {
  await app?.close();
  await prisma?.$disconnect();
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe('Phase 3 Health, Seed & Schema Constraints', () => {
  it('GET /api/v1/health returns 200 and verifies DB connectivity', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/health' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.status).toBe('ok');
    expect(body.database).toBe('connected');
    expect(typeof body.timestamp).toBe('string');
  });

  it('Unknown routes return standard error envelope with request_id', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/does-not-exist' });
    expect(res.statusCode).toBe(404);
    const body = res.json();
    expect(body.error.code).toBe('NOT_FOUND');
    expect(typeof body.error.request_id).toBe('string');
  });

  it('Enforces zero student_id column in student_users, student_profiles, and outpass_applications', async () => {
    const tables = ['student_users', 'student_profiles', 'outpass_applications'] as const;
    for (const table of tables) {
      const cols = await prisma.$queryRawUnsafe<Array<{ name: string }>>(`PRAGMA table_info("${table}")`);
      const names = cols.map((c) => c.name);
      expect(names).not.toContain('student_id');
    }
  });

  it('Enforces unique login_code and unique email on student_users', async () => {
    const s1 = await prisma.studentUser.create({
      data: {
        login_code: 'STU-2026-AB23CD',
        email: 'riya@college.edu',
        password_hash: '$argon2id$v=19$m=65536,t=3,p=1$fake$hash',
      },
    });
    expect(s1.login_code).toBe('STU-2026-AB23CD');

    await expect(
      prisma.studentUser.create({
        data: {
          login_code: 'STU-2026-AB23CD',
          email: 'other@college.edu',
          password_hash: '$argon2id$v=19$m=65536,t=3,p=1$fake$hash',
        },
      }),
    ).rejects.toThrow();

    await expect(
      prisma.studentUser.create({
        data: {
          login_code: 'STU-2026-EF45GH',
          email: 'riya@college.edu',
          password_hash: '$argon2id$v=19$m=65536,t=3,p=1$fake$hash',
        },
      }),
    ).rejects.toThrow();
  });

  it('Enforces partial unique roll_number per (branch_id, academic_year) while allowing multiple NULL roll numbers', async () => {
    const branch = await prisma.branch.create({
      data: { code: 'CSE', name: 'Computer Science & Engineering' },
    });

    const uA = await prisma.studentUser.create({
      data: { login_code: 'STU-2026-R11111', email: 'a@college.edu', password_hash: 'hash' },
    });
    const uB = await prisma.studentUser.create({
      data: { login_code: 'STU-2026-R22222', email: 'b@college.edu', password_hash: 'hash' },
    });
    const uC = await prisma.studentUser.create({
      data: { login_code: 'STU-2026-R33333', email: 'c@college.edu', password_hash: 'hash' },
    });

    await prisma.studentProfile.create({
      data: {
        student_user_id: uA.id,
        full_name: 'Student A',
        father_name: 'Father A',
        branch_id: branch.id,
        academic_year: '3rd Year',
        roll_number: null,
      },
    });

    await prisma.studentProfile.create({
      data: {
        student_user_id: uB.id,
        full_name: 'Student B',
        father_name: 'Father B',
        branch_id: branch.id,
        academic_year: '3rd Year',
        roll_number: '22CSE001',
      },
    });

    await expect(
      prisma.studentProfile.create({
        data: {
          student_user_id: uC.id,
          full_name: 'Student C',
          father_name: 'Father C',
          branch_id: branch.id,
          academic_year: '3rd Year',
          roll_number: '22cse001',
        },
      }),
    ).rejects.toThrow();

    // NULL roll_number should still succeed for uC
    const pC = await prisma.studentProfile.create({
      data: {
        student_user_id: uC.id,
        full_name: 'Student C',
        father_name: 'Father C',
        branch_id: branch.id,
        academic_year: '3rd Year',
        roll_number: null,
      },
    });
    expect(pC.roll_number).toBeNull();
  });

  it('Enforces strict 1:1 active branch_hod_mapping via partial unique indexes and gate_logs UNIQUE(pass_id, action_type)', async () => {
    const admin = await prisma.staffUser.findFirstOrThrow({ where: { role: 'ADMIN' } });
    const branch1 = await prisma.branch.create({ data: { code: 'ECE', name: 'Electronics' } });
    const branch2 = await prisma.branch.create({ data: { code: 'ME', name: 'Mechanical' } });

    const hod1 = await prisma.staffUser.create({
      data: { full_name: 'HOD One', email: 'hod1@college.edu', password_hash: 'hash', role: 'HOD' },
    });
    const hod2 = await prisma.staffUser.create({
      data: { full_name: 'HOD Two', email: 'hod2@college.edu', password_hash: 'hash', role: 'HOD' },
    });
    const watchman = await prisma.staffUser.create({
      data: { full_name: 'Gate Watchman', email: 'gate@college.edu', password_hash: 'hash', role: 'WATCHMAN' },
    });

    // Historical inactive mapping on branch1 should not block active mapping
    await prisma.branchHodMapping.create({
      data: {
        branch_id: branch1.id,
        hod_user_id: hod2.id,
        is_active: false,
        assigned_by_id: admin.id,
        unassigned_at: new Date(),
      },
    });

    const activeMapping = await prisma.branchHodMapping.create({
      data: {
        branch_id: branch1.id,
        hod_user_id: hod1.id,
        is_active: true,
        assigned_by_id: admin.id,
      },
    });

    // Second active HOD on same branch must fail
    await expect(
      prisma.branchHodMapping.create({
        data: {
          branch_id: branch1.id,
          hod_user_id: hod2.id,
          is_active: true,
          assigned_by_id: admin.id,
        },
      }),
    ).rejects.toThrow();

    // Same active HOD on second branch must fail (strict 1:1)
    await expect(
      prisma.branchHodMapping.create({
        data: {
          branch_id: branch2.id,
          hod_user_id: hod1.id,
          is_active: true,
          assigned_by_id: admin.id,
        },
      }),
    ).rejects.toThrow();

    const student = await prisma.studentUser.create({
      data: { login_code: 'STU-2026-G77777', email: 'gate-stu@college.edu', password_hash: 'hash' },
    });

    const appRecord = await prisma.outpassApplication.create({
      data: {
        reference_number: 'OP-2026-000001',
        student_user_id: student.id,
        snapshot_student_name: 'Gate Student',
        snapshot_father_name: 'Parent',
        snapshot_academic_year: '4th Year',
        branch_id: branch1.id,
        hod_mapping_id: activeMapping.id,
        assigned_hod_id: hod1.id,
        reviewed_by_id: hod1.id,
        outpass_type: 'TEMPORARY',
        reason: 'Medical checkup at nearby clinic',
        departure_at: new Date(),
        expected_return_at: new Date(Date.now() + 2 * 3600 * 1000),
        status: 'APPROVED',
        reviewed_at: new Date(),
      },
    });

    const pass = await prisma.qrPass.create({
      data: {
        application_id: appRecord.id,
        pass_code: 'PASS-8F3K-92XM',
        token_salt: crypto.randomBytes(16).toString('hex'),
        token_hash: crypto.createHash('sha256').update('opaque-token').digest('hex'),
        pass_status: 'ACTIVE',
        issued_by_id: hod1.id,
        valid_from: new Date(),
        valid_until: new Date(Date.now() + 3 * 3600 * 1000),
      },
    });

    await prisma.gateLog.create({
      data: {
        pass_id: pass.id,
        application_id: appRecord.id,
        watchman_id: watchman.id,
        action_type: 'EXITED',
        verification_method: 'QR_SCAN',
      },
    });

    // Duplicate EXITED on same pass must fail
    await expect(
      prisma.gateLog.create({
        data: {
          pass_id: pass.id,
          application_id: appRecord.id,
          watchman_id: watchman.id,
          action_type: 'EXITED',
          verification_method: 'QR_SCAN',
        },
      }),
    ).rejects.toThrow();

    // RETURNED on same pass succeeds once
    const ret = await prisma.gateLog.create({
      data: {
        pass_id: pass.id,
        application_id: appRecord.id,
        watchman_id: watchman.id,
        action_type: 'RETURNED',
        verification_method: 'QR_SCAN',
      },
    });
    expect(ret.action_type).toBe('RETURNED');

    // Duplicate RETURNED on same pass must fail
    await expect(
      prisma.gateLog.create({
        data: {
          pass_id: pass.id,
          application_id: appRecord.id,
          watchman_id: watchman.id,
          action_type: 'RETURNED',
          verification_method: 'MANUAL_PASS_CODE',
        },
      }),
    ).rejects.toThrow();
  });
});
