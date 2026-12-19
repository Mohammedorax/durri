import { NextRequest } from 'next/server';
import { handle, json } from '@/server/api';
import { requireAuth } from '@/server/rbac';
import { ALL_PERMISSIONS, permissionsFor } from '@/server/rbac';
import { Role } from '@prisma/client';

const ROLE_LABELS: Record<Role, string> = {
  ADMIN: 'مدير النظام',
  COMPLEX_MANAGER: 'مدير مجمع',
  MOSQUE_SUPERVISOR: 'مشرف مسجد',
  TEACHER: 'معلم',
  STUDENT: 'طالب',
  GUARDIAN: 'ولي أمر',
};

const ROLES: Role[] = ['ADMIN', 'COMPLEX_MANAGER', 'MOSQUE_SUPERVISOR', 'TEACHER', 'STUDENT', 'GUARDIAN'];

/** شرح الصلاحيات لكل دور — عرض فقط؛ التحكم الفعلي يتم في الخادم */
export async function GET(req: NextRequest) {
  return handle(async () => {
    await requireAuth(req);
    return json({
      permissions: ALL_PERMISSIONS,
      roles: ROLES.map((role) => ({ role, label: ROLE_LABELS[role], permissions: permissionsFor(role) })),
    });
  });
}
