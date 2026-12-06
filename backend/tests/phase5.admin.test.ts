import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type { PrismaClient } from '@prisma/client';

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'outpass-phase5-'));
const tempDbPath = path.join(tempDir, 'test.db');
const tempStorageDir = path.join(tempDir, 'storage');
const devDbPath = path.resolve(process.cwd(), 'prisma', 'dev.db');

let app: FastifyInstance;
let prisma: PrismaClient;
let hashPassword: (p: string) => Promise<string>;

let adminCookie = '';
let hodCookie = '';
let watchmanCookie = '';
let studentCookie = '';
let studentLoginCode = '';
let studentUserId = '';
let cseBranchId = '';
let eceBranchId = '';

function extractCookie(setCookieHeader: string | string[] | undefined, cookieName: string): string {
  const list = Array.isArray(setCookieHeader) ? setCookieHeader : setCookieHeader ? [setCookieHeader] : [];
  for (const raw of list) {
    if (raw.startsWith(`${cookieName}=`)) {
      return raw.split(';')[0] ?? '';
    }
  }
  return '';
}

beforeAll(async () => {
  if (!fs.existsSync(devDbPath)) {
    throw new Error(`Expected migrated SQLite database at ${devDbPath}`);
  }
  fs.copyFileSync(devDbPath, tempDbPath);
  fs.mkdirSync(tempStorageDir, { recursive: true });

  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL = `file:${tempDbPath}`;
  process.env.STORAGE_DIR = tempStorageDir;
  process.env.SESSION_SECRET = 'test-session-secret-minimum-32-chars-0001';
  process.env.PASS_MASTER_KEY = 'test-pass-master-key-minimum-32-chars-0002';

  const prismaMod = await import('../src/db/prisma.js');
  const appMod = await import('../src/app.js');
  const cryptoMod = await import('../src/utils/crypto.js');
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;
  if (!adminPassword) {
    throw new Error('SEED_ADMIN_PASSWORD must be configured for tests.');
  }
  prisma = prismaMod.prisma;
  app = appMod.buildApp();
  hashPassword = cryptoMod.hashPassword;
  await prisma.$connect();

  // Seed initial actors for RBAC tests
  const cse = await prisma.branch.create({ data: { code: 'CSE', name: 'Computer Science' } });
  const ece = await prisma.branch.create({ data: { code: 'ECE', name: 'Electronics' } });
  cseBranchId = cse.id;
  eceBranchId = ece.id;

  await prisma.staffUser.create({
    data: {
      full_name: 'HOD Initial',
      email: 'hod.init@college.edu',
      password_hash: await hashPassword('HodPass!12345'),
      role: 'HOD',
      is_active: true,
    },
  });
  await prisma.staffUser.create({
    data: {
      full_name: 'Watchman Initial',
      email: 'watch.init@college.edu',
      password_hash: await hashPassword('WatchPass!12345'),
      role: 'WATCHMAN',
      is_active: true,
    },
  });

  // Login as seeded Admin
  const adminLogin = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/login',
    remoteAddress: '198.51.100.1',
    payload: {
      email: process.env.SEED_ADMIN_EMAIL ?? 'admin@college.edu',
      password: adminPassword,
    },
  });
  expect(adminLogin.statusCode).toBe(200);
  adminCookie = extractCookie(adminLogin.headers['set-cookie'], 'outpass_staff_session');

  const hodLogin = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/login',
    remoteAddress: '198.51.100.2',
    payload: { email: 'hod.init@college.edu', password: 'HodPass!12345' },
  });
  hodCookie = extractCookie(hodLogin.headers['set-cookie'], 'outpass_staff_session');

  const watchLogin = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/login',
    remoteAddress: '198.51.100.3',
    payload: { email: 'watch.init@college.edu', password: 'WatchPass!12345' },
  });
  watchmanCookie = extractCookie(watchLogin.headers['set-cookie'], 'outpass_staff_session');

  const stuSignup = await app.inject({
    method: 'POST',
    url: '/api/v1/student/auth/signup',
    remoteAddress: '198.51.100.4',
    payload: {
      email: 'meera@college.edu',
      password: 'StudentInit!123',
      full_name: 'Meera Nair',
      father_name: 'Suresh Nair',
      branch_id: cseBranchId,
      academic_year: '3rd Year',
      roll_number: '22CSE042',
    },
  });
  expect(stuSignup.statusCode).toBe(201);
  studentCookie = extractCookie(stuSignup.headers['set-cookie'], 'outpass_student_session');
  studentLoginCode = stuSignup.json().student.login_code;
  studentUserId = stuSignup.json().student.id;
});

afterAll(async () => {
  await app?.close();
  await prisma?.$disconnect();
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe('Phase 5 Admin Backend Modules', () => {
  it('Enforces strict ADMIN RBAC (401 anon/student, 403 HOD/Watchman)', async () => {
    const anon = await app.inject({ method: 'GET', url: '/api/v1/admin/dashboard/summary' });
    expect(anon.statusCode).toBe(401);

    const stu = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/dashboard/summary',
      headers: { cookie: studentCookie },
    });
    expect(stu.statusCode).toBe(401);

    const hod = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/dashboard/summary',
      headers: { cookie: hodCookie },
    });
    expect(hod.statusCode).toBe(403);

    const watch = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/branches',
      headers: { cookie: watchmanCookie },
      payload: { code: 'IT', name: 'Information Tech' },
    });
    expect(watch.statusCode).toBe(403);
  });

  it('Staff CRUD enforces self-deactivation block, last-Admin protection, and staff password reset', async () => {
    const adminMe = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/me',
      headers: { cookie: adminCookie },
    });
    const adminId = adminMe.json().user.id as string;

    // Self-deactivation blocked
    const selfDeactivate = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/staff/${adminId}`,
      headers: { cookie: adminCookie },
      payload: { is_active: false },
    });
    expect(selfDeactivate.statusCode).toBe(409);
    expect(selfDeactivate.json().error.code).toBe('SELF_DEACTIVATION_BLOCKED');

    // Last-Admin role demotion blocked
    const demoteLastAdmin = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/staff/${adminId}`,
      headers: { cookie: adminCookie },
      payload: { role: 'HOD' },
    });
    expect(demoteLastAdmin.statusCode).toBe(409);
    expect(demoteLastAdmin.json().error.code).toBe('LAST_ADMIN_PROTECTED');

    // Create a second HOD and reset their password
    const createHod = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/staff',
      headers: { cookie: adminCookie },
      payload: {
        full_name: 'Dr. Kavita Rao',
        email: 'kavita.hod@college.edu',
        role: 'HOD',
        password: 'InitialHodPass!123',
      },
    });
    expect(createHod.statusCode).toBe(201);
    const kavitaId = createHod.json().user.id as string;

    const resetStaff = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/staff/${kavitaId}/reset-password`,
      headers: { cookie: adminCookie },
      payload: { new_password: 'ResetHodPass!999' },
    });
    expect(resetStaff.statusCode).toBe(200);

    const kavitaLogin = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      remoteAddress: '198.51.100.10',
      payload: { email: 'kavita.hod@college.edu', password: 'ResetHodPass!999' },
    });
    expect(kavitaLogin.statusCode).toBe(200);
  });

  it('Branch CRUD and strict 1:1 Branch-HOD mapping lifecycle (assign, conflict 409, reassign, deactivate)', async () => {
    const createBranch = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/branches',
      headers: { cookie: adminCookie },
      payload: { code: 'it', name: 'Information Technology' },
    });
    expect(createBranch.statusCode).toBe(201);
    expect(createBranch.json().branch.code).toBe('IT');

    const dupBranch = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/branches',
      headers: { cookie: adminCookie },
      payload: { code: 'IT', name: 'Duplicate Branch' },
    });
    expect(dupBranch.statusCode).toBe(409);

    const staffList = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/staff?role=HOD',
      headers: { cookie: adminCookie },
    });
    const hods = staffList.json().items as Array<{ id: string; email: string }>;
    const hod1 = hods.find((h) => h.email === 'hod.init@college.edu')!;
    const hod2 = hods.find((h) => h.email === 'kavita.hod@college.edu')!;

    // Assign hod1 to CSE
    const assign1 = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/branch-hod-mappings',
      headers: { cookie: adminCookie },
      payload: { branch_id: cseBranchId, hod_user_id: hod1.id },
    });
    expect(assign1.statusCode).toBe(201);
    const mapping1Id = assign1.json().mapping.id as string;

    // Attempting to assign hod1 to ECE while active on CSE must return 409
    const conflict = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/branch-hod-mappings',
      headers: { cookie: adminCookie },
      payload: { branch_id: eceBranchId, hod_user_id: hod1.id },
    });
    expect(conflict.statusCode).toBe(409);
    expect(conflict.json().error.code).toBe('HOD_ALREADY_ASSIGNED');

    // Reassign CSE to hod2: deactivates mapping1 and creates active mapping2
    const reassign = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/branch-hod-mappings',
      headers: { cookie: adminCookie },
      payload: { branch_id: cseBranchId, hod_user_id: hod2.id },
    });
    expect(reassign.statusCode).toBe(201);
    const mapping2Id = reassign.json().mapping.id as string;

    const oldRow = await prisma.branchHodMapping.findUniqueOrThrow({ where: { id: mapping1Id } });
    expect(oldRow.is_active).toBe(false);
    expect(oldRow.unassigned_at).not.toBeNull();

    // Deactivate mapping2
    const deactivate = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/branch-hod-mappings/${mapping2Id}/deactivate`,
      headers: { cookie: adminCookie },
    });
    expect(deactivate.statusCode).toBe(200);
    expect(deactivate.json().mapping.is_active).toBe(false);

    const deactivateAgain = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/branch-hod-mappings/${mapping2Id}/deactivate`,
      headers: { cookie: adminCookie },
    });
    expect(deactivateAgain.statusCode).toBe(409);
  });

  it('Admin Student Directory lookup and Admin-assisted student password reset', async () => {
    const searchRes = await app.inject({
      method: 'GET',
      url: `/api/v1/admin/students?search=${encodeURIComponent(studentLoginCode)}`,
      headers: { cookie: adminCookie },
    });
    expect(searchRes.statusCode).toBe(200);
    expect(searchRes.json().items).toHaveLength(1);
    expect(searchRes.json().items[0].profile.full_name).toBe('Meera Nair');

    // Admin resets student's password
    const resetRes = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/students/${studentUserId}/reset-password`,
      headers: { cookie: adminCookie },
      payload: { new_password: 'AdminTempPass!789' },
    });
    expect(resetRes.statusCode).toBe(200);
    expect(resetRes.json().student.login_code).toBe(studentLoginCode);

    // Old student session cookie must be invalidated via token_version++
    const oldSessionCheck = await app.inject({
      method: 'GET',
      url: '/api/v1/student/auth/me',
      headers: { cookie: studentCookie },
    });
    expect(oldSessionCheck.statusCode).toBe(401);

    // Student can log in with login_code + new password
    const stuLogin = await app.inject({
      method: 'POST',
      url: '/api/v1/student/auth/login',
      remoteAddress: '198.51.100.25',
      payload: { login_code: studentLoginCode, password: 'AdminTempPass!789' },
    });
    expect(stuLogin.statusCode).toBe(200);

    // Deactivate student account
    const deact = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/students/${studentUserId}`,
      headers: { cookie: adminCookie },
      payload: { is_active: false },
    });
    expect(deact.statusCode).toBe(200);
    expect(deact.json().student.is_active).toBe(false);
  });

  it('Admin dashboard summary, settings update, oversight lists, and audit logs', async () => {
    const dash = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/dashboard/summary',
      headers: { cookie: adminCookie },
    });
    expect(dash.statusCode).toBe(200);
    expect(dash.json().active_branches_count).toBeGreaterThanOrEqual(3);
    expect(dash.json().counts_by_status.PENDING).toBe(0);

    const patchSettings = await app.inject({
      method: 'PATCH',
      url: '/api/v1/admin/settings',
      headers: { cookie: adminCookie },
      payload: {
        college_name: 'National Institute of Engineering',
        pass_validity_grace_minutes: 45,
      },
    });
    expect(patchSettings.statusCode).toBe(200);
    expect(patchSettings.json().settings.college_name).toBe('National Institute of Engineering');
    expect(patchSettings.json().settings.pass_validity_grace_minutes).toBe('45');

    const audit = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/audit-logs?action=ADMIN_STUDENT_PASSWORD_RESET',
      headers: { cookie: adminCookie },
    });
    expect(audit.statusCode).toBe(200);
    expect(audit.json().items.length).toBeGreaterThanOrEqual(1);
    expect(audit.json().items[0].metadata.login_code).toBe(studentLoginCode);

    const apps = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/applications',
      headers: { cookie: adminCookie },
    });
    expect(apps.statusCode).toBe(200);
    expect(apps.json().items).toEqual([]);

    const gate = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/gate-logs',
      headers: { cookie: adminCookie },
    });
    expect(gate.statusCode).toBe(200);
    expect(gate.json().items).toEqual([]);

    const notifs = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/notifications',
      headers: { cookie: adminCookie },
    });
    expect(notifs.statusCode).toBe(200);
    expect(notifs.json().unread_count).toBe(0);
  });
});
