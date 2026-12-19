// وحدة استيراد CSV: معاينة بالتحقق قبل الكتابة، ثم تقرير بالنتائج وأسباب الرفض
import { db } from '@/lib/db';
import { ApiError, badRequest, notFound } from '@/server/errors';
import { AuthContext, assertInScope, requirePermission } from '@/server/rbac';
import { encryptSecret, decryptSecret } from '@/server/crypto';
import { isRealDay } from '@/server/modules/schemas';
import { parseCsv, normalizeHeaders } from '@/server/csv';
import { Prisma, Gender } from '@prisma/client';
import { PrismaClientKnownRequestError } from '@prisma/client/runtime/library';

export type ImportEntity = 'students' | 'teachers';

type MosqueRow = Awaited<ReturnType<typeof db.mosque.findMany>>[number];
type HalaqahRow = Awaited<ReturnType<typeof db.halaqah.findMany>>[number];

export const IMPORT_ENTITIES: Record<ImportEntity, { columns: string[]; required: string[]; labels: Record<string, string> }> = {
  students: {
    columns: ['name', 'studentCode', 'mosqueId', 'halaqahId', 'gender', 'birthDate', 'notes'],
    required: ['name', 'mosqueId'],
    labels: { name: 'الاسم', studentCode: 'رقم الطالب', mosqueId: 'معرّف المسجد', halaqahId: 'معرّف الحلقة', gender: 'الجنس (MALE/FEMALE)', birthDate: 'تاريخ الميلاد (YYYY-MM-DD)', notes: 'ملاحظات' },
  },
  teachers: {
    columns: ['name', 'username', 'password', 'phone', 'employeeNo', 'specialization', 'mosqueId'],
    required: ['name', 'username', 'password', 'mosqueId'],
    labels: { name: 'الاسم', username: 'اسم المستخدم', password: 'كلمة المرور (8+ أحرف)', phone: 'الهاتف', employeeNo: 'الرقم الوظيفي', specialization: 'التخصص', mosqueId: 'معرّف المسجد' },
  },
};

const MAX_ROWS = 2000;

export interface PreviewRow {
  row: number;
  data: Record<string, string>;
  status: 'VALID' | 'DUPLICATE' | 'REJECTED';
  reason?: string;
}

export interface ImportPreview {
  jobId: string;
  entity: ImportEntity;
  columns: string[];
  labels: Record<string, string>;
  totalRows: number;
  valid: number;
  duplicates: number;
  rejected: number;
  sample: PreviewRow[];
}

/** ما يُخزَّن في ImportJob.preview: الصفوف بلا كلمات مرور + كلمات مرور المعلمين مشفّرة (مفتاح = رقم الصف) */
interface StoredPreview {
  version: 2;
  rows: PreviewRow[];
  secrets: Record<string, string>;
}

function parseRow(entity: ImportEntity, raw: Record<string, string>): { ok: true; data: Record<string, string> } | { ok: false; reason: string } {
  const d: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) d[k] = (v ?? '').trim();
  if (entity === 'students') {
    if (!d.name || d.name.length < 2) return { ok: false, reason: 'الاسم مطلوب (حرفان على الأقل)' };
    if (!d.mosqueId) return { ok: false, reason: 'معرّف المسجد مطلوب' };
    if (d.gender && !['MALE', 'FEMALE'].includes(d.gender.toUpperCase())) return { ok: false, reason: 'الجنس يجب أن يكون MALE أو FEMALE' };
    // يوم تقويمي حقيقي فقط: تاريخ غير صالح كان يمرّ من المعاينة ثم يُخزَّن منزلقاً أو يُرفض وقت التنفيذ
    if (d.birthDate && !isRealDay(d.birthDate)) return { ok: false, reason: 'تاريخ الميلاد يجب أن يكون بصيغة YYYY-MM-DD' };
    return { ok: true, data: d };
  }
  // teachers
  if (!d.name || d.name.length < 2) return { ok: false, reason: 'الاسم مطلوب (حرفان على الأقل)' };
  if (!d.username) return { ok: false, reason: 'اسم المستخدم مطلوب' };
  if (!/^[a-z0-9_.-]{3,64}$/.test(d.username.toLowerCase())) return { ok: false, reason: 'اسم المستخدم غير صالح (إنجليزي/أرقام، 3-64)' };
  if (!d.password || d.password.length < 8) return { ok: false, reason: 'كلمة المرور 8 أحرف على الأقل' };
  if (d.password.length > 128) return { ok: false, reason: 'كلمة المرور تتجاوز 128 حرفاً' };
  if (!d.mosqueId) return { ok: false, reason: 'معرّف المسجد مطلوب' };
  return { ok: true, data: d };
}

export async function previewImport(ctx: AuthContext, entity: ImportEntity, csvText: string, fileName?: string): Promise<ImportPreview> {
  const meta = IMPORT_ENTITIES[entity];
  const rows = parseCsv(csvText);
  if (rows.length < 2) throw badRequest('الملف فارغ أو ينقصه صفوف البيانات');
  const headers = normalizeHeaders(rows[0]);
  // توحيد أسماء الأعمدة مع القالب (تجاهل حالة الأحرف)
  const canonical = headers.map((h) => meta.columns.find((c) => c.toLowerCase() === h) ?? h);
  const missing = meta.required.filter((c) => !canonical.includes(c));
  if (missing.length > 0) throw badRequest(`أعمدة ناقصة: ${missing.map((m) => meta.labels[m] ?? m).join('، ')}`);
  const dataRows = rows.slice(1);
  if (dataRows.length > MAX_ROWS) throw badRequest(`عدد الصفوف يتجاوز الحد المسموح (${MAX_ROWS})`);

  const preview: PreviewRow[] = [];
  let valid = 0, duplicates = 0, rejected = 0;
  const usernames = new Set<string>();
  const studentCodes = new Set<string>();

  // المرحلة 1: تحليل كل الصفوف متزامناً وجمع المعرّفات للجلب الدفعي بدل استعلام لكل صف (N+1)
  const parsedRows: { row: number; raw: Record<string, string>; parsed: ReturnType<typeof parseRow> }[] = [];
  const mosqueIds = new Set<string>();
  const halaqahIds = new Set<string>();
  const fileUsernames = new Set<string>();
  const fileStudentCodes = new Set<string>();
  for (let i = 0; i < dataRows.length; i++) {
    const raw: Record<string, string> = {};
    canonical.forEach((h, idx) => { raw[h] = dataRows[i][idx] ?? ''; });
    const parsed = parseRow(entity, raw);
    parsedRows.push({ row: i + 2, raw, parsed });
    if (!parsed.ok) continue;
    if (parsed.data.mosqueId) mosqueIds.add(parsed.data.mosqueId);
    if (entity === 'students' && parsed.data.halaqahId) halaqahIds.add(parsed.data.halaqahId);
    if (entity === 'teachers' && parsed.data.username) fileUsernames.add(parsed.data.username.toLowerCase());
    if (entity === 'students' && parsed.data.studentCode) fileStudentCodes.add(parsed.data.studentCode);
  }
  const [mosques, halaqat, existingUsers, existingStudents] = await Promise.all([
    mosqueIds.size ? db.mosque.findMany({ where: { id: { in: [...mosqueIds] } } }) : Promise.resolve([] as MosqueRow[]),
    halaqahIds.size ? db.halaqah.findMany({ where: { id: { in: [...halaqahIds] } } }) : Promise.resolve([] as HalaqahRow[]),
    fileUsernames.size ? db.user.findMany({ where: { username: { in: [...fileUsernames] } }, select: { username: true } }) : Promise.resolve([] as { username: string }[]),
    fileStudentCodes.size ? db.student.findMany({ where: { studentCode: { in: [...fileStudentCodes] } }, select: { studentCode: true } }) : Promise.resolve([] as { studentCode: string }[]),
  ]);
  const mosqueById = new Map(mosques.map((m) => [m.id, m] as const));
  const halaqahById = new Map(halaqat.map((h) => [h.id, h] as const));
  const existingUsernames = new Set(existingUsers.map((u) => u.username));
  const existingStudentCodes = new Set(existingStudents.map((s) => s.studentCode));

  // المرحلة 2: بناء المعاينة من الذاكرة فقط. كلمات مرور المعلمين لا تُخزَّن ولا تُعرض:
  // تُشفَّر في خانة مستقلة باسم الصف، والنص يُستعاد مفكوكاً وقت التنفيذ فقط
  const secrets: Record<string, string> = {};
  const display: PreviewRow[] = [];
  // أعمدة كلمات المرور لا تُخزَّن ولا تُعرض أبداً (طلاباً كان أو معلمين): تُفرَغ من الصف المخزَّن
  // وتُخفى في المعاينة، وكلمة مرور المعلم تُشفَّر في خانة الأسرار وتُستعاد وقت التنفيذ فقط
  const isSensitive = (k: string) => /pass|كلمة/i.test(k);
  const scrub = (raw: Record<string, string>) => Object.fromEntries(
    Object.entries(raw).map(([k, v]) => [k, isSensitive(k) ? '' : v]));
  const hide = (raw: Record<string, string>) => Object.fromEntries(
    Object.entries(raw).map(([k, v]) => [k, isSensitive(k) && v ? '••••••' : v]));
  for (const { row, raw, parsed } of parsedRows) {
    const stored = scrub(raw);
    const masked = hide(raw);
    if (parsed.ok && entity === 'teachers' && parsed.data.password) secrets[row] = encryptSecret(parsed.data.password);
    if (!parsed.ok) {
      rejected++;
      preview.push({ row, data: stored, status: 'REJECTED', reason: parsed.reason });
      display.push({ row, data: masked, status: 'REJECTED', reason: parsed.reason });
      continue;
    }
    // التحقق من العلاقات والتكرار داخل الملف أولاً
    if (usernames.has(parsed.data.username?.toLowerCase() ?? '')) {
      duplicates++;
      preview.push({ row, data: stored, status: 'DUPLICATE', reason: 'اسم مستخدم مكرر داخل الملف' });
      display.push({ row, data: masked, status: 'DUPLICATE', reason: 'اسم مستخدم مكرر داخل الملف' });
      continue;
    }
    if (entity === 'students' && studentCodes.has(parsed.data.studentCode ?? '')) {
      duplicates++;
      preview.push({ row, data: stored, status: 'DUPLICATE', reason: 'رقم الطالب مكرر داخل الملف' });
      display.push({ row, data: masked, status: 'DUPLICATE', reason: 'رقم الطالب مكرر داخل الملف' });
      continue;
    }
    if (entity === 'teachers') usernames.add(parsed.data.username.toLowerCase());
    if (entity === 'students' && parsed.data.studentCode) studentCodes.add(parsed.data.studentCode);

    // التحقق من وجود المسجد وصحة النطاق
    const mosque = mosqueById.get(parsed.data.mosqueId);
    if (!mosque || mosque.archivedAt) {
      rejected++;
      preview.push({ row, data: stored, status: 'REJECTED', reason: 'المسجد المحدد غير موجود أو مؤرشف' });
      display.push({ row, data: masked, status: 'REJECTED', reason: 'المسجد المحدد غير موجود أو مؤرشف' });
      continue;
    }
    try {
      assertInScope(ctx, { complexId: mosque.complexId, mosqueId: mosque.id });
    } catch {
      rejected++;
      preview.push({ row, data: stored, status: 'REJECTED', reason: 'المسجد خارج نطاق صلاحياتك' });
      display.push({ row, data: masked, status: 'REJECTED', reason: 'المسجد خارج نطاق صلاحياتك' });
      continue;
    }
    if (entity === 'students' && parsed.data.halaqahId) {
      const h = halaqahById.get(parsed.data.halaqahId);
      if (!h || h.archivedAt || h.mosqueId !== mosque.id) {
        rejected++;
        preview.push({ row, data: stored, status: 'REJECTED', reason: 'الحلقة غير موجودة أو لا تتبع المسجد المحدد' });
        display.push({ row, data: masked, status: 'REJECTED', reason: 'الحلقة غير موجودة أو لا تتبع المسجد المحدد' });
        continue;
      }
    }
    // التكرار مقابل قاعدة البيانات (مجموعات جُلبت دفعة واحدة)
    if (entity === 'teachers') {
      if (existingUsernames.has(parsed.data.username.toLowerCase())) {
        duplicates++;
        preview.push({ row, data: stored, status: 'DUPLICATE', reason: 'اسم المستخدم موجود مسبقاً في قاعدة البيانات' });
        display.push({ row, data: masked, status: 'DUPLICATE', reason: 'اسم المستخدم موجود مسبقاً في قاعدة البيانات' });
        continue;
      }
    } else if (parsed.data.studentCode && existingStudentCodes.has(parsed.data.studentCode)) {
      duplicates++;
      preview.push({ row, data: stored, status: 'DUPLICATE', reason: 'رقم الطالب موجود مسبقاً في قاعدة البيانات' });
      display.push({ row, data: masked, status: 'DUPLICATE', reason: 'رقم الطالب موجود مسبقاً في قاعدة البيانات' });
      continue;
    }
    valid++;
    preview.push({ row, data: stored, status: 'VALID' });
    display.push({ row, data: masked, status: 'VALID' });
  }

  const job = await db.importJob.create({
    data: {
      entity,
      fileName: fileName?.slice(0, 200),
      totalRows: dataRows.length,
      createdCount: valid,
      skippedCount: duplicates,
      rejectedCount: rejected,
      status: 'PREVIEW',
      preview: { version: 2, rows: preview, secrets } as never,
      createdBy: ctx.userId,
    },
  });
  return {
    jobId: job.id,
    entity,
    columns: meta.columns,
    labels: meta.labels,
    totalRows: dataRows.length,
    valid, duplicates, rejected,
    // المرفوض والمكرر أولاً حتى يراها المستخدم قبل الصفوف الصالحة عند كثرة الصفوف
    sample: [...display].sort((a, b) => rankOf(b.status) - rankOf(a.status) || a.row - b.row).slice(0, 200),
  };
}

const rankOf = (s: PreviewRow['status']) => (s === 'VALID' ? 0 : s === 'DUPLICATE' ? 1 : 2);

export async function commitImport(ctx: AuthContext, jobId: string) {
  const job = await db.importJob.findUnique({ where: { id: jobId } });
  if (!job) throw notFound('مهمة الاستيراد غير موجودة');
  if (job.createdBy !== ctx.userId && !ctx.permissions.includes('*')) throw badRequest('هذه المهمة أنشأها مستخدم آخر');
  // صلاحية لكل نوع بيانات: استيراد المعلمين ينشئ حسابات ولا يمر عبر صلاحية الاستيراد وحدها
  if (job.entity === 'teachers') requirePermission(ctx, 'teachers:manage');
  // الشكل المخزَّن: حديث {version, rows, secrets} أو مصفوفة قديمة (كلمات مرورها نص صريح من نسخة سابقة)
  const stored = job.preview as unknown;
  const storedShape = Array.isArray(stored)
    ? { rows: stored as PreviewRow[], secrets: {} as Record<string, string> }
    : ((stored ?? { version: 2, rows: [], secrets: {} }) as StoredPreview);
  const validRows = storedShape.rows.filter((r) => r.status === 'VALID');
  if (validRows.length === 0) throw badRequest('لا توجد صفوف صالحة للتنفيذ');
  // المطالبة بالمهمة تحديث شرطي ذري: طلبان متزامنان (ضغطتا زر أو إعادة إرسال) لا ينفذان معاً —
  // كان الفحص (status) ثم التنفيذ يمرران معاً فيتكرر إنشاء الطلاب
  const claimed = await db.importJob.updateMany({
    where: { id: jobId, status: 'PREVIEW', committedAt: null },
    data: { committedAt: new Date() },
  });
  if (claimed.count === 0) {
    throw badRequest(job.committedAt
      ? 'هذه المهمة نُفِّذت أو توقفت أثناء التنفيذ؛ لا تُنفَّذ ثانية لمنع التكرار (أنشئ معاينة جديدة للصفوف المتبقية)'
      : 'تم تنفيذ هذه المهمة مسبقاً');
  }

  const results = { created: 0, rejected: [] as { row: number; reason: string }[] };
  // جلب دفعي واحد للمساجد والحلقات بدل استعلام لكل صف + إعادة فحص النطاق وقت التنفيذ (TOCTOU)
  const commitMosqueIds = [...new Set(validRows.map((r) => r.data.mosqueId).filter(Boolean))];
  const commitHalaqahIds = job.entity === 'students'
    ? [...new Set(validRows.map((r) => r.data.halaqahId).filter(Boolean))]
    : [];
  const [commitMosques, commitHalaqat] = await Promise.all([
    commitMosqueIds.length ? db.mosque.findMany({ where: { id: { in: commitMosqueIds } } }) : Promise.resolve([] as MosqueRow[]),
    commitHalaqahIds.length ? db.halaqah.findMany({ where: { id: { in: commitHalaqahIds } } }) : Promise.resolve([] as HalaqahRow[]),
  ]);
  const mosqueMap = new Map(commitMosques.map((m) => [m.id, m] as const));
  const halaqahMap = new Map(commitHalaqat.map((h) => [h.id, h] as const));

  const report = () => ({
    total: job.totalRows,
    created: results.created,
    skippedDuplicates: job.skippedCount,
    rejectedAtPreview: job.rejectedCount,
    rejectedAtCommit: results.rejected,
  });
  const finish = (status: 'COMMITTED' | 'FAILED') => db.importJob.update({
    where: { id: jobId },
    data: {
      status,
      createdCount: results.created,
      rejectedCount: job.rejectedCount + results.rejected.length,
      report: report() as never,
      // الصفوف المؤقتة (بما فيها الأسرار المشفّرة) تُمحى بعد التنفيذ: لم تعد لازمة
      preview: Prisma.JsonNull,
    },
  });
  try {
    for (const r of validRows) {
      try {
        if (job.entity === 'students') {
          const d = r.data;
          const mosque = mosqueMap.get(d.mosqueId);
          // إعادة فحص النطاق والوجود وقت التنفيذ: الحالة قد تكون تغيّرت بعد المعاينة
          if (!mosque || mosque.archivedAt) throw badRequest('المسجد المحدد غير موجود أو مؤرشف');
          assertInScope(ctx, { complexId: mosque.complexId, mosqueId: mosque.id });
          if (d.halaqahId) {
            const h = halaqahMap.get(d.halaqahId);
            if (!h || h.archivedAt || h.mosqueId !== mosque.id) throw badRequest('الحلقة غير موجودة أو لا تتبع المسجد المحدد');
          }
          const gender = d.gender ? (d.gender.toUpperCase() as Gender) : null;
          const student = await db.student.create({
            data: {
              name: d.name,
              studentCode: d.studentCode || `S${Date.now().toString(36).toUpperCase()}${Math.floor(Math.random() * 1296).toString(36).toUpperCase().padStart(2, '0')}`,
              mosqueId: mosque.id,
              complexId: mosque.complexId,
              halaqahId: d.halaqahId || null,
              birthDate: d.birthDate ? new Date(d.birthDate) : null,
              gender,
              notes: d.notes || null,
            },
          });
          if (d.halaqahId) {
            await db.enrollment.create({ data: { studentId: student.id, halaqahId: d.halaqahId } });
          }
          results.created++;
        } else {
          const { createTeacher } = await import('./people');
          await createTeacher(ctx, {
            name: r.data.name,
            username: r.data.username.toLowerCase(),
            password: storedShape.secrets[r.row] ? decryptSecret(storedShape.secrets[r.row]) : r.data.password,
            phone: r.data.phone || null,
            employeeNo: r.data.employeeNo || null,
            specialization: r.data.specialization || null,
            mosqueId: r.data.mosqueId,
          });
          results.created++;
        }
      } catch (err) {
        // لا تسريب لرسائل الأخطاء الداخلية: رسائل ApiError المقصودة فقط، وما عداه يُعمَّم ويُسجل خادمياً
        if (!(err instanceof ApiError) && !(err instanceof PrismaClientKnownRequestError)) {
          console.error('[import] commit row failed', { row: r.row, err });
        }
        const reason = err instanceof ApiError
          ? err.message
          : err instanceof PrismaClientKnownRequestError && err.code === 'P2002'
            ? 'قيمة مكررة: تعارض تفرد في قاعدة البيانات'
            : 'خطأ غير متوقع أثناء إنشاء السجل — تجاوز الصف أو أعد المحاولة';
        results.rejected.push({ row: r.row, reason });
      }
    }
  } catch (err) {
    // عطل خارج الصفوف (قاعدة البيانات مثلاً): تُسجَّل المهمة فاشلة بصفوفها المنفَّذة ولا تُرك في «قيد التنفيذ»
    await finish('FAILED').catch(() => {});
    throw err;
  }
  await finish('COMMITTED');
  return report();
}

export async function getImportReport(ctx: AuthContext, jobId: string) {
  const job = await db.importJob.findUnique({ where: { id: jobId } });
  if (!job) throw notFound('مهمة الاستيراد غير موجودة');
  if (job.createdBy !== ctx.userId && !ctx.permissions.includes('*')) throw notFound('مهمة الاستيراد غير موجودة');
  // الصفوف المؤقتة لا تُعاد للعميل (تحوي بيانات الملف الخام) — التقرير هو المطلوب
  const { preview, ...rest } = job;
  return rest;
}
