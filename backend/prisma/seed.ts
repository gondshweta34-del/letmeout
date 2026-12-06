import 'dotenv/config';
import argon2 from 'argon2';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const adminEmail = (process.env.SEED_ADMIN_EMAIL ?? 'admin@college.edu').trim().toLowerCase();
  const adminName = (process.env.SEED_ADMIN_NAME ?? 'System Administrator').trim();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;
  if (!adminPassword || adminPassword.length < 10) {
    throw new Error('SEED_ADMIN_PASSWORD must be set to at least 10 characters before seeding.');
  }

  const existingAdmin = await prisma.staffUser.findFirst({
    where: { role: 'ADMIN' },
  });

  let bootstrapAdminId = existingAdmin?.id;

  if (!existingAdmin) {
    const passwordHash = await argon2.hash(adminPassword, {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 1,
    });

    const created = await prisma.staffUser.create({
      data: {
        full_name: adminName,
        email: adminEmail,
        password_hash: passwordHash,
        role: 'ADMIN',
        is_active: true,
        token_version: 1,
      },
    });
    bootstrapAdminId = created.id;

    await prisma.auditLog.create({
      data: {
        actor_type: 'SYSTEM',
        actor_id: null,
        action: 'BOOTSTRAP_ADMIN_SEEDED',
        entity_type: 'staff_users',
        entity_id: created.id,
        metadata: JSON.stringify({ email: adminEmail }),
      },
    });
  }

  const defaultSettings: Array<{ key: string; value: string; description: string }> = [
    {
      key: 'timezone',
      value: process.env.DEFAULT_TIMEZONE ?? 'Asia/Kolkata',
      description: 'Institutional display timezone',
    },
    {
      key: 'college_hours_start',
      value: process.env.COLLEGE_HOURS_START ?? '09:00',
      description: 'Regular college hours start (HH:MM)',
    },
    {
      key: 'college_hours_end',
      value: process.env.COLLEGE_HOURS_END ?? '17:00',
      description: 'Regular college hours end (HH:MM)',
    },
    {
      key: 'pass_validity_grace_minutes',
      value: process.env.PASS_VALIDITY_GRACE_MINUTES ?? '30',
      description: 'Configurable grace window in minutes for QR pass validity',
    },
    {
      key: 'max_upload_bytes',
      value: process.env.MAX_UPLOAD_BYTES ?? '5242880',
      description: 'Maximum attachment/profile photo upload size in bytes (5 MB default)',
    },
  ];

  for (const setting of defaultSettings) {
    await prisma.systemSetting.upsert({
      where: { key: setting.key },
      update: {},
      create: {
        key: setting.key,
        value: setting.value,
        description: setting.description,
        updated_by_id: bootstrapAdminId ?? null,
      },
    });
  }

  console.log('Seed completed cleanly (bootstrap Admin + default system_settings).');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
