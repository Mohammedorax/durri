// وحدة الشهادات: إصدار شهادات الطلاب بأرقام تسلسلية فريدة + الطباعة الرسمية
import { db } from '@/lib/db';
import { badRequest, notFound } from '@/server/errors';
import { AuthContext, assertInScope, scopeFilter } from '@/server/rbac';
import { Prisma, CertificateKind, Grade } from '@prisma/client';

export interface CertificateListArgs {
  q?: string;
  studentId?: string; kind?: CertificateKind;
  /** الشهادات الملغاة لا تظهر إلا بطلب صريح */
  includeCancelled?: boolean;
  sort?: string; order?: 'asc' | 'desc'; // الفرز الخادمي (المسار يقيد المفاتيح)
  page: number; pageSize: number; skip: number; take: number;
}

export async function listCertificates(ctx: AuthContext, args: CertificateListArgs) {
  const where: Prisma.CertificateWhereInput = {
    ...scopeFilter(ctx),
    // الملغاة تخرج من القائمة والعدادات معاً (المجموعات أدناه تُحسب من المرشِّح نفسه)
    ...(args.includeCancelled ? {} : { cancelledAt: null }),
    ...(args.studentId ? { studentId: args.studentId } : {}),
    ...(args.kind ? { kind: args.kind } : {}),
    ...(args.q
      ? { student: { OR: [{ name: { contains: args.q, mode: 'insensitive' } }, { studentCode: { contains: args.q, mode: 'insensitive' } }] } }
      : {}),
  };
  const [items, total, byKind] = await Promise.all([
    db.certificate.findMany({
      where,
      // الفرز الخادمي: issuedAt/createdAt فقط — الافتراضي الأحدث إصداراً أولاً
      orderBy: args.sort ? ({ [args.sort]: args.order ?? 'desc' } as Prisma.CertificateOrderByWithRelationInput) : { issuedAt: 'desc' },
      skip: args.skip, take: args.take,
      include: {
        student: { select: { id: true, name: true, studentCode: true } },
        exam: { select: { id: true, date: true, kind: true } },
      },
    }),
    db.certificate.count({ where }),
    db.certificate.groupBy({ by: ['kind'], _count: { _all: true }, where }),
  ]);
  return {
    items: items.map((r) => ({
      id: r.id, serial: r.serial, kind: r.kind, title: r.title,
      studentId: r.studentId, studentName: r.student.name, studentCode: r.student.studentCode,
      juzCount: r.juzCount, grade: r.grade, note: r.note,
      examId: r.examId, examDate: r.exam?.date ?? null,
      issuedAt: r.issuedAt, cancelledAt: r.cancelledAt,
    })),
    total, page: args.page, pageSize: args.pageSize,
    summary: Object.fromEntries(byKind.map((k) => [k.kind, k._count._all])),
  };
}

/** معرّف ثابت لقفل تسلسل الشهادات (يختلف عن أي قفل استشاري آخر في النظام) */
const SERIAL_LOCK_ID = 7_265_641;

/**
 * الرقم التسلسلي التالي داخل معاملة قيد القفل الاستشاري:
 * إصدارَان متزامنان كانا يحسبان count+1 نفسه فيتعارض أحدهما (P2002)، والحساب بالعدد
 * كان يعيد استخدام رقم شهادة محذوفة. الآن: أعلى رقم موجود + 1، ولا يُعاد استخدام رقم أبداً.
 */
async function nextSerial(tx: Prisma.TransactionClient, year: number): Promise<string> {
  // القفل حتى نهاية المعاملة: الإصدارات المتزامنة تصطف ولا تقرأ رقماً قبل تثبيت سابقه
  // $executeRaw لا $queryRaw: القفل يعيد عمود void ولا يمكن فكّه في $queryRaw (P2010 كان يُفشل كل إصدار)
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${SERIAL_LOCK_ID}::bigint)`;
  const prefix = `CT-${year}-`;
  const rows = await tx.$queryRaw<{ serial: string }[]>`
    SELECT "serial" FROM "Certificate"
    WHERE "serial" LIKE ${`${prefix}%`}
    ORDER BY length("serial") DESC, "serial" DESC LIMIT 1`;
  const last = rows[0]?.serial ?? '';
  const lastNum = last ? Number(last.slice(prefix.length)) : 0;
  return `${prefix}${String((Number.isFinite(lastNum) ? lastNum : 0) + 1).padStart(5, '0')}`;
}

export async function issueCertificate(ctx: AuthContext, input: {
  studentId: string; kind: CertificateKind; title?: string | null;
  juzCount?: number | null; grade?: Grade | null; examId?: string | null; note?: string | null;
}) {
  const student = await db.student.findUnique({ where: { id: input.studentId } });
  if (!student || student.archivedAt) throw badRequest('الطالب غير موجود أو مؤرشف');
  assertInScope(ctx, { complexId: student.complexId, mosqueId: student.mosqueId });
  if (input.examId) {
    const exam = await db.exam.findUnique({
      where: { id: input.examId }, select: { studentId: true, mosqueId: true, complexId: true },
    });
    if (!exam) throw badRequest('الاختبار المرجعي غير موجود');
    // الاختبار المرجعي يخص الطالب نفسه ويقع داخل النطاق: كان يُقبل معرّف أي اختبار في النظام
    if (exam.studentId !== input.studentId) throw badRequest('الاختبار المرجعي لا يخص هذا الطالب');
    assertInScope(ctx, { complexId: exam.complexId, mosqueId: exam.mosqueId });
  }
  if (input.kind === 'JUZ' && !input.juzCount) throw badRequest('شهادة الجزء تتطلب عدد الأجزاء');
  const year = new Date().getFullYear();
  return db.$transaction(async (tx) => {
    const serial = await nextSerial(tx, year);
    return tx.certificate.create({
      data: {
        serial,
        studentId: input.studentId,
        kind: input.kind,
        title: input.title ?? undefined,
        juzCount: input.juzCount ?? undefined,
        grade: input.grade ?? undefined,
        examId: input.examId ?? undefined,
        note: input.note ?? undefined,
        mosqueId: student.mosqueId,
        complexId: student.complexId,
      },
    });
  });
}

/** إلغاء شهادة: حذف ناعم يحفظ الرقم التسلسلي من إعادة الاستخدام ويبقي أثر الإصدار قابلاً للتتبع */
export async function cancelCertificate(ctx: AuthContext, id: string) {
  const cert = await db.certificate.findUnique({ where: { id } });
  if (!cert) throw notFound('الشهادة غير موجودة');
  assertInScope(ctx, { complexId: cert.complexId, mosqueId: cert.mosqueId });
  if (cert.cancelledAt) throw badRequest('الشهادة ملغاة مسبقاً');
  const cancelledAt = new Date();
  await db.certificate.update({ where: { id }, data: { cancelledAt } });
  return { id: cert.id, serial: cert.serial, cancelledAt };
}

export async function getCertificateForPrint(ctx: AuthContext, id: string) {
  const cert = await db.certificate.findUnique({
    where: { id },
    include: {
      student: {
        select: {
          name: true, studentCode: true, birthDate: true,
          mosque: { select: { name: true, complex: { select: { name: true } } } },
          halaqah: { select: { name: true, teacher: { include: { user: { select: { name: true } } } } } },
        },
      },
      exam: { select: { date: true, kind: true, score: true } },
    },
  });
  if (!cert) throw notFound('الشهادة غير موجودة');
  assertInScope(ctx, { complexId: cert.complexId, mosqueId: cert.mosqueId });
  // الملغاة تبقى قابلة للطباعة للمعاينة مع وسم الإلغاء: حذفها يخفي الخطأ ولا يصححه
  return cert;
}
