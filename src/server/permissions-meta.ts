// بيانات شاشة الصلاحيات: القائمة الكاملة وشرح كل دور (المصدر نفسه الذي يستخدمه الخادم)
export { ALL_PERMISSIONS, permissionsFor } from './rbac';
import { permissionsFor } from './rbac';
import { Role } from '@prisma/client';

export const ROLE_LABELS: Record<Role, string> = {
  ADMIN: 'مدير النظام',
  COMPLEX_MANAGER: 'مدير مجمع',
  MOSQUE_SUPERVISOR: 'مشرف مسجد',
  TEACHER: 'معلم',
  STUDENT: 'طالب',
  GUARDIAN: 'ولي أمر',
};

/** صلاحيات مدير النظام موسومة * — تُعرض كقائمة كاملة للشرح */
export function STAFF_MATRIX_ALIAS(): Record<string, string[]> {
  return {
    ADMIN: ['*'],
    COMPLEX_MANAGER: permissionsFor('COMPLEX_MANAGER'),
    MOSQUE_SUPERVISOR: permissionsFor('MOSQUE_SUPERVISOR'),
    TEACHER: permissionsFor('TEACHER'),
    STUDENT: [],
    GUARDIAN: [],
  };
}
