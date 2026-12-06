/**
 * SasyaVahini — Clean Container Admin Bootstrap
 *
 * Ensures the initial ADMIN user ("Admin") exists in PostgreSQL without seeding
 * any demo farmers, FPOs, buyers, vehicles, or listings unless SEED_DEMO_DATA=true.
 */

const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

async function ensureAdmin() {
  const email = process.env.INITIAL_ADMIN_EMAIL || 'admin@demo.sasyavahini.in';
  const password = process.env.INITIAL_ADMIN_PASSWORD || 'DemoPass1';

  const existing = await prisma.user.findFirst({ where: { role: 'ADMIN' } });
  if (existing) {
    console.log(`Admin account ready: ${existing.email} (${existing.name})`);
  } else {
    const passwordHash = await bcrypt.hash(password, 12);
    const created = await prisma.user.create({
      data: {
        name: 'Admin',
        email,
        phone: '+919800000001',
        passwordHash,
        role: 'ADMIN',
        status: 'ACTIVE',
        isEmailVerified: true,
        isPhoneVerified: true,
        adminProfile: {
          create: { department: 'DoCA', designation: 'Administrator' },
        },
      },
    });
    console.log(`Initialized fresh Admin account: ${created.email} (${created.name})`);
  }
}

async function main() {
  await ensureAdmin();
  await prisma.$disconnect();

  if (process.env.SEED_DEMO_DATA === 'true') {
    console.log('SEED_DEMO_DATA=true — running full demo seed...');
    require('./seed');
  }
}

main().catch(async (err) => {
  console.error('Bootstrap error:', err);
  await prisma.$disconnect();
  process.exit(1);
});
