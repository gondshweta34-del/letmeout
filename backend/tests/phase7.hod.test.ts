import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type { PrismaClient } from '@prisma/client';

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'outpass-phase7-'));
const tempDbPath = path.join(tempDir, 'test.db');
const tempStorageDir = path.join(tempDir, 'storage');
const devDbPath = path.resolve(process.cwd(), 'prisma', 'dev.db');

let app: FastifyInstance;
let prisma: PrismaClient;
let hashPassword: (p: string) => Promise<string>;
let deriveQrToken: (passId: string, tokenSalt: string) => string;
let hashQrToken: (qrToken: string) => string;

let adminCookie = '';
let cseHodCookie = '';
let unassignedHodCookie = '';
let watchmanCookie = '';
let cseStudentCookie = '';
let cseStudentId = '';
let eceStudentCookie = '';
let cseBranchId = '';
let eceBranchId = '';

const PNG_AVATAR = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex',
);
const MINIMAL_PDF = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n', 'utf8');

function buildMultipartBody(
  fields: Record<string, string>,
  file?: { fieldName: string; fileName: string; contentType: string; content: Buffer },
): { payload: Buffer; headers: Record<string, string> } {
  const boundary = '----OutpassPhase7Boundary3MA4YWxkTrZu0gW';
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
    headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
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
  const qrMod = await import('../src/services/qrPassService.js');
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;
  if (!adminPassword) {
    throw new Error('SEED_ADMIN_PASSWORD must be configured for tests.');
  }
  prisma = prismaMod.prisma;
  app = appMod.buildApp();
  hashPassword = cryptoMod.hashPassword;
  deriveQrToken = qrMod.deriveQrToken;
  hashQrToken = qrMod.hashQrToken;
  await prisma.$connect();

  const admin = await prisma.staffUser.findFirstOrThrow({ where: { role: 'ADMIN' } });
  const cse = await prisma.branch.create({ data: { code: 'CSE', name: 'Computer Science' } });
  const ece = await prisma.branch.create({ data: { code: 'ECE', name: 'Electronics' } });
  cseBranchId = cse.id;
  eceBranchId = ece.id;

  const cseHod = await prisma.staffUser.create({
    data: {
      full_name: 'Dr. CSE HOD',
      email: 'hod.cse@college.edu',
      password_hash: await hashPassword('HodPass!12345'),
      role: 'HOD',
      is_active: true,
    },
  });
  const eceHod = await prisma.staffUser.create({
    data: {
      full_name: 'Dr. ECE HOD',
      email: 'hod.ece@college.edu',
      password_hash: await hashPassword('HodPass!12345'),
      role: 'HOD',
      is_active: true,
    },
  });
  await prisma.staffUser.create({
    data: {
      full_name: 'Unassigned HOD',
      email: 'hod.none@college.edu',
      password_hash: await hashPassword('HodPass!12345'),
      role: 'HOD',
      is_active: true,
    },
  });
  await prisma.staffUser.create({
    data: {
      full_name: 'Gate Officer',
      email: 'watch@college.edu',
      password_hash: await hashPassword('WatchPass!12345'),
      role: 'WATCHMAN',
      is_active: true,
    },
  });

  await prisma.branchHodMapping.create({
    data: { branch_id: cseBranchId, hod_user_id: cseHod.id, is_active: true, assigned_by_id: admin.id },
  });
  await prisma.branchHodMapping.create({
    data: { branch_id: eceBranchId, hod_user_id: eceHod.id, is_active: true, assigned_by_id: admin.id },
  });

  const adminLogin = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/login',
    remoteAddress: '198.51.100.1',
    payload: {
      email: process.env.SEED_ADMIN_EMAIL ?? 'admin@college.edu',
      password: adminPassword,
    },
  });
  adminCookie = extractCookie(adminLogin.headers['set-cookie'], 'outpass_staff_session');

  const cseHodLogin = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/login',
    remoteAddress: '198.51.100.2',
    payload: { email: 'hod.cse@college.edu', password: 'HodPass!12345' },
  });
  cseHodCookie = extractCookie(cseHodLogin.headers['set-cookie'], 'outpass_staff_session');

  const noneHodLogin = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/login',
    remoteAddress: '198.51.100.3',
    payload: { email: 'hod.none@college.edu', password: 'HodPass!12345' },
  });
  unassignedHodCookie = extractCookie(noneHodLogin.headers['set-cookie'], 'outpass_staff_session');

  const watchLogin = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/login',
    remoteAddress: '198.51.100.4',
    payload: { email: 'watch@college.edu', password: 'WatchPass!12345' },
  });
  watchmanCookie = extractCookie(watchLogin.headers['set-cookie'], 'outpass_staff_session');

  const cseStuPayload = buildMultipartBody(
    {
      email: 'cse.stu@college.edu',
      password: 'StudentPass!123',
      full_name: 'Karan Verma',
      father_name: 'Vikram Verma',
      branch_id: cseBranchId,
      academic_year: '3rd Year',
      roll_number: '22CSE007',
    },
    { fieldName: 'profile_photo', fileName: 'avatar.png', contentType: 'image/png', content: PNG_AVATAR },
  );
  const cseStu = await app.inject({
    method: 'POST',
    url: '/api/v1/student/auth/signup',
    remoteAddress: '198.51.100.5',
    headers: cseStuPayload.headers,
    payload: cseStuPayload.payload,
  });
  expect(cseStu.statusCode).toBe(201);
  cseStudentCookie = extractCookie(cseStu.headers['set-cookie'], 'outpass_student_session');
  cseStudentId = cseStu.json().student.id;

  const eceStuPayload = buildMultipartBody(
    {
      email: 'ece.stu@college.edu',
      password: 'StudentPass!123',
      full_name: 'Divya Joshi',
      father_name: 'Anil Joshi',
      branch_id: eceBranchId,
      academic_year: '2nd Year',
    },
    { fieldName: 'profile_photo', fileName: 'avatar.png', contentType: 'image/png', content: PNG_AVATAR },
  );
  const eceStu = await app.inject({
    method: 'POST',
    url: '/api/v1/student/auth/signup',
    remoteAddress: '198.51.100.6',
    headers: eceStuPayload.headers,
    payload: eceStuPayload.payload,
  });
  expect(eceStu.statusCode).toBe(201);
  eceStudentCookie = extractCookie(eceStu.headers['set-cookie'], 'outpass_student_session');
});

afterAll(async () => {
  await app?.close();
  await prisma?.$disconnect();
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe('Phase 7 HOD Branch-Isolated Review & QR Pass Generation', () => {
  it('Enforces HOD-only RBAC (401/403) and blocks unassigned HOD with 403 HOD_NO_ACTIVE_BRANCH', async () => {
    const anon = await app.inject({ method: 'GET', url: '/api/v1/hod/dashboard/summary' });
    expect(anon.statusCode).toBe(401);

    const stu = await app.inject({
      method: 'GET',
      url: '/api/v1/hod/dashboard/summary',
      headers: { cookie: cseStudentCookie },
    });
    expect(stu.statusCode).toBe(401);

    const watch = await app.inject({
      method: 'GET',
      url: '/api/v1/hod/applications',
      headers: { cookie: watchmanCookie },
    });
    expect(watch.statusCode).toBe(403);

    const admin = await app.inject({
      method: 'GET',
      url: '/api/v1/hod/applications',
      headers: { cookie: adminCookie },
    });
    expect(admin.statusCode).toBe(403);

    const noBranch = await app.inject({
      method: 'GET',
      url: '/api/v1/hod/dashboard/summary',
      headers: { cookie: unassignedHodCookie },
    });
    expect(noBranch.statusCode).toBe(403);
    expect(noBranch.json().error.code).toBe('HOD_NO_ACTIVE_BRANCH');
  });

  it('Enforces strict cross-branch isolation (403 CROSS_BRANCH_ACCESS_DENIED + audit log)', async () => {
    // ECE student submits an application
    const eceSub = await app.inject({
      method: 'POST',
      url: '/api/v1/student/applications',
      headers: { cookie: eceStudentCookie },
      payload: {
        outpass_type: 'TEMPORARY',
        departure_at: '2026-12-10T10:00:00+05:30',
        expected_return_at: '2026-12-10T14:00:00+05:30',
        reason: 'Dental appointment nearby',
      },
    });
    expect(eceSub.statusCode).toBe(201);
    const eceAppId = eceSub.json().application.id as string;

    // CSE HOD cannot see it in list
    const cseList = await app.inject({
      method: 'GET',
      url: '/api/v1/hod/applications',
      headers: { cookie: cseHodCookie },
    });
    expect(cseList.statusCode).toBe(200);
    expect(cseList.json().items.some((i: { id: string }) => i.id === eceAppId)).toBe(false);

    // CSE HOD gets 403 CROSS_BRANCH_ACCESS_DENIED on detail, photo, approve, and reject
    const crossDetail = await app.inject({
      method: 'GET',
      url: `/api/v1/hod/applications/${eceAppId}`,
      headers: { cookie: cseHodCookie },
    });
    expect(crossDetail.statusCode).toBe(403);
    expect(crossDetail.json().error.code).toBe('CROSS_BRANCH_ACCESS_DENIED');

    const crossPhoto = await app.inject({
      method: 'GET',
      url: `/api/v1/hod/applications/${eceAppId}/snapshot-photo`,
      headers: { cookie: cseHodCookie },
    });
    expect(crossPhoto.statusCode).toBe(403);

    const crossApprove = await app.inject({
      method: 'POST',
      url: `/api/v1/hod/applications/${eceAppId}/approve`,
      headers: { cookie: cseHodCookie },
      payload: {},
    });
    expect(crossApprove.statusCode).toBe(403);

    const crossReject = await app.inject({
      method: 'POST',
      url: `/api/v1/hod/applications/${eceAppId}/reject`,
      headers: { cookie: cseHodCookie },
      payload: { rejection_reason: 'Not in branch' },
    });
    expect(crossReject.statusCode).toBe(403);

    const deniedLogs = await prisma.auditLog.count({
      where: { action: 'CROSS_BRANCH_ACCESS_DENIED', entity_id: eceAppId },
    });
    expect(deniedLogs).toBe(4);
  });

  it('Enforces mandatory rejection_reason (>=5 chars), creates zero qr_passes on reject, and atomically creates qr_passes on approve', async () => {
    // CSE student submits 2 applications (one with PDF attachment)
    const app1Multipart = buildMultipartBody(
      {
        outpass_type: 'TEMPORARY',
        departure_at: '2026-12-10T10:30:00+05:30',
        expected_return_at: '2026-12-10T15:30:00+05:30',
        destination: 'City Bank',
        reason: 'Passport KYC verification',
      },
      { fieldName: 'attachment', fileName: 'kyc.pdf', contentType: 'application/pdf', content: MINIMAL_PDF },
    );
    const sub1 = await app.inject({
      method: 'POST',
      url: '/api/v1/student/applications',
      headers: { cookie: cseStudentCookie, ...app1Multipart.headers },
      payload: app1Multipart.payload,
    });
    expect(sub1.statusCode).toBe(201);
    const app1Id = sub1.json().application.id as string;

    const sub2 = await app.inject({
      method: 'POST',
      url: '/api/v1/student/applications',
      headers: { cookie: cseStudentCookie },
      payload: {
        outpass_type: 'FULL_DAY',
        departure_at: '2026-12-11T09:00:00+05:30',
        expected_return_at: '2026-12-12T17:00:00+05:30',
        reason: 'Attending hackathon outstation',
      },
    });
    expect(sub2.statusCode).toBe(201);
    const app2Id = sub2.json().application.id as string;

    // HOD views pending list + snapshot photo + attachment
    const pendingRes = await app.inject({
      method: 'GET',
      url: '/api/v1/hod/applications?status=PENDING',
      headers: { cookie: cseHodCookie },
    });
    expect(pendingRes.statusCode).toBe(200);
    expect(pendingRes.json().items).toHaveLength(2);
    const firstCard = pendingRes.json().items[0];
    expect(firstCard.snapshot_student_name).toBe('Karan Verma');
    expect(firstCard.snapshot_father_name).toBe('Vikram Verma');
    expect(firstCard.snapshot_roll_number).toBe('22CSE007');
    expect(firstCard.snapshot_profile_photo_url).toBe(`/api/v1/hod/applications/${app1Id}/snapshot-photo`);

    const photoRes = await app.inject({
      method: 'GET',
      url: firstCard.snapshot_profile_photo_url,
      headers: { cookie: cseHodCookie },
    });
    expect(photoRes.statusCode).toBe(200);
    expect(photoRes.rawPayload.equals(PNG_AVATAR)).toBe(true);

    const attRes = await app.inject({
      method: 'GET',
      url: firstCard.attachments[0].download_url,
      headers: { cookie: cseHodCookie },
    });
    expect(attRes.statusCode).toBe(200);
    expect(attRes.rawPayload.equals(MINIMAL_PDF)).toBe(true);

    // Reject with blank or too-short reason -> 400
    const badRejectEmpty = await app.inject({
      method: 'POST',
      url: `/api/v1/hod/applications/${app2Id}/reject`,
      headers: { cookie: cseHodCookie },
      payload: { rejection_reason: '   ' },
    });
    expect(badRejectEmpty.statusCode).toBe(400);

    const badRejectShort = await app.inject({
      method: 'POST',
      url: `/api/v1/hod/applications/${app2Id}/reject`,
      headers: { cookie: cseHodCookie },
      payload: { rejection_reason: 'No' },
    });
    expect(badRejectShort.statusCode).toBe(400);

    // Valid Reject on app2 -> 200 and ZERO qr_passes created
    const rejectOk = await app.inject({
      method: 'POST',
      url: `/api/v1/hod/applications/${app2Id}/reject`,
      headers: { cookie: cseHodCookie },
      payload: { rejection_reason: 'Lab exam scheduled on December 11.' },
    });
    expect(rejectOk.statusCode).toBe(200);
    expect(rejectOk.json().application.status).toBe('REJECTED');

    const rejectedPassCount = await prisma.qrPass.count({ where: { application_id: app2Id } });
    expect(rejectedPassCount).toBe(0);

    // Concurrent double-approve on app1 -> one 200 and one 409
    const [a1, a2] = await Promise.all([
      app.inject({
        method: 'POST',
        url: `/api/v1/hod/applications/${app1Id}/approve`,
        headers: { cookie: cseHodCookie },
        payload: { remarks: 'Verified parent call' },
      }),
      app.inject({
        method: 'POST',
        url: `/api/v1/hod/applications/${app1Id}/approve`,
        headers: { cookie: cseHodCookie },
        payload: { remarks: 'Duplicate tap' },
      }),
    ]);
    const statuses = [a1.statusCode, a2.statusCode].sort();
    expect(statuses).toEqual([200, 409]);

    const approvedResp = a1.statusCode === 200 ? a1.json() : a2.json();
    expect(approvedResp.application.status).toBe('APPROVED');
    expect(approvedResp.qr_pass.pass_code).toMatch(/^PASS-[A-Z0-9]{4}-[A-Z0-9]{4}$/);

    // Verify stored token_hash matches HMAC-SHA256 derivation
    const qrRow = await prisma.qrPass.findUniqueOrThrow({ where: { application_id: app1Id } });
    const derivedToken = deriveQrToken(qrRow.id, qrRow.token_salt);
    expect(derivedToken.startsWith('OP1.')).toBe(true);
    expect(qrRow.token_hash).toBe(hashQrToken(derivedToken));

    // Attempting to reject already-APPROVED app1 -> 409
    const rejectAfterApprove = await app.inject({
      method: 'POST',
      url: `/api/v1/hod/applications/${app1Id}/reject`,
      headers: { cookie: cseHodCookie },
      payload: { rejection_reason: 'Attempting late rejection' },
    });
    expect(rejectAfterApprove.statusCode).toBe(409);

    // Student received approval & rejection IN_APP notifications
    const stuNotifs = await prisma.notification.count({
      where: { recipient_student_id: cseStudentId },
    });
    expect(stuNotifs).toBe(2);
  });

  it('HOD dashboard summary, gate activity, and notifications work scoped to branch & HOD', async () => {
    const dash = await app.inject({
      method: 'GET',
      url: '/api/v1/hod/dashboard/summary',
      headers: { cookie: cseHodCookie },
    });
    expect(dash.statusCode).toBe(200);
    expect(dash.json().assigned_branch.code).toBe('CSE');
    expect(dash.json().counts_by_status.APPROVED).toBe(1);
    expect(dash.json().counts_by_status.REJECTED).toBe(1);

    const gate = await app.inject({
      method: 'GET',
      url: '/api/v1/hod/gate-activity',
      headers: { cookie: cseHodCookie },
    });
    expect(gate.statusCode).toBe(200);
    expect(gate.json().items).toEqual([]);

    const notifs = await app.inject({
      method: 'GET',
      url: '/api/v1/hod/notifications',
      headers: { cookie: cseHodCookie },
    });
    expect(notifs.statusCode).toBe(200);
    expect(notifs.json().unread_count).toBe(2);

    const readAll = await app.inject({
      method: 'POST',
      url: '/api/v1/hod/notifications/read-all',
      headers: { cookie: cseHodCookie },
    });
    expect(readAll.statusCode).toBe(200);
    expect(readAll.json().updated_count).toBe(2);
  });
});
