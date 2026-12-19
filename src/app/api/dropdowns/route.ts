import { NextRequest } from 'next/server';
import { handle, json } from '@/server/api';
import { requireAuth, halaqahScopeFilter } from '@/server/rbac';
import { allowedComplexes, allowedMosques } from '@/server/modules/orgs';
import { db } from '@/lib/db';
import { Prisma } from '@prisma/client';

/** قوائم منسدلة مقيّدة بالنطاق الصحيح — لا تعرض أبداً معرفات خارج النطاق */
export async function GET(req: NextRequest) {
  return handle(async () => {
    const ctx = await requireAuth(req);
    const [complexes, mosques, levels, halaqat] = await Promise.all([
      allowedComplexes(ctx),
      allowedMosques(ctx),
      db.level.findMany({
        // مستويات عامة + مستويات مجمع المستخدم (نطاق المسجد يرث مجمع مسجده)
        where: { isActive: true, OR: [{ complexId: null }, ...(ctx.scopeType !== 'global' && ctx.complexId ? [{ complexId: ctx.complexId }] : [])] },
        orderBy: [{ orderIndex: 'asc' }, { name: 'asc' }],
        select: { id: true, name: true, complexId: true },
      }),
      // الحلقة لا تحمل complexId: النطاق يمر عبر علاقة المسجد (كان حقل complexId غير الموجود يسبب 500)
      db.halaqah.findMany({
        where: { archivedAt: null, ...halaqahScopeFilter(ctx) },
        orderBy: { name: 'asc' },
        select: { id: true, name: true, mosqueId: true, capacity: true, teacherId: true },
      }),
    ]);
    return json({ complexes, mosques, levels, halaqat });
  });
}
