// التحقق من الحقول المخصصة الآمنة: نص/رقم/تاريخ/قائمة/مربع اختيار — دون تنفيذ شيفرة
import { db } from '@/lib/db';
import { badRequest } from '@/server/errors';
import { FieldTarget, FieldType } from '@prisma/client';

export interface CustomFieldDefinition {
  fieldKey: string;
  label: string;
  fieldType: FieldType;
  required: boolean;
  visible: boolean;
  options?: string[] | null;
}

/** تعريفات الحقول الافتراضية عند عدم وجود تخصيص */
export const DEFAULT_FIELDS: Record<FieldTarget, CustomFieldDefinition[]> = {
  STUDENT: [
    { fieldKey: 'memorizedBefore', label: 'حفظ سابق قبل الالتحاق', fieldType: 'TEXT', required: false, visible: true },
    { fieldKey: 'healthNotes', label: 'ملاحظات صحية', fieldType: 'TEXT', required: false, visible: true },
    { fieldKey: 'transport', label: 'وسيلة المواصلات', fieldType: 'SELECT', required: false, visible: true, options: ['باستقلاله', 'مع ولي الأمر', 'باص المركز'] },
  ],
  TEACHER: [
    { fieldKey: 'ijazah', label: 'يحمل إجازة', fieldType: 'BOOLEAN', required: false, visible: true },
    { fieldKey: 'qualification', label: 'المؤهل العلمي', fieldType: 'TEXT', required: false, visible: true },
  ],
};

/** يجمع التعريفات الفعالة: تخصيص المجمع إن وجد وإلا الافتراضي العام */
export async function effectiveFieldDefs(target: FieldTarget, complexId: string | null): Promise<CustomFieldDefinition[]> {
  const rows = await db.fieldConfig.findMany({
    where: { target, OR: [{ complexId: null }, ...(complexId ? [{ complexId }] : [])] },
    orderBy: { orderIndex: 'asc' },
  });
  if (rows.length === 0) return DEFAULT_FIELDS[target];
  const byKey = new Map<string, CustomFieldDefinition>();
  // الافتراضيات أولاً ثم استثناءات المجمع
  for (const def of DEFAULT_FIELDS[target]) byKey.set(def.fieldKey, def);
  for (const row of rows.filter((r) => !r.complexId)) {
    byKey.set(row.fieldKey, { fieldKey: row.fieldKey, label: row.label, fieldType: row.fieldType, required: row.required, visible: row.visible, options: (row.options as string[] | null) ?? null });
  }
  for (const row of rows.filter((r) => r.complexId && r.complexId === complexId)) {
    byKey.set(row.fieldKey, { fieldKey: row.fieldKey, label: row.label, fieldType: row.fieldType, required: row.required, visible: row.visible, options: (row.options as string[] | null) ?? null });
  }
  return [...byKey.values()].sort((a, b) => a.fieldKey.localeCompare(b.fieldKey));
}

/** يتحقق من القيم المرسلة مقابل التعريفات ويعيد كائناً نظيفاً */
export async function validateCustomFields(
  target: FieldTarget,
  complexId: string | null,
  values: unknown,
): Promise<Record<string, string | number | boolean | null>> {
  if (values === undefined || values === null) return {};
  if (typeof values !== 'object' || Array.isArray(values)) throw badRequest('الحقول المخصصة يجب أن تكون كائناً');
  const defs = await effectiveFieldDefs(target, complexId);
  const out: Record<string, string | number | boolean | null> = {};
  const input = values as Record<string, unknown>;
  for (const def of defs) {
    const v = input[def.fieldKey];
    if (v === undefined || v === null || v === '') {
      if (def.required && def.visible) throw badRequest(`الحقل المخصص «${def.label}» مطلوب`);
      continue;
    }
    switch (def.fieldType) {
      case 'TEXT':
        if (typeof v !== 'string') throw badRequest(`الحقل «${def.label}» يجب أن يكون نصاً`);
        out[def.fieldKey] = v.slice(0, 500);
        break;
      case 'NUMBER': {
        const n = typeof v === 'number' ? v : Number(v);
        if (!Number.isFinite(n)) throw badRequest(`الحقل «${def.label}» يجب أن يكون رقماً`);
        out[def.fieldKey] = n;
        break;
      }
      case 'DATE': {
        const d = new Date(String(v));
        if (Number.isNaN(d.getTime())) throw badRequest(`الحقل «${def.label}» يجب أن يكون تاريخاً صالحاً`);
        out[def.fieldKey] = String(v).slice(0, 10);
        break;
      }
      case 'SELECT': {
        const s = String(v);
        const allowed = def.options ?? [];
        if (!allowed.includes(s)) throw badRequest(`قيمة الحقل «${def.label}» غير ضمن الخيارات المتاحة`);
        out[def.fieldKey] = s;
        break;
      }
      case 'BOOLEAN': {
        // القيمة المنطقية تُقبل منطقية أو نصية: 'false' كان يتحول Boolean('false')=true فيعكس الاختيار
        const b = typeof v === 'boolean' ? v : v === 'true' ? true : v === 'false' ? false : null;
        if (b === null) throw badRequest(`الحقل «${def.label}» يجب أن يكون نعم أو لا`);
        out[def.fieldKey] = b;
        break;
      }
    }
  }
  // المفاتيح التي لم يعد لها تعريف (حُذف تخصيصها) صدى قديم في النموذج — تُهمَّل ولا تُرفض به الحفلة كلها
  return out;
}
