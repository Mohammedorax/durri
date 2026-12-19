#!/usr/bin/env bun
/* فحص سريع للرموز القائمة: عدد رموز أولياء الأمور وتواريخ انتهائها
   (لتحديد أثر تغيير APP_SECRET على الرموز الموجودة) */
import { PrismaClient } from '@prisma/client';

const db = new PrismaClient();
try {
  const total = await db.guardianToken.count();
  const active = await db.guardianToken.count({
    where: { revokedAt: null, OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
  });
  console.log(`إجمالي الرموز: ${total} — النشطة (غير ملغاة وغير منتهية): ${active}`);
  const rows = await db.guardianToken.findMany({
    select: { id: true, label: true, createdAt: true, expiresAt: true, revokedAt: true },
    orderBy: { createdAt: 'desc' },
    take: 10,
  });
  for (const r of rows) console.log(`- ${r.label ?? '(بدون وصف)'} | أُنشئ ${r.createdAt.toISOString().slice(0, 16)} | ${r.revokedAt ? 'ملغى' : r.expiresAt && r.expiresAt < new Date() ? 'منتهي' : 'نشط'}`);
} finally {
  await db.$disconnect();
}
