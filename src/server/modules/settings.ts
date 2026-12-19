// وحدة الإعدادات: عامة + استثناءات مجمع، مع معاينة قبل الحفظ واسترجاع الافتراضي
import { db } from '@/lib/db';
import { badRequest, notFound } from '@/server/errors';
import { AuthContext, assertInScope } from '@/server/rbac';
import { Prisma } from '@prisma/client';
import { DEFAULT_FIELDS } from '@/server/modules/custom-fields';

export interface SectionDefinition {
  key: string;
  label: string;
  /** بنية القسم الافتراضية */
  defaults: Record<string, unknown>;
}

/** الأقسام المعتمدة — أي مفتاح خارجها يُرفض */
export const SECTIONS: SectionDefinition[] = [
  {
    key: 'identity',
    label: 'الهوية والتخصيص',
    defaults: {
      // سمة اللون المطبقة على النظام كله: emerald | ink | indigo | gold | sand | teal | plum
      theme: 'emerald',
      // شعار المجمع كرابط بيانات (data:image/...) يظهر في الشريط وشاشة الدخول والشهادات — فارغ = شعار المنصة الافتراضي
      logoUrl: '',
      // خط الطباعة الرسمي الموحد لكل مستندات المنصة (شهادات/تقارير/خطط) — كل قسم يمكنه تجاوزه
      printFont: 'hazm',
      // لون الطباعة الرسمي الموحد (#RRGGBB) — فارغ = لون السمة الحالية، وكل قسم يمكنه تجاوزه
      printAccent: '',
    },
  },
  {
    key: 'general',
    label: 'الإعدادات العامة',
    defaults: {
      organizationName: 'مركز تحفيظ القرآن',
      // العام الدراسي: يظهر على شاشة الدخول وبوابة ولي الأمر (واجهة الهوية العامة)
      academicYear: '1447هـ',
      // لغة الواجهة الافتراضية لمن لم يختر لغة بعد (ar | en)
      language: 'ar',
      // مفتاحا «بداية الأسبوع» و«مهلة التأخر» حُذفا: لم يكن يستهلكهما أي كود (لا تقويم أسبوعي
      // ولا توقيت داخل سجل الحضور) فكانا يعرضان خيارين لا أثر لهما
    },
  },
  {
    key: 'report',
    label: 'رؤوس التقارير وتذييلها',
    defaults: {
      headerText: 'مركز تحفيظ القرآن الكريم',
      subHeaderText: 'إدارة التعليم والتحفيظ',
      footerText: 'هذا التقرير صدر آلياً من منصة دُرِّي',
      showLogo: true,
    },
  },
  {
    key: 'certificatePrint',
    label: 'هوية طباعة الشهادات',
    defaults: {
      // القيم الفارغة تتبع هوية الطباعة العامة (identity) — التجاوز هنا خاص بالشهادات فقط
      showLogo: true,
      accent: '',
      font: '',
      footerText: '',
    },
  },
  {
    key: 'planPrint',
    label: 'هوية طباعة الخطط',
    defaults: {
      showLogo: true,
      title: 'خطة الحفظ والمراجعة',
      headerText: '',
      footerText: '',
      accent: '',
      font: '',
      signatureLabel: 'معلم الحلقة',
      trackingGrid: true,
      trackingRows: 10,
    },
  },
  {
    key: 'export',
    label: 'الحقول الظاهرة في التصدير',
    defaults: {
      students: ['studentCode', 'name', 'mosqueName', 'halaqahName', 'levelName', 'gender'],
      teachers: ['name', 'phone', 'employeeNo', 'specialization'],
      // الجلسات والحضور: الإعداد يعيّن الأعمدة فعلياً في مسار التصدير (كانا يُعرضان دون أثر)
      sessions: ['date', 'studentName', 'halaqahName', 'type', 'surahNumber', 'fromAyah', 'toAyah', 'ayahCount', 'grade', 'mistakesCount'],
      attendance: ['date', 'studentName', 'halaqahName', 'status'],
      'exam-results': ['date', 'studentCode', 'studentName', 'halaqahName', 'kind', 'fromSurah', 'toSurah', 'score', 'result', 'examinerName', 'notes'],
    },
  },
  {
    key: 'portal',
    label: 'بوابة ولي الأمر',
    defaults: {
      // نص الإرشاد/الترحيب أسفل عنوان بوابة ولي الأمر
      welcomeText: 'ادخل برمز الدخول الذي سلمته لك الإدارة',
      // المدة الافتراضية لرمز ولي الأمر — تُطبَّق على الإصدار والتدوير (سقف 365 يوماً: الرمز طويل الأمد خطر أمني)
      tokenTtlDays: 90,
      // عمر جلسة ولي الأمر بعد الدخول
      sessionTtlHours: 12,
      // سقف المحاولات الفاشلة قبل الحجب المؤقت — يطبَّق على دخول الموظفين وبوابة ولي الأمر معاً
      maxLoginFailures: 5,
    },
  },
];

export type ExportEntity = 'students' | 'teachers' | 'sessions' | 'attendance' | 'exam-results';

/** أعمدة التصدير المعتمدة لكل كيان مع تسميته — مصدر واحد للواجهة (قوائم الاختيار) ولمسار التصدير */
export const EXPORT_COLUMNS: Record<ExportEntity, { key: string; label: string }[]> = {
  students: [
    { key: 'studentCode', label: 'رقم الطالب' }, { key: 'name', label: 'الاسم' },
    { key: 'mosqueName', label: 'المسجد' }, { key: 'halaqahName', label: 'الحلقة' },
    { key: 'levelName', label: 'المستوى' }, { key: 'gender', label: 'الجنس' },
    { key: 'birthDate', label: 'تاريخ الميلاد' }, { key: 'notes', label: 'ملاحظات' },
  ],
  teachers: [
    { key: 'name', label: 'الاسم' }, { key: 'phone', label: 'الجوال' },
    { key: 'employeeNo', label: 'الرقم الوظيفي' }, { key: 'specialization', label: 'التخصص' },
    { key: 'halaqahNames', label: 'الحلقات المسندة' }, { key: 'isActive', label: 'الحساب نشط' },
  ],
  sessions: [
    { key: 'date', label: 'التاريخ' }, { key: 'studentCode', label: 'رقم الطالب' },
    { key: 'studentName', label: 'الطالب' }, { key: 'halaqahName', label: 'الحلقة' },
    { key: 'teacherName', label: 'المعلم' }, { key: 'type', label: 'النوع' },
    { key: 'surahNumber', label: 'السورة' }, { key: 'fromAyah', label: 'من آية' },
    { key: 'toAyah', label: 'إلى آية' }, { key: 'ayahCount', label: 'عدد الآيات' },
    { key: 'grade', label: 'التقييم' }, { key: 'mistakesCount', label: 'الأخطاء' },
  ],
  attendance: [
    { key: 'date', label: 'التاريخ' }, { key: 'studentCode', label: 'رقم الطالب' },
    { key: 'studentName', label: 'الطالب' }, { key: 'halaqahName', label: 'الحلقة' },
    { key: 'status', label: 'الحالة' },
  ],
  'exam-results': [
    { key: 'date', label: 'تاريخ الاختبار' }, { key: 'studentCode', label: 'رقم الطالب' },
    { key: 'studentName', label: 'الطالب' }, { key: 'halaqahName', label: 'الحلقة' },
    { key: 'kind', label: 'نوع الاختبار' }, { key: 'fromSurah', label: 'من سورة' },
    { key: 'toSurah', label: 'إلى سورة' }, { key: 'score', label: 'الدرجة' },
    { key: 'result', label: 'النتيجة' }, { key: 'examinerName', label: 'الممتحن' },
    { key: 'notes', label: 'ملاحظات' },
  ],
};

/** المفاتيح المسموح اختيارها لقائمة داخل قسم: أعمدة التصدير كلها في قسم التصدير، والقيم الافتراضية في غيره */
function allowedListKeys(section: SectionDefinition, key: string): string[] {
  if (section.key === 'export' && key in EXPORT_COLUMNS) return EXPORT_COLUMNS[key as ExportEntity].map((c) => c.key);
  const expected = section.defaults[key];
  return Array.isArray(expected) ? expected.map(String) : [];
}

/** أعمدة التصدير المختارة لكيان داخل نطاق الجلسة — القيم الفعالة مُصفَّاة من المفاتيح المعتمدة */
export async function exportColumnsFor(ctx: AuthContext, entity: ExportEntity): Promise<string[]> {
  const section = sectionByKey('export')!;
  const allowed = allowedListKeys(section, entity);
  const effective = await effectiveSettings('export', ctx.complexId);
  const raw = effective[entity];
  const list = Array.isArray(raw) ? raw.map(String) : [];
  const picked = [...new Set(list)].filter((k) => allowed.includes(k));
  // قائمة مخزَّنة خالية أو كلها مفاتيح سابقة = الافتراضي (التصدير لا يخرج بلا أعمدة)
  return picked.length ? picked : (section.defaults[entity] as string[]);
}

/** ركائز خطوط الطباعة الرسمية — تُحوَّل إلى font-family في صفحات الطباعة */
export const PRINT_FONT_STACKS: Record<string, string> = {
  hazm: "'SA Hazm','Segoe UI',Tahoma,sans-serif",
  amiri: "Amiri,'Noto Naskh Arabic','Times New Roman',serif",
  sans: "'Segoe UI',Tahoma,Arial,sans-serif",
};

export interface ResolvedPrintIdentity {
  orgName: string;
  logoUrl: string;
  font: string;
  accent: string;
  showLogo: boolean;
  headerText: string;
  subHeaderText: string;
  footerText: string;
  /** مفتاح الخط الخام قبل التحويل (للواجهات) */
  fontKey: string;
}

/** هوية الطباعة المحلولة لقسم محدد: عام (identity + general) ثم تجاوز القسم (report/certificatePrint/planPrint)
 *  — القيم الفارغة في القسم تتبع العام، فتجتمع المستندات على هوية واحدة ويفصلها كل قسم عند الحاجة */
export async function resolvedPrintIdentity(
  complexId: string | null,
  sectionKey: 'report' | 'certificatePrint' | 'planPrint',
): Promise<ResolvedPrintIdentity> {
  const [identity, general, section] = await Promise.all([
    effectiveSettings('identity', complexId).catch(() => ({}) as Record<string, unknown>),
    effectiveSettings('general', complexId).catch(() => ({}) as Record<string, unknown>),
    effectiveSettings(sectionKey, complexId).catch(() => ({}) as Record<string, unknown>),
  ]);
  const logoUrl = String(identity.logoUrl ?? '');
  const fontKey = String(section.font || identity.printFont || 'hazm');
  const accent = String(section.accent || identity.printAccent || '');
  return {
    orgName: String(general.organizationName ?? 'مركز تحفيظ القرآن'),
    logoUrl: logoUrl.startsWith('data:image/') ? logoUrl : '',
    fontKey,
    font: PRINT_FONT_STACKS[fontKey] ?? PRINT_FONT_STACKS.hazm,
    accent,
    showLogo: section.showLogo !== false,
    headerText: String(section.headerText ?? ''),
    subHeaderText: String(section.subHeaderText ?? ''),
    footerText: String(section.footerText ?? ''),
  };
}

export interface PortalLimits { tokenTtlDays: number; sessionTtlHours: number; maxLoginFailures: number }

/** حدود البوابة الفعالة مع حماية من قيمة قديمة خارج النطاق — كل استهلاك للإعدادات يمر من هنا */
export async function portalLimits(): Promise<PortalLimits> {
  const clamp = (v: unknown, def: number, min: number, max: number) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : def;
  };
  let effective: Record<string, unknown> = {};
  try {
    effective = await effectiveSettings('portal', null);
  } catch { /* قاعدة بيانات معطلة عند قراءة إعداد أمني: تُستخدم القيم الافتراضية الصارمة */ }
  return {
    tokenTtlDays: clamp(effective.tokenTtlDays, 90, 1, 365),
    sessionTtlHours: clamp(effective.sessionTtlHours, 12, 1, 168),
    maxLoginFailures: clamp(effective.maxLoginFailures, 5, 3, 20),
  };
}

export function sectionByKey(key: string): SectionDefinition | undefined {
  return SECTIONS.find((s) => s.key === key);
}

/** قواعد القيم الرقمية والخيارات المعدّدة لكل مفتاح: قيمة خارجها تُرفض بـ400 لا تُخزَّن */
export const KEY_RULES: Record<string, { min?: number; max?: number; oneOf?: readonly string[] }> = {
  theme: { oneOf: ['emerald', 'ink', 'indigo', 'gold', 'sand', 'teal', 'plum'] },
  language: { oneOf: ['ar', 'en'] },
  // خطوط الطباعة الرسمية: hazm = خط المنصة (SA Hazm)، amiri = رسمي عمودي، sans = حديث بلا زخرفة
  printFont: { oneOf: ['hazm', 'amiri', 'sans'] },
  // تجاوز خط القسم: القيمة الفارغة تعني «تبع الهوية العامة»
  font: { oneOf: ['', 'hazm', 'amiri', 'sans'] },
  trackingRows: { min: 4, max: 30 },
  tokenTtlDays: { min: 1, max: 365 },
  sessionTtlHours: { min: 1, max: 168 },
  maxLoginFailures: { min: 3, max: 20 },
};

/** قيمة مخزَّنة تُعاد إلى نوعها الصحيح: مصفوفة حُفظت نصاً في نسخة سابقة (String(got)) تُفكَّك لمصفوفة مفاتيح معتمدة */
function normalizeValue(section: SectionDefinition, key: string, value: unknown): unknown {
  if (Array.isArray(section.defaults[key])) {
    const allowed = new Set(allowedListKeys(section, key));
    const items = Array.isArray(value) ? value : typeof value === 'string' && value ? value.split(',') : [];
    return [...new Set(items.map(String))].filter((v) => allowed.has(v));
  }
  return value;
}

/** القيم الفعالة: افتراضي ← عام ← استثناء المجمع */
export async function effectiveSettings(sectionKey: string, complexId: string | null): Promise<Record<string, unknown>> {
  const section = sectionByKey(sectionKey);
  if (!section) throw notFound('قسم الإعدادات غير معروف');
  const rows = await db.setting.findMany({
    where: { key: `section:${sectionKey}`, OR: [{ complexId: null }, ...(complexId ? [{ complexId }] : [])] },
  });
  const result: Record<string, unknown> = { ...section.defaults };
  const global = rows.find((r) => r.complexId === null);
  const scoped = complexId ? rows.find((r) => r.complexId === complexId) : undefined;
  const merge = (raw: unknown) => {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      if (k in section.defaults) result[k] = normalizeValue(section, k, v);
    }
  };
  if (global) merge(global.value);
  if (scoped) merge(scoped.value);
  return result;
}

/** جميع الأقسام مع معلومات الاستثناء (لتمييز الافتراضي عن الاستثناء في الواجهة) */
export async function allSectionsWithMeta(ctx: AuthContext, complexId: string | null) {
  // استعلام واحد لمفاتيح الأقسام كلها بدل استعلامين لكل قسم (N+1 سابق)
  const keys = SECTIONS.map((s) => `section:${s.key}`);
  const rows = await db.setting.findMany({
    where: { key: { in: keys }, OR: [{ complexId: null }, ...(complexId ? [{ complexId }] : [])] },
  });
  const out: {
    key: string; label: string; effective: Record<string, unknown>;
    hasGlobal: boolean; hasComplexOverride: boolean; defaults: Record<string, unknown>;
    rules: Record<string, { min?: number; max?: number; oneOf?: readonly string[] }>;
    exportColumns?: Record<ExportEntity, { key: string; label: string }[]>;
  }[] = [];
  for (const section of SECTIONS) {
    const secRows = rows.filter((r) => r.key === `section:${section.key}`);
    // دمج الافتراضي ثم الاستثناء العام ثم استثناء المجمع — نفس منطق effectiveSettings
    const effective: Record<string, unknown> = { ...section.defaults };
    const global = secRows.find((r) => r.complexId === null);
    const scoped = complexId ? secRows.find((r) => r.complexId === complexId) : undefined;
    const merge = (raw: unknown) => {
      for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
        if (k in section.defaults) effective[k] = normalizeValue(section, k, v);
      }
    };
    if (global) merge(global.value);
    if (scoped) merge(scoped.value);
    out.push({
      key: section.key,
      label: section.label,
      defaults: section.defaults,
      hasGlobal: secRows.some((r) => r.complexId === null),
      hasComplexOverride: complexId ? secRows.some((r) => r.complexId === complexId) : false,
      effective,
      // حدود القيم تُعرض في النموذج من المصدر نفسه الذي يتحقق منها الخادم
      rules: Object.fromEntries(Object.keys(section.defaults).filter((k) => KEY_RULES[k]).map((k) => [k, KEY_RULES[k]])),
      ...(section.key === 'export' ? { exportColumns: EXPORT_COLUMNS } : {}),
    });
  }
  return out;
}

function validateSectionValue(section: SectionDefinition, value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw badRequest('قيمة الإعداد يجب أن تكون كائناً');
  }
  const input = value as Record<string, unknown>;
  const allowed = Object.keys(section.defaults);
  const unknown = Object.keys(input).filter((k) => !allowed.includes(k));
  if (unknown.length > 0) throw badRequest(`مفاتيح غير معتمدة في القسم ${section.key}: ${unknown.join('، ')}`);
  // التحقق من الأنواع مقابل القيم الافتراضية
  const clean: Record<string, unknown> = {};
  for (const k of allowed) {
    if (!(k in input)) continue;
    const expected = section.defaults[k];
    const got = input[k];
    const rule = KEY_RULES[k];
    if (typeof expected === 'number') {
      const n = Number(got);
      if (!Number.isFinite(n)) throw badRequest(`القيمة «${k}» يجب أن تكون رقماً`);
      if (rule?.min != null && n < rule.min) throw badRequest(`القيمة «${k}» لا تقل عن ${rule.min}`);
      if (rule?.max != null && n > rule.max) throw badRequest(`القيمة «${k}» لا تتجاوز ${rule.max}`);
      if (Number.isInteger(expected) && !Number.isInteger(n)) throw badRequest(`القيمة «${k}» يجب أن تكون عدداً صحيحاً`);
      clean[k] = n;
    } else if (typeof expected === 'boolean') {
      clean[k] = Boolean(got);
    } else if (Array.isArray(expected)) {
      // مصفوفة تبقى مصفوفة: كانت تُخزَّن نصاً (String) فيتعطل التصدير على .map، ولا تُقبل إلا مفاتيح القسم
      if (!Array.isArray(got)) throw badRequest(`القيمة «${k}» يجب أن تكون قائمة بالحقول المطلوبة`);
      const allowedKeys = new Set(allowedListKeys(section, k));
      const picked = [...new Set(got.map(String))];
      const bad = picked.filter((v) => !allowedKeys.has(v));
      // قائمة خالية تُرفض: تُخرج تصديراً بلا أعمدة (الراغب في أقل عدد يختار عموداً واحداً)
      if (bad.length > 0) throw badRequest(`القيمة «${k}» تحتوي حقولاً غير معتمدة: ${bad.join('، ')}`);
      if (picked.length === 0) throw badRequest(`القيمة «${k}» تحتاج عموداً واحداً على الأقل`);
      clean[k] = picked;
    } else {
      const s = String(got);
      if (rule?.oneOf && !rule.oneOf.includes(s)) throw badRequest(`القيمة «${k}» غير معتمدة`);
      // الشعار رابط بيانات مضمّن يبلغ حجمه مئات KB — حد خاص به، وبقية النصوص 500 حرفاً
      if (k === 'logoUrl') {
        if (s && !s.startsWith('data:image/')) throw badRequest('الشعار يجب أن يكون صورة مضمّنة (data:image/...)');
        clean[k] = s.slice(0, 400_000);
      } else if (k === 'accent' || k === 'printAccent') {
        // لون الطباعة: فارغ (تبع العام) أو ست عشريات #RRGGBB فقط
        if (s && !/^#[0-9a-fA-F]{6}$/.test(s)) throw badRequest(`القيمة «${k}» يجب أن تكون لوناً بصيغة #RRGGBB أو فارغة لاتباع العام`);
        clean[k] = s;
      } else {
        clean[k] = s.slice(0, 500);
      }
    }
  }
  return clean;
}

/** معاينة: تحسب القيم الفعالة بعد التغيير دون حفظ */
export async function previewSettingChange(sectionKey: string, complexId: string | null, value: unknown) {
  const section = sectionByKey(sectionKey);
  if (!section) throw notFound('قسم الإعدادات غير معروف');
  const clean = validateSectionValue(section, value);
  const before = await effectiveSettings(sectionKey, complexId);
  const after = { ...before, ...clean };
  return {
    section: sectionKey,
    changedKeys: Object.keys(clean),
    before, after,
  };
}

/** حفظ قيمة قسم: إن كانت مطابقة للأعلى حذف الاستثناء (تبسيط) وإلا تخزين */
export async function saveSectionValue(
  ctx: AuthContext,
  sectionKey: string,
  complexId: string | null,
  value: unknown,
): Promise<{ effective: Record<string, unknown>; savedAsOverride: boolean }> {
  const section = sectionByKey(sectionKey);
  if (!section) throw notFound('قسم الإعدادات غير معروف');
  if (complexId) {
    const complex = await db.complex.findUnique({ where: { id: complexId } });
    if (!complex || complex.archivedAt) throw badRequest('المجمع غير موجود');
    assertInScope(ctx, { complexId });
  } else if (!ctx.permissions.includes('*')) {
    throw badRequest('الإعدادات العامة تديرها إدارة النظام فقط');
  }
  const clean = validateSectionValue(section, value);
  const upper = complexId ? await effectiveSettings(sectionKey, null) : section.defaults;
  const equalsUpper = JSON.stringify(upper) === JSON.stringify({ ...upper, ...clean });
  const key = `section:${sectionKey}`;
  const existing = await db.setting.findFirst({ where: { key, complexId: complexId ?? null } });
  if (equalsUpper) {
    if (existing) await db.setting.delete({ where: { id: existing.id } });
    return { effective: await effectiveSettings(sectionKey, complexId), savedAsOverride: false };
  }
  if (existing) {
    await db.setting.update({ where: { id: existing.id }, data: { value: clean as never, updatedBy: ctx.userId } });
  } else {
    await db.setting.create({ data: { key, complexId: complexId ?? null, value: clean as never, updatedBy: ctx.userId } });
  }
  return { effective: await effectiveSettings(sectionKey, complexId), savedAsOverride: !equalsUpper };
}

/** استرجاع الافتراضي لقسم (حذف قيمة المستوى المطلوب) */
export async function resetSection(ctx: AuthContext, sectionKey: string, complexId: string | null) {
  const section = sectionByKey(sectionKey);
  if (!section) throw notFound('قسم الإعدادات غير معروف');
  if (complexId) {
    const complex = await db.complex.findUnique({ where: { id: complexId } });
    if (!complex) throw badRequest('المجمع غير موجود');
    assertInScope(ctx, { complexId });
  } else if (!ctx.permissions.includes('*')) {
    throw badRequest('الإعدادات العامة تديرها إدارة النظام فقط');
  }
  await db.setting.deleteMany({ where: { key: `section:${sectionKey}`, complexId: complexId ?? null } });
  return { effective: section.defaults };
}

// ===== تخصيص الحقول =====

export async function listFieldConfigs(ctx: AuthContext, complexId: string | null) {
  if (complexId) {
    const complex = await db.complex.findUnique({ where: { id: complexId } });
    if (!complex) throw badRequest('المجمع غير موجود');
    assertInScope(ctx, { complexId });
  }
  const rows = await db.fieldConfig.findMany({
    where: { OR: [{ complexId: null }, ...(complexId ? [{ complexId }] : [])] },
    orderBy: [{ target: 'asc' }, { orderIndex: 'asc' }],
  });
  return {
    global: rows.filter((r) => !r.complexId),
    complexOverrides: complexId ? rows.filter((r) => r.complexId === complexId) : [],
    // الافتراضيات تُعاد دائماً: تثبيت جديد بلا تخصيصات يعرض الحقول القياسية في الواجهة بدل فراغ
    defaults: { STUDENT: DEFAULT_FIELDS.STUDENT, TEACHER: DEFAULT_FIELDS.TEACHER },
  };
}

export interface FieldConfigInput {
  target: 'STUDENT' | 'TEACHER';
  fieldKey: string;
  label: string;
  fieldType: 'TEXT' | 'NUMBER' | 'DATE' | 'SELECT' | 'BOOLEAN';
  required?: boolean;
  visible?: boolean;
  orderIndex?: number;
  options?: string[] | null;
}

export async function upsertFieldConfigs(
  ctx: AuthContext,
  complexId: string | null,
  entries: FieldConfigInput[],
): Promise<{ saved: number }> {
  if (complexId) {
    const complex = await db.complex.findUnique({ where: { id: complexId } });
    if (!complex) throw badRequest('المجمع غير موجود');
    assertInScope(ctx, { complexId });
  } else if (!ctx.permissions.includes('*')) {
    throw badRequest('تعديل الحقول الافتراضية العامة متاح لمدير النظام فقط');
  }
  const seen = new Set<string>();
  for (const e of entries) {
    const k = `${e.target}:${e.fieldKey}`;
    if (seen.has(k)) throw badRequest('تكرار حقل مخصص في نفس الهدف');
    if (!/^[a-zA-Z][a-zA-Z0-9_]{0,29}$/.test(e.fieldKey)) throw badRequest('مفتاح الحقل يجب أن يكون حروفاً إنجليزية وأرقاماً وشرطة سفلية');
    seen.add(k);
    if (e.fieldType === 'SELECT' && (!e.options || e.options.length < 1)) {
      throw badRequest(`القائمة «${e.label}» تحتاج خياراً واحداً على الأقل`);
    }
  }
  const targetKeys = entries.map((e) => e.fieldKey);
  await db.$transaction([
    db.fieldConfig.deleteMany({
      where: { complexId: complexId ?? null, target: { in: ['STUDENT', 'TEACHER'] }, fieldKey: { in: targetKeys } },
    }),
    db.fieldConfig.createMany({
      data: entries.map((e) => ({
        target: e.target, fieldKey: e.fieldKey, label: e.label, fieldType: e.fieldType,
        required: e.required ?? false, visible: e.visible ?? true, orderIndex: e.orderIndex ?? 0,
        options: (e.fieldType === 'SELECT' ? e.options ?? [] : null) as never,
        complexId: complexId ?? null,
      })),
    }),
  ]);
  return { saved: entries.length };
}

export async function resetFieldConfigs(ctx: AuthContext, complexId: string | null, target: 'STUDENT' | 'TEACHER') {
  if (complexId) {
    const complex = await db.complex.findUnique({ where: { id: complexId } });
    if (!complex) throw badRequest('المجمع غير موجود');
    assertInScope(ctx, { complexId });
  } else if (!ctx.permissions.includes('*')) {
    throw badRequest('استرجاع الحقول الافتراضية العامة متاح لمدير النظام فقط');
  }
  await db.fieldConfig.deleteMany({ where: { complexId: complexId ?? null, target } });
  return { ok: true };
}
