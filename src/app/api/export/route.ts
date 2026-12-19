// تصدير CSV من قاعدة البيانات حسب النطاق والفلاتر — لا يعتمد على المتصفح
import { NextRequest, NextResponse } from 'next/server';
import { handle, dateParam, enumParam } from '@/server/api';
import { requireAuth, requirePermission } from '@/server/rbac';
import { listStudents, listTeachers } from '@/server/modules/people';
import { listSessions, listAttendance } from '@/server/modules/learning';
import { listExams } from '@/server/modules/exams';
import { toCsv } from '@/server/csv';
import { exportColumnsFor, EXPORT_COLUMNS, type ExportEntity } from '@/server/modules/settings';
import { surahName } from '@/lib/format';
import { badRequest } from '@/server/errors';
import type { ExamKind } from '@prisma/client';

/** سقف أمان للتصدير: يحمي الذاكرة والاستجابة من جلب غير محدود */
const MAX_EXPORT_ROWS = 50_000;

/** الكيانات القابلة للتصدير والصلاحية اللازمة لكل منها */
const ENTITY_PERMISSION: Record<ExportEntity, string> = {
  students: 'students:read', teachers: 'teachers:read', sessions: 'sessions:read', attendance: 'attendance:read',
  'exam-results': 'exams:read',
};

const EXAM_KINDS = ['MONTHLY', 'FINAL', 'PLACEMENT'] as const satisfies readonly ExamKind[];

const GENDER_LABEL: Record<string, string> = { MALE: 'ذكر', FEMALE: 'أنثى' };
const SESSION_TYPE_LABEL: Record<string, string> = { MEMORIZE: 'حفظ', REVIEW: 'مراجعة', TALQEEN: 'تلقين' };
const SESSION_GRADE_LABEL: Record<string, string> = { EXCELLENT: 'ممتاز', VERY_GOOD: 'جيد جداً', GOOD: 'جيد', FAIR: 'مقبول', NEEDS_WORK: 'يحتاج عمل' };
const ATTENDANCE_STATUS_LABEL: Record<string, string> = { PRESENT: 'حاضر', ABSENT: 'غائب', LATE: 'متأخر', EXCUSED: 'بعذر' };
const EXAM_KIND_LABEL: Record<string, string> = { MONTHLY: 'شهري', FINAL: 'نهائي', PLACEMENT: 'تحديد مستوى' };

type ExportRow = Record<string, unknown>;
type Cell = string | number | null | undefined;
/** أي قيمة تُصبح خلية CSV: رقماً كما هو، والفارغة نصاً فارغاً، وما عداه نصاً */
const toCell = (v: unknown): Cell => (typeof v === 'number' ? v : v == null ? '' : String(v));
/** تاريخ فقط (YYYY-MM-DD): القيم المادية مخزَّنة منتصف ليل UTC فلا تنزاح المنطقة الزمنية */
const day = (d: unknown): string => (d instanceof Date || typeof d === 'string' ? new Date(d).toISOString().slice(0, 10) : '');
const yesNo = (v: unknown): string => (v ? 'نعم' : 'لا');
const label = (map: Record<string, string>, v: unknown): string => map[String(v)] ?? '';

/** كيف تُستخرج قيمة كل عمود من صف الكيان — نفس المفاتيح المعروضة في إعدادات التصدير */
const COLUMN_VALUE: Record<ExportEntity, Record<string, (row: ExportRow) => unknown>> = {
  students: {
    studentCode: (r) => r.studentCode,
    name: (r) => r.name,
    mosqueName: (r) => r.mosqueName,
    halaqahName: (r) => r.halaqahName ?? '',
    levelName: (r) => r.levelName ?? '',
    gender: (r) => label(GENDER_LABEL, r.gender),
    birthDate: (r) => day(r.birthDate),
    notes: (r) => (r.notes == null ? '' : String(r.notes)),
  },
  teachers: {
    name: (r) => r.name,
    phone: (r) => r.phone ?? '',
    employeeNo: (r) => r.employeeNo ?? '',
    specialization: (r) => r.specialization ?? '',
    halaqahNames: (r) => ((r.halaqat as { name: string }[] | undefined) ?? []).map((h) => h.name).join('، '),
    isActive: (r) => yesNo(r.isActive),
  },
  sessions: {
    date: (r) => day(r.date),
    studentCode: (r) => r.studentCode ?? '',
    studentName: (r) => r.studentName,
    halaqahName: (r) => r.halaqahName ?? '',
    teacherName: (r) => r.teacherName ?? '',
    type: (r) => label(SESSION_TYPE_LABEL, r.type),
    surahNumber: (r) => (r.surahNumber == null ? '' : Number(r.surahNumber)),
    fromAyah: (r) => (r.fromAyah == null ? '' : Number(r.fromAyah)),
    toAyah: (r) => (r.toAyah == null ? '' : Number(r.toAyah)),
    ayahCount: (r) => (r.ayahCount == null ? '' : Number(r.ayahCount)),
    grade: (r) => label(SESSION_GRADE_LABEL, r.grade),
    mistakesCount: (r) => (r.mistakesCount == null ? '' : Number(r.mistakesCount)),
  },
  attendance: {
    date: (r) => day(r.date),
    studentCode: (r) => r.studentCode ?? '',
    studentName: (r) => r.studentName,
    halaqahName: (r) => r.halaqahName ?? '',
    status: (r) => label(ATTENDANCE_STATUS_LABEL, r.status),
  },
  'exam-results': {
    date: (r) => day(r.date),
    studentCode: (r) => r.studentCode ?? '',
    studentName: (r) => r.studentName,
    halaqahName: (r) => r.halaqahName ?? '',
    kind: (r) => label(EXAM_KIND_LABEL, r.kind),
    fromSurah: (r) => (r.fromSurah == null ? '' : surahName(Number(r.fromSurah))),
    toSurah: (r) => (r.toSurah == null ? '' : surahName(Number(r.toSurah))),
    score: (r) => (r.score == null ? '' : Number(r.score)),
    result: (r) => (r.score == null ? 'لم تُرصد' : Number(r.score) >= 60 ? 'ناجح' : 'لم يجتز'),
    examinerName: (r) => r.examinerName ?? '',
    notes: (r) => (r.notes == null ? '' : String(r.notes)),
  },
};

/** جلب كل الصفوف دفعة دفعة — التصدير الكامل لا يقف عند أول 100 صف */
async function fetchAll<T>(fetchPage: (skip: number, take: number) => Promise<{ items: T[]; total: number }>): Promise<T[]> {
  const take = 500;
  const out: T[] = [];
  let skip = 0;
  for (;;) {
    const page = await fetchPage(skip, take);
    out.push(...page.items);
    skip += page.items.length;
    if (out.length > MAX_EXPORT_ROWS) {
      throw badRequest(`نتائج التصدير تتجاوز الحد المسموح (${MAX_EXPORT_ROWS.toLocaleString('en')} صف) — ضيّق الفلاتر أو نطاق التصدير`);
    }
    if (page.items.length === 0 || out.length >= page.total) break;
  }
  return out;
}

function isExportEntity(v: string | null): v is ExportEntity {
  return !!v && v in EXPORT_COLUMNS;
}

export async function GET(req: NextRequest) {
  return handle(async () => {
    const ctx = await requireAuth(req);
    const url = req.nextUrl;
    const entity = url.searchParams.get('entity');
    if (!isExportEntity(entity)) {
      throw badRequest(`نوع التصدير غير معروف؛ المتاح: ${Object.keys(EXPORT_COLUMNS).join('، ')}`);
    }
    requirePermission(ctx, ENTITY_PERMISSION[entity]);
    // تواريخ حقيقية فقط (YYYY-MM-DD): قيمة غير صالحة كانت تصل استعلام Prisma فيرمّي 500
    const from = dateParam(url, 'from');
    const to = dateParam(url, 'to');

    let rows: ExportRow[];
    if (entity === 'students') {
      rows = await fetchAll((skip, take) => listStudents(ctx, {
        page: 1, pageSize: take, skip, take,
        q: url.searchParams.get('q') ?? undefined,
        mosqueId: url.searchParams.get('mosqueId') ?? undefined,
        halaqahId: url.searchParams.get('halaqahId') ?? undefined,
        includeArchived: false,
      }));
    } else if (entity === 'teachers') {
      rows = await fetchAll((skip, take) => listTeachers(ctx, { page: 1, pageSize: take, skip, take, includeArchived: false }));
    } else if (entity === 'sessions') {
      rows = await fetchAll((skip, take) => listSessions(ctx, {
        page: 1, pageSize: take, skip, take,
        halaqahId: url.searchParams.get('halaqahId') ?? undefined,
        studentId: url.searchParams.get('studentId') ?? undefined,
        from, to,
      }));
    } else if (entity === 'attendance') {
      rows = await fetchAll((skip, take) => listAttendance(ctx, {
        page: 1, pageSize: take, skip, take,
        halaqahId: url.searchParams.get('halaqahId') ?? undefined,
        studentId: url.searchParams.get('studentId') ?? undefined,
        from, to,
      }));
    } else {
      // نتائج الاختبارات: نفس فلاتر شاشة الاختبارات (حلقة/نوع/فترة) — الدرجة والنتيجة بالحكم نفسه (60 ناجح)
      rows = await fetchAll((skip, take) => listExams(ctx, {
        page: 1, pageSize: take, skip, take,
        halaqahId: url.searchParams.get('halaqahId') ?? undefined,
        kind: enumParam(url, 'kind', EXAM_KINDS),
        from, to,
      }));
    }

    // الأعمدة من إعدادات التصدير (القيم الفعالة داخل النطاق) بترتيب اختيار المستخدم
    const keys = await exportColumnsFor(ctx, entity);
    const labels = new Map(EXPORT_COLUMNS[entity].map((c) => [c.key, c.label]));
    const getters = COLUMN_VALUE[entity];
    const out: Cell[][] = [keys.map((k) => labels.get(k) ?? k)];
    for (const row of rows) out.push(keys.map((k) => toCell(getters[k]?.(row))));

    const csv = '\uFEFF' + toCsv(out); // BOM لدعم العربية في Excel
    const stamp = new Date().toISOString().slice(0, 10);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        'content-type': 'text/csv; charset=utf-8',
        'content-disposition': `attachment; filename="${entity}-${stamp}.csv"`,
      },
    });
  });
}
