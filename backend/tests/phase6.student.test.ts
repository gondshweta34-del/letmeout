import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type { PrismaClient } from '@prisma/client';

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'outpass-phase6-'));
const tempDbPath = path.join(tempDir, 'test.db');
const tempStorageDir = path.join(tempDir, 'storage');
const devDbPath = path.resolve(process.cwd(), 'prisma', 'dev.db');

let app: FastifyInstance;
let prisma: PrismaClient;
let hashPassword: (p: string) => Promise<string>;

let cseBranchId = '';
let unassignedBranchId = '';
let hodUserId = '';
let studentACookie = '';
let studentAId = '';
let studentBCookie = '';

// 1x1 PNG #1 (reddish/original) and 1x1 PNG #2 (different valid PNG for replacement test)
const PNG_V1 = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex',
);
const PNG_V2 = Buffer.from(
  '89504e470d0a1a0a0000000d4948445200000001000000010802000000907753de0000000c4944415408d763f8cfc000000301010018dd8db00000000049454e44ae426082',
  'hex',
);
const MINIMAL_PDF = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n', 'utf8');

function buildMultipartBody(
  fields: Record<string, string>,
  file?: { fieldName: string; fileName: string; contentType: string; content: Buffer },
): { payload: Buffer; headers: Record<string, string> } {
  const boundary = '----OutpassPhase6Boundary9MA4YWxkTrZu0gW';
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
  const cse = await prisma.branch.create({ data: { code: 'CSE', name: 'Computer Science' } });
  const civil = await prisma.branch.create({ data: { code: 'CE', name: 'Civil Engineering' } });
  cseBranchId = cse.id;
  unassignedBranchId = civil.id;

  const hod = await prisma.staffUser.create({
    data: {
      full_name: 'Dr. Priya Menon',
      email: 'priya.hod@college.edu',
      password_hash: await hashPassword('HodPass!12345'),
      role: 'HOD',
      is_active: true,
    },
  });
  hodUserId = hod.id;

  await prisma.branchHodMapping.create({
    data: {
      branch_id: cseBranchId,
      hod_user_id: hodUserId,
      is_active: true,
      assigned_by_id: admin.id,
    },
  });

  // Student A without initial photo
  const signupA = await app.inject({
    method: 'POST',
    url: '/api/v1/student/auth/signup',
    remoteAddress: '198.51.100.11',
    payload: {
      email: 'studenta@college.edu',
      password: 'StudentAPass!123',
      full_name: 'Aarav Kulkarni',
      father_name: 'Mahesh Kulkarni',
      branch_id: cseBranchId,
      academic_year: '3rd Year',
      roll_number: '22CSE101',
      mobile_number: '9876543210',
    },
  });
  expect(signupA.statusCode).toBe(201);
  studentACookie = extractCookie(signupA.headers['set-cookie'], 'outpass_student_session');
  studentAId = signupA.json().student.id;

  // Student B in unassigned branch (Civil)
  const signupB = await app.inject({
    method: 'POST',
    url: '/api/v1/student/auth/signup',
    remoteAddress: '198.51.100.12',
    payload: {
      email: 'studentb@college.edu',
      password: 'StudentBPass!123',
      full_name: 'Sneha Patel',
      father_name: 'Kiran Patel',
      branch_id: unassignedBranchId,
      academic_year: '2nd Year',
    },
  });
  expect(signupB.statusCode).toBe(201);
  studentBCookie = extractCookie(signupB.headers['set-cookie'], 'outpass_student_session');
});

afterAll(async () => {
  await app?.close();
  await prisma?.$disconnect();
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe('Phase 6 Student Profile, Applications, Snapshots & Isolation', () => {
  it('Requires profile photo before outpass submission (422 PROFILE_PHOTO_REQUIRED) and active HOD (422 BRANCH_HOD_UNASSIGNED)', async () => {
    const noPhotoRes = await app.inject({
      method: 'POST',
      url: '/api/v1/student/applications',
      headers: { cookie: studentACookie },
      payload: {
        outpass_type: 'TEMPORARY',
        departure_at: '2026-12-10T10:00:00+05:30',
        expected_return_at: '2026-12-10T15:00:00+05:30',
        reason: 'Bank passbook update',
      },
    });
    expect(noPhotoRes.statusCode).toBe(422);
    expect(noPhotoRes.json().error.code).toBe('PROFILE_PHOTO_REQUIRED');

    // Upload photo for Student B, then test BRANCH_HOD_UNASSIGNED
    const photoB = buildMultipartBody(
      {},
      { fieldName: 'photo', fileName: 'b.png', contentType: 'image/png', content: PNG_V1 },
    );
    const upB = await app.inject({
      method: 'POST',
      url: '/api/v1/student/profile/photo',
      headers: { cookie: studentBCookie, ...photoB.headers },
      payload: photoB.payload,
    });
    expect(upB.statusCode).toBe(200);

    const noHodRes = await app.inject({
      method: 'POST',
      url: '/api/v1/student/applications',
      headers: { cookie: studentBCookie },
      payload: {
        outpass_type: 'FULL_DAY',
        departure_at: '2026-12-10T09:00:00+05:30',
        expected_return_at: '2026-12-11T18:00:00+05:30',
        reason: 'Family function out of town',
      },
    });
    expect(noHodRes.statusCode).toBe(422);
    expect(noHodRes.json().error.code).toBe('BRANCH_HOD_UNASSIGNED');
  });

  it('Rejects client-supplied assigned_hod_id / student_id and validates TEMPORARY vs FULL_DAY rules & magic-byte attachments', async () => {
    // Upload PNG_V1 for Student A
    const photoA = buildMultipartBody(
      {},
      { fieldName: 'photo', fileName: 'a.png', contentType: 'image/png', content: PNG_V1 },
    );
    const upA = await app.inject({
      method: 'POST',
      url: '/api/v1/student/profile/photo',
      headers: { cookie: studentACookie, ...photoA.headers },
      payload: photoA.payload,
    });
    expect(upA.statusCode).toBe(200);

    // Reject client-supplied assigned_hod_id
    const overrideRes = await app.inject({
      method: 'POST',
      url: '/api/v1/student/applications',
      headers: { cookie: studentACookie },
      payload: {
        outpass_type: 'TEMPORARY',
        departure_at: '2026-12-10T10:00:00+05:30',
        expected_return_at: '2026-12-10T14:00:00+05:30',
        reason: 'Trying to override HOD',
        assigned_hod_id: hodUserId,
      },
    });
    expect(overrideRes.statusCode).toBe(400);

    // Reject TEMPORARY outpass returning after college hours (18:00 > 17:00 IST)
    const lateTemp = await app.inject({
      method: 'POST',
      url: '/api/v1/student/applications',
      headers: { cookie: studentACookie },
      payload: {
        outpass_type: 'TEMPORARY',
        departure_at: '2026-12-10T11:00:00+05:30',
        expected_return_at: '2026-12-10T18:30:00+05:30',
        reason: 'Evening medical checkup',
      },
    });
    expect(lateTemp.statusCode).toBe(422);
    expect(lateTemp.json().error.code).toBe('TEMPORARY_OUTPASS_WINDOW_INVALID');

    // Reject fake PDF attachment containing HTML (magic-byte check -> 415)
    const fakePdf = buildMultipartBody(
      {
        outpass_type: 'FULL_DAY',
        departure_at: '2026-12-11T09:00:00+05:30',
        expected_return_at: '2026-12-12T17:00:00+05:30',
        reason: 'Overnight family travel',
      },
      {
        fieldName: 'attachment',
        fileName: 'letter.pdf',
        contentType: 'application/pdf',
        content: Buffer.from('<html>not a pdf</html>', 'utf8'),
      },
    );
    const badAttRes = await app.inject({
      method: 'POST',
      url: '/api/v1/student/applications',
      headers: { cookie: studentACookie, ...fakePdf.headers },
      payload: fakePdf.payload,
    });
    expect(badAttRes.statusCode).toBe(415);

    // Valid TEMPORARY outpass
    const validTemp = await app.inject({
      method: 'POST',
      url: '/api/v1/student/applications',
      headers: { cookie: studentACookie },
      payload: {
        outpass_type: 'TEMPORARY',
        departure_at: '2026-12-10T10:30:00+05:30',
        expected_return_at: '2026-12-10T15:30:00+05:30',
        destination: 'State Bank Branch',
        reason: 'Submit scholarship verification form',
      },
    });
    expect(validTemp.statusCode).toBe(201);
    expect(validTemp.json().application.status).toBe('PENDING');
    expect(validTemp.json().application.assigned_hod.full_name).toBe('Dr. Priya Menon');

    // Valid FULL_DAY overnight outpass WITH real PDF attachment
    const validFull = buildMultipartBody(
      {
        outpass_type: 'FULL_DAY',
        departure_at: '2026-12-15T08:00:00+05:30',
        expected_return_at: '2026-12-16T18:00:00+05:30',
        destination: 'Pune',
        reason: 'Attending sister wedding',
      },
      {
        fieldName: 'attachment',
        fileName: 'parent_letter.pdf',
        contentType: 'application/pdf',
        content: MINIMAL_PDF,
      },
    );
    const fullRes = await app.inject({
      method: 'POST',
      url: '/api/v1/student/applications',
      headers: { cookie: studentACookie, ...validFull.headers },
      payload: validFull.payload,
    });
    expect(fullRes.statusCode).toBe(201);
    expect(fullRes.json().application.has_attachment).toBe(true);

    // Verify HOD received IN_APP notifications
    const hodNotifs = await prisma.notification.count({
      where: { recipient_staff_id: hodUserId },
    });
    expect(hodNotifs).toBe(2);
  });

  it('Preserves immutable application snapshots (text + photo) when student edits profile & replaces photo, and enforces cross-student isolation', async () => {
    const listRes = await app.inject({
      method: 'GET',
      url: '/api/v1/student/applications',
      headers: { cookie: studentACookie },
    });
    expect(listRes.statusCode).toBe(200);
    expect(listRes.json().items).toHaveLength(2);
    const fullDayApp = listRes.json().items.find(
      (i: { outpass_type: string }) => i.outpass_type === 'FULL_DAY',
    );
    const appId = fullDayApp.id as string;

    // Student A updates profile text AND replaces profile photo with PNG_V2
    const editRes = await app.inject({
      method: 'PATCH',
      url: '/api/v1/student/profile',
      headers: { cookie: studentACookie },
      payload: {
        full_name: 'Aarav K. Edited',
        father_name: 'Mahesh K. Edited',
        roll_number: '22CSE999',
        academic_year: '4th Year',
        mobile_number: '9999988888',
      },
    });
    expect(editRes.statusCode).toBe(200);
    expect(editRes.json().profile.full_name).toBe('Aarav K. Edited');

    const newPhoto = buildMultipartBody(
      {},
      { fieldName: 'photo', fileName: 'v2.png', contentType: 'image/png', content: PNG_V2 },
    );
    const replacePhotoRes = await app.inject({
      method: 'POST',
      url: '/api/v1/student/profile/photo',
      headers: { cookie: studentACookie, ...newPhoto.headers },
      payload: newPhoto.payload,
    });
    expect(replacePhotoRes.statusCode).toBe(200);

    // Current profile photo streams PNG_V2
    const currentPhoto = await app.inject({
      method: 'GET',
      url: '/api/v1/student/profile/photo',
      headers: { cookie: studentACookie },
    });
    expect(currentPhoto.statusCode).toBe(200);
    expect(currentPhoto.rawPayload.equals(PNG_V2)).toBe(true);

    // Historical application detail STILL has original snapshot fields & original PNG_V1!
    const detailRes = await app.inject({
      method: 'GET',
      url: `/api/v1/student/applications/${appId}`,
      headers: { cookie: studentACookie },
    });
    expect(detailRes.statusCode).toBe(200);
    const appDetail = detailRes.json().application;
    expect(appDetail.snapshot_student_name).toBe('Aarav Kulkarni');
    expect(appDetail.snapshot_father_name).toBe('Mahesh Kulkarni');
    expect(appDetail.snapshot_roll_number).toBe('22CSE101');
    expect(appDetail.snapshot_academic_year).toBe('3rd Year');

    const snapPhoto = await app.inject({
      method: 'GET',
      url: `/api/v1/student/applications/${appId}/snapshot-photo`,
      headers: { cookie: studentACookie },
    });
    expect(snapPhoto.statusCode).toBe(200);
    expect(snapPhoto.rawPayload.equals(PNG_V1)).toBe(true);

    // Attachment download works for Student A
    const attId = detailRes.json().attachments[0].id as string;
    const dlA = await app.inject({
      method: 'GET',
      url: `/api/v1/student/applications/${appId}/attachments/${attId}`,
      headers: { cookie: studentACookie },
    });
    expect(dlA.statusCode).toBe(200);
    expect(dlA.headers['content-disposition']).toContain('attachment;');
    expect(dlA.rawPayload.equals(MINIMAL_PDF)).toBe(true);

    // Strict cross-student isolation: Student B gets 403 on Student A's resources
    const bDetail = await app.inject({
      method: 'GET',
      url: `/api/v1/student/applications/${appId}`,
      headers: { cookie: studentBCookie },
    });
    expect(bDetail.statusCode).toBe(403);

    const bSnapPhoto = await app.inject({
      method: 'GET',
      url: `/api/v1/student/applications/${appId}/snapshot-photo`,
      headers: { cookie: studentBCookie },
    });
    expect(bSnapPhoto.statusCode).toBe(403);

    const bAtt = await app.inject({
      method: 'GET',
      url: `/api/v1/student/applications/${appId}/attachments/${attId}`,
      headers: { cookie: studentBCookie },
    });
    expect(bAtt.statusCode).toBe(403);
  });

  it('Dashboard summary and student notifications work with ownership isolation', async () => {
    const dash = await app.inject({
      method: 'GET',
      url: '/api/v1/student/dashboard/summary',
      headers: { cookie: studentACookie },
    });
    expect(dash.statusCode).toBe(200);
    expect(dash.json().counts_by_status.PENDING).toBe(2);
    expect(dash.json().recent_applications).toHaveLength(2);

    const notif = await prisma.notification.create({
      data: {
        recipient_student_id: studentAId,
        channel: 'IN_APP',
        event_type: 'TEST_ALERT',
        title: 'Test Student Notification',
        message: 'Testing read/read-all flow',
        delivery_status: 'SENT',
      },
    });

    const listNotifs = await app.inject({
      method: 'GET',
      url: '/api/v1/student/notifications?unread_only=true',
      headers: { cookie: studentACookie },
    });
    expect(listNotifs.statusCode).toBe(200);
    expect(listNotifs.json().unread_count).toBe(1);

    // Student B cannot mark Student A's notification read
    const bMark = await app.inject({
      method: 'PATCH',
      url: `/api/v1/student/notifications/${notif.id}/read`,
      headers: { cookie: studentBCookie },
    });
    expect(bMark.statusCode).toBe(403);

    const markAll = await app.inject({
      method: 'POST',
      url: '/api/v1/student/notifications/read-all',
      headers: { cookie: studentACookie },
    });
    expect(markAll.statusCode).toBe(200);
    expect(markAll.json().updated_count).toBe(1);
  });
});
