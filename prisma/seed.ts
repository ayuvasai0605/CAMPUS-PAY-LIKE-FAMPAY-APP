// prisma/seed.ts
import { PrismaClient, Role, MerchantCategory } from '@prisma/client';
import { hash } from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const pinHash = await hash('0000', 10);

  // Admin
  const admin = await prisma.user.upsert({
    where: { phone: '9000000000' },
    update: {},
    create: {
      phone: '9000000000',
      name: 'Campus Admin',
      role: Role.ADMIN,
      pinHash,
      wallet: { create: { balance: 0n, dailyLimit: 0n } },
    },
  });

  // Parent
  const parent = await prisma.user.upsert({
    where: { phone: '9000000001' },
    update: {},
    create: {
      phone: '9000000001',
      name: 'Parent Guardian',
      role: Role.PARENT,
      pinHash,
      wallet: { create: { balance: 0n, dailyLimit: 0n } },
    },
  });

  // Student (linked to parent)
  const student = await prisma.user.upsert({
    where: { phone: '9000000002' },
    update: {},
    create: {
      phone: '9000000002',
      name: 'Test Student',
      role: Role.STUDENT,
      studentRollNo: 'ROLL001',
      pinHash,
      parentId: parent.id,
      wallet: { create: { balance: 50000n, dailyLimit: 50000n } },
    },
  });

  // Merchant (canteen)
  const merchantUser = await prisma.user.upsert({
    where: { phone: '9000000003' },
    update: {},
    create: {
      phone: '9000000003',
      name: 'Campus Canteen',
      role: Role.MERCHANT,
      pinHash,
      wallet: { create: { balance: 0n, dailyLimit: 0n } },
    },
  });

  const merchant = await prisma.merchant.upsert({
    where: { qrCodeId: 'merch_canteen_001' },
    update: {},
    create: {
      userId: merchantUser.id,
      shopName: 'Campus Canteen',
      category: MerchantCategory.CANTEEN,
      qrCodeId: 'merch_canteen_001',
      isActive: true,
    },
  });

  // Merchant (stationery)
  const stationeryUser = await prisma.user.upsert({
    where: { phone: '9000000004' },
    update: {},
    create: {
      phone: '9000000004',
      name: 'Campus Stationery',
      role: Role.MERCHANT,
      pinHash,
      wallet: { create: { balance: 0n, dailyLimit: 0n } },
    },
  });

  await prisma.merchant.upsert({
    where: { qrCodeId: 'merch_stationery_001' },
    update: {},
    create: {
      userId: stationeryUser.id,
      shopName: 'Campus Stationery',
      category: MerchantCategory.STATIONERY,
      qrCodeId: 'merch_stationery_001',
      isActive: true,
    },
  });

  console.log('Seed complete:', { admin, parent, student, merchant });
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
