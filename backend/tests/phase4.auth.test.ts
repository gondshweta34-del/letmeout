import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type { PrismaClient } from '@prisma/client';

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'outpass-phase4-'));
const tempDbPath = path.join(tempDir, 'test.db');
const tempStorageDir = path.join(tempDir, 'storage');
const devDbPath = path.resolve(process.cwd(), 'prisma', 'dev.db');

let app: FastifyInstance;
let prisma: PrismaClient;
let hashPassword: (p: string) => Promise<string>;

let cseBranchId = '';
let unassignedBranchId = '';

// Minimal valid 1x1 PNG binary
const VALID_PNG_BUFFER = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex',
);

function buildMultipartBody(
  fields: Record<string, string>,
  file?: { fieldName: string; fileName: string; contentType: string; content: Buffer },
): { payload: Buffer; headers: Record<string, string> } {
  const boundary = '----OutpassTestBoundary7MA4YWxkTrZu0gW';
  const chunks: Buffer[] = [];

  for (const [key, value] of Object.entries(fields)) {
    chunks.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${key}"\r\n\r\n${value}\r\n`,
        'utf8',
      ),
    );
  }

  if (file) {
    chunks.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${file.fieldName}"; filename="${file.fileName}"\r\nContent-Type: ${file.contentType}\r\n\r\n`,
        'utf8',
      ),
    );
    chunks.push(file.content);
    chunks.push(Buffer.from('\r\n', 'utf8'));
  }

  chunks.push(Buffer.from(`--${boundary}--\r\n`, 'utf8'));

  return {
    payload: Buffer.concat(chunks),
    headers: {
      'content-type': `multipart/form-data; boundary=${boundary}`,
    },
  };
}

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
  prisma = prismaMod.prisma;
  app = appMod.buildApp();
  hashPassword = cryptoMod.hashPassword;
  await prisma.$connect();

  const admin = await prisma.staffUser.findFirstOrThrow({ where: { role: 'ADMIN' } });
  const cse = await prisma.branch.create({
    data: { code: 'CSE', name: 'Computer Science & Engineering', is_active: true },
  });
  const mech = await prisma.branch.create({
    data: { code: 'ME', name: 'Mechanical Engineering', is_active: true },
  });
  const hod = await prisma.staffUser.create({
    data: {
      full_name: 'Dr. A. Sharma',
      email: 'hod.cse@college.edu',
      password_hash: await hashPassword('HodPass!12345'),
      role: 'HOD',
      is_active: true,
    },
  });
  await prisma.staffUser.create({
    data: {
      full_name: 'Gate Officer',
      email: 'watchman@college.edu',
      password_hash: await hashPassword('WatchPass!12345'),
      role: 'WATCHMAN',
      is_active: true,
    },
  });
  await prisma.staffUser.create({
    data: {
      full_name: 'Inactive Staff',
      email: 'inactive@college.edu',
      password_hash: await hashPassword('InactivePass!123'),
      role: 'HOD',
      is_active: false,
    },
  });
  await prisma.branchHodMapping.create({
    data: {
      branch_id: cse.id,
      hod_user_id: hod.id,
      is_active: true,
      assigned_by_id: admin.id,
    },
  });

  cseBranchId = cse.id;
  unassignedBranchId = mech.id;
});

afterAll(async () => {
  await app?.close();
  await prisma?.$disconnect();
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe('Phase 4 Student & Staff Auth, RBAC, Upload & Isolation', () => {
  it('GET /api/v1/student/branches returns active branches with resolved HOD and selectability', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/student/branches' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.branches).toHaveLength(2);

    const cse = body.branches.find((b: { code: string }) => b.code === 'CSE');
    const me = body.branches.find((b: { code: string }) => b.code === 'ME');
    expect(cse.is_selectable).toBe(true);
    expect(cse.resolved_hod.full_name).toBe('Dr. A. Sharma');
    expect(me.is_selectable).toBe(false);
    expect(me.resolved_hod).toBeNull();
  });

  it('Student signup rejects manual student_id field and fake magic-byte image uploads', async () => {
    const badStudentId = await app.inject({
      method: 'POST',
      url: '/api/v1/student/auth/signup',
      remoteAddress: '198.51.100.10',
      payload: {
        email: 'bad1@college.edu',
        password: 'StrongPassword123',
        full_name: 'Test Student',
        father_name: 'Test Parent',
        branch_id: cseBranchId,
        academic_year: '3rd Year',
        student_id: 'MANUAL-999',
      },
    });
    expect(badStudentId.statusCode).toBe(400);

    const fakeJpg = buildMultipartBody(
      {
        email: 'badphoto@college.edu',
        password: 'StrongPassword123',
        full_name: 'Test Student',
        father_name: 'Test Parent',
        branch_id: cseBranchId,
        academic_year: '3rd Year',
      },
      {
        fieldName: 'profile_photo',
        fileName: 'avatar.jpg',
        contentType: 'image/jpeg',
        content: Buffer.from('<html><script>alert(1)</script></html>', 'utf8'),
      },
    );

    const badMedia = await app.inject({
      method: 'POST',
      url: '/api/v1/student/auth/signup',
      remoteAddress: '198.51.100.11',
      headers: fakeJpg.headers,
      payload: fakeJpg.payload,
    });
    expect(badMedia.statusCode).toBe(415);
    expect(badMedia.json().error.code).toBe('UNSUPPORTED_MEDIA_TYPE');
  });

  it('Student signup works without photo, prevents duplicate email/roll, and supports photo upload + streaming', async () => {
    const res1 = await app.inject({
      method: 'POST',
      url: '/api/v1/student/auth/signup',
      remoteAddress: '198.51.100.20',
      payload: {
        email: 'Riya.Verma@college.edu',
        password: 'StrongPassword123',
        full_name: 'Riya Verma',
        father_name: 'Rajesh Verma',
        branch_id: cseBranchId,
        academic_year: '3rd Year',
        roll_number: '22CSE010',
      },
    });
    expect(res1.statusCode).toBe(201);
    const body1 = res1.json();
    expect(body1.student.login_code).toMatch(/^STU-\d{4}-[23456789ABCDEFGHJKMNPQRSTVWXYZ]{6}$/);
    expect(body1.student.email).toBe('riya.verma@college.edu');
    expect(body1.profile.profile_photo_url).toBeNull();
    expect(body1.profile.mobile_number).toBeNull();
    expect(body1.resolved_hod.full_name).toBe('Dr. A. Sharma');

    const cookie1 = extractCookie(res1.headers['set-cookie'], 'outpass_student_session');
    expect(cookie1).toContain('outpass_student_session=');

    // Duplicate email -> 409
    const dupEmail = await app.inject({
      method: 'POST',
      url: '/api/v1/student/auth/signup',
      remoteAddress: '198.51.100.21',
      payload: {
        email: 'riya.verma@college.edu',
        password: 'StrongPassword123',
        full_name: 'Another Person',
        father_name: 'Another Parent',
        branch_id: unassignedBranchId,
        academic_year: '2nd Year',
      },
    });
    expect(dupEmail.statusCode).toBe(409);
    expect(dupEmail.json().error.code).toBe('DUPLICATE_EMAIL');

    // Duplicate roll in same branch + year -> 409
    const dupRoll = await app.inject({
      method: 'POST',
      url: '/api/v1/student/auth/signup',
      remoteAddress: '198.51.100.22',
      payload: {
        email: 'other@college.edu',
        password: 'StrongPassword123',
        full_name: 'Other Person',
        father_name: 'Other Parent',
        branch_id: cseBranchId,
        academic_year: '3rd Year',
        roll_number: '22cse010',
      },
    });
    expect(dupRoll.statusCode).toBe(409);
    expect(dupRoll.json().error.code).toBe('DUPLICATE_ROLL_NUMBER');

    // Valid signup WITH PNG profile photo
    const withPhoto = buildMultipartBody(
      {
        email: 'arjun@college.edu',
        password: 'StrongPassword123',
        full_name: 'Arjun Mehta',
        father_name: 'Suresh Mehta',
        branch_id: cseBranchId,
        academic_year: '2nd Year',
      },
      {
        fieldName: 'profile_photo',
        fileName: 'me.png',
        contentType: 'image/png',
        content: VALID_PNG_BUFFER,
      },
    );

    const res2 = await app.inject({
      method: 'POST',
      url: '/api/v1/student/auth/signup',
      remoteAddress: '198.51.100.23',
      headers: withPhoto.headers,
      payload: withPhoto.payload,
    });
    expect(res2.statusCode).toBe(201);
    const body2 = res2.json();
    expect(body2.profile.profile_photo_url).toBe('/api/v1/student/profile/photo');
    const cookie2 = extractCookie(res2.headers['set-cookie'], 'outpass_student_session');

    // Stream photo back cleanly
    const photoRes = await app.inject({
      method: 'GET',
      url: '/api/v1/student/profile/photo',
      headers: { cookie: cookie2 },
    });
    expect(photoRes.statusCode).toBe(200);
    expect(photoRes.headers['content-type']).toBe('image/png');
    expect(photoRes.headers['x-content-type-options']).toBe('nosniff');
    expect(photoRes.rawPayload.equals(VALID_PNG_BUFFER)).toBe(true);
  });

  it('Enforces signup rate limiting (5 / 15 min / IP)', async () => {
    const ip = '198.51.100.99';
    for (let i = 0; i < 5; i += 1) {
      const r = await app.inject({
        method: 'POST',
        url: '/api/v1/student/auth/signup',
        remoteAddress: ip,
        payload: {
          email: `ratelimit${i}@college.edu`,
          password: 'StrongPassword123',
          full_name: `Student ${i}`,
          father_name: `Parent ${i}`,
          branch_id: cseBranchId,
          academic_year: '1st Year',
        },
      });
      expect(r.statusCode).toBe(201);
    }

    const blocked = await app.inject({
      method: 'POST',
      url: '/api/v1/student/auth/signup',
      remoteAddress: ip,
      payload: {
        email: 'ratelimit6@college.edu',
        password: 'StrongPassword123',
        full_name: 'Student 6',
        father_name: 'Parent 6',
        branch_id: cseBranchId,
        academic_year: '1st Year',
      },
    });
    expect(blocked.statusCode).toBe(429);
    expect(blocked.json().error.code).toBe('RATE_LIMIT_EXCEEDED');
  });

  it('Student login, generic 401s, rate limit, change-password token_version invalidation, and logout', async () => {
    const signup = await app.inject({
      method: 'POST',
      url: '/api/v1/student/auth/signup',
      remoteAddress: '198.51.100.50',
      payload: {
        email: 'loginflow@college.edu',
        password: 'InitialPass!123',
        full_name: 'Login Tester',
        father_name: 'Tester Parent',
        branch_id: cseBranchId,
        academic_year: '4th Year',
      },
    });
    const loginCode = signup.json().student.login_code as string;

    // Wrong password vs unknown code return identical generic 401 message
    const wrongPass = await app.inject({
      method: 'POST',
      url: '/api/v1/student/auth/login',
      remoteAddress: '198.51.100.51',
      payload: { login_code: loginCode, password: 'WrongPassword!' },
    });
    const unknownCode = await app.inject({
      method: 'POST',
      url: '/api/v1/student/auth/login',
      remoteAddress: '198.51.100.52',
      payload: { login_code: 'STU-2026-ZZZZZZ', password: 'WrongPassword!' },
    });
    expect(wrongPass.statusCode).toBe(401);
    expect(unknownCode.statusCode).toBe(401);
    expect(wrongPass.json().error.message).toBe('Invalid Student Login ID or credentials.');
    expect(unknownCode.json().error.message).toBe(wrongPass.json().error.message);

    // 5 failed attempts from same IP + loginCode -> 6th returns 429
    for (let i = 0; i < 5; i += 1) {
      const fail = await app.inject({
        method: 'POST',
        url: '/api/v1/student/auth/login',
        remoteAddress: '198.51.100.55',
        payload: { login_code: loginCode, password: 'WrongPassword!' },
      });
      expect(fail.statusCode).toBe(401);
    }
    const locked = await app.inject({
      method: 'POST',
      url: '/api/v1/student/auth/login',
      remoteAddress: '198.51.100.55',
      payload: { login_code: loginCode, password: 'InitialPass!123' },
    });
    expect(locked.statusCode).toBe(429);

    // Valid login from clean IP (case-insensitive login_code)
    const loginOk = await app.inject({
      method: 'POST',
      url: '/api/v1/student/auth/login',
      remoteAddress: '198.51.100.56',
      payload: { login_code: loginCode.toLowerCase(), password: 'InitialPass!123' },
    });
    expect(loginOk.statusCode).toBe(200);
    const oldCookie = extractCookie(loginOk.headers['set-cookie'], 'outpass_student_session');

    // Change password invalidates old cookie via token_version++
    const chg = await app.inject({
      method: 'POST',
      url: '/api/v1/student/auth/change-password',
      headers: { cookie: oldCookie },
      payload: { current_password: 'InitialPass!123', new_password: 'UpdatedPass!456' },
    });
    expect(chg.statusCode).toBe(200);
    const newCookie = extractCookie(chg.headers['set-cookie'], 'outpass_student_session');

    const oldMe = await app.inject({
      method: 'GET',
      url: '/api/v1/student/auth/me',
      headers: { cookie: oldCookie },
    });
    expect(oldMe.statusCode).toBe(401);

    const newMe = await app.inject({
      method: 'GET',
      url: '/api/v1/student/auth/me',
      headers: { cookie: newCookie },
    });
    expect(newMe.statusCode).toBe(200);
    expect(newMe.json().student.login_code).toBe(loginCode);

    // Cross-domain isolation: student cookie rejected on staff /api/v1/auth/me
    const crossToStaff = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/me',
      headers: { cookie: newCookie },
    });
    expect(crossToStaff.statusCode).toBe(401);

    // Logout clears cookie
    const logout = await app.inject({
      method: 'POST',
      url: '/api/v1/student/auth/logout',
      headers: { cookie: newCookie },
    });
    expect(logout.statusCode).toBe(200);
  });

  it('Staff login, HOD assigned_branch, inactive generic 401, change-password, and cross-domain isolation', async () => {
    // Inactive staff gets generic 401
    const inactiveRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      remoteAddress: '198.51.100.70',
      payload: { email: 'inactive@college.edu', password: 'InactivePass!123' },
    });
    expect(inactiveRes.statusCode).toBe(401);
    expect(inactiveRes.json().error.message).toBe('Invalid email or password.');

    // Valid HOD login
    const hodLogin = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      remoteAddress: '198.51.100.71',
      payload: { email: 'hod.cse@college.edu', password: 'HodPass!12345' },
    });
    expect(hodLogin.statusCode).toBe(200);
    expect(hodLogin.json().user.role).toBe('HOD');
    expect(hodLogin.json().user.assigned_branch.code).toBe('CSE');
    const hodCookie = extractCookie(hodLogin.headers['set-cookie'], 'outpass_staff_session');

    // Staff /me
    const meRes = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/me',
      headers: { cookie: hodCookie },
    });
    expect(meRes.statusCode).toBe(200);
    expect(meRes.json().user.assigned_branch.code).toBe('CSE');

    // Cross-domain isolation: staff cookie rejected on /api/v1/student/auth/me
    const crossToStudent = await app.inject({
      method: 'GET',
      url: '/api/v1/student/auth/me',
      headers: { cookie: hodCookie },
    });
    expect(crossToStudent.statusCode).toBe(401);

    // Change staff password -> old cookie rejected
    const chgStaff = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/change-password',
      headers: { cookie: hodCookie },
      payload: { current_password: 'HodPass!12345', new_password: 'HodNewPass!67890' },
    });
    expect(chgStaff.statusCode).toBe(200);
    const newHodCookie = extractCookie(chgStaff.headers['set-cookie'], 'outpass_staff_session');

    const oldStaffMe = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/me',
      headers: { cookie: hodCookie },
    });
    expect(oldStaffMe.statusCode).toBe(401);

    const newStaffMe = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/me',
      headers: { cookie: newHodCookie },
    });
    expect(newStaffMe.statusCode).toBe(200);

    // Logout
    const logoutRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/logout',
      headers: { cookie: newHodCookie },
    });
    expect(logoutRes.statusCode).toBe(200);
  });
});
