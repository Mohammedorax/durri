import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { handle, json } from '@/server/api';
import { requireAuth, ALL_PERMISSIONS } from '@/server/rbac';
import { effectiveSettings } from '@/server/modules/settings';
import { isSafeLogoDataUrl } from '@/server/policies/settings';

export async function GET(req: NextRequest) {
  return handle(async () => {
    const ctx = await requireAuth(req);
    const [assignments, identity, general] = await Promise.all([
      db.roleAssignment.findMany({
        where: { userId: ctx.userId, isActive: true, role: { not: 'GUARDIAN' } },
        include: { complex: true, mosque: true },
        orderBy: { createdAt: 'asc' },
      }),
      // الهوية الموحدة (السمة والشعار واسم المؤسسة) حسب نطاق الجلسة النشط —
      // استثناء المجمع يطبق على مستخدميه، والعام لمن لا نطاق له، وتصل مع كل جلسة لتُطبَّق على النظام كله
      effectiveSettings('identity', ctx.complexId).catch(() => ({ theme: 'emerald' as string, logoUrl: '' as string })),
      effectiveSettings('general', ctx.complexId).catch(() => ({ organizationName: '' as string })),
    ]);
    return json({
      user: {
        id: ctx.userId,
        username: ctx.username,
        name: ctx.name,
        role: ctx.role,
        teacherId: ctx.teacherId,
        studentId: ctx.studentId,
      },
      // القائمة الملموسة الكاملة بدل النجمة: بوابات الواجهة تفحص صلاحيات محددة (users:manage...)
      permissions: ctx.permissions.includes('*') ? ALL_PERMISSIONS.map((p) => p.key) : ctx.permissions,
      assignments: assignments.map((a) => ({
        id: a.id, role: a.role, complexId: a.complexId, complexName: a.complex?.name ?? null,
        mosqueId: a.mosqueId, mosqueName: a.mosque?.name ?? null,
      })),
      activeAssignmentId: ctx.assignmentId,
      scope: { scopeType: ctx.scopeType, complexId: ctx.complexId, mosqueId: ctx.mosqueId },
      identity: {
        theme: String(identity.theme ?? 'emerald'),
        logoUrl: isSafeLogoDataUrl(String(identity.logoUrl ?? '')) ? String(identity.logoUrl ?? '') : '',
        organizationName: String(general.organizationName ?? ''),
      },
    });
  });
}
