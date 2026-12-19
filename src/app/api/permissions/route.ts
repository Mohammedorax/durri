import { NextRequest } from 'next/server';
import { handle, json } from '@/server/api';
import { requireAuth } from '@/server/rbac';
import { ALL_PERMISSIONS, permissionsFor } from '@/server/rbac';
import { Role } from '@prisma/client';
import { requestLang, translateServerMessage } from '@/server/lang';

const ROLE_LABELS: Record<Role, string> = {
  ADMIN: 'مدير النظام',
  COMPLEX_MANAGER: 'مدير مجمع',
  MOSQUE_SUPERVISOR: 'مشرف مسجد',
  TEACHER: 'معلم',
  STUDENT: 'طالب',
  GUARDIAN: 'ولي أمر',
};
const ROLE_LABELS_EN: Record<Role, string> = {
  ADMIN: 'System administrator',
  COMPLEX_MANAGER: 'Complex manager',
  MOSQUE_SUPERVISOR: 'Mosque supervisor',
  TEACHER: 'Teacher',
  STUDENT: 'Student',
  GUARDIAN: 'Guardian',
};

const ROLES: Role[] = ['ADMIN', 'COMPLEX_MANAGER', 'MOSQUE_SUPERVISOR', 'TEACHER', 'STUDENT', 'GUARDIAN'];

/** شرح الصلاحيات لكل دور — عرض فقط؛ التحكم الفعلي يتم في الخادم (التسميات تُترجم حسب لغة الواجهة) */
export async function GET(req: NextRequest) {
  return handle(async () => {
    await requireAuth(req);
    const en = (await requestLang()) === 'en';
    const loc = (s: string) => (en ? translateServerMessage(s, 'en') : s);
    return json({
      permissions: ALL_PERMISSIONS.map((p) => ({ ...p, group: loc(p.group), label: loc(p.label) })),
      roles: ROLES.map((role) => ({ role, label: en ? ROLE_LABELS_EN[role] : ROLE_LABELS[role], permissions: permissionsFor(role) })),
    });
  });
}
