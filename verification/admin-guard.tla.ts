// نموذج TLA-ts (بعد الإصلاح): حراسة آخر مدير نظام.
// setUserStatus/archiveUser/deactivateAssignment تنفَّذ داخل معاملة واحدة تحت قفل استشاري:
// الفحص والعدّ والتحديث ذرّية، فلا يتقاطع مديران متزامنان ليعطّلا بعضهما.
// الحدود: مديران نشطان، فاعلان؛ الأرشفة وإلغاء التعيين يتبعان الآلية نفسها.
let adminA: 'active' | 'inactive' = 'active';
let adminB: 'active' | 'inactive' = 'active';

// فحص «يوجد مدير نشط آخر» + الإيقاف داخل معاملة مقفولة واحدة (خطوة ذرّية)
export const deactivateA = () => {
  if (adminA !== 'active') return;
  if (adminB !== 'active') return;
  adminA = 'inactive';
};
export const deactivateB = () => {
  if (adminB !== 'active') return;
  if (adminA !== 'active') return;
  adminB = 'inactive';
};

// الثابت: لا يجوز أن يخلو النظام من مدير نظام نشط
export const atLeastOneActiveAdmin = () => adminA === 'active' || adminB === 'active';
