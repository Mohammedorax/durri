/**
 * بذور محاكاة واقعية: سنة تحفيظ كاملة لمجمع «النور التعليمي».
 * الاستخدام: bun scripts/seed-realistic.ts [--force]
 * واقعية بشرية: أسماء عربية طبيعية، جودة متفاوتة لكل طالب، تغيبات موسمية (رمضان/الصيف)،
 * غيابات متسلسلة بأعذار، تسميع متقدم آلي، اختبارات شهرية/نهائية/تحديد مستوى، رواتب 13 شهراً،
 * شهادات إتمام أجزاء وختمة، أنشطة ومسابقات منتهية ومرتقبة، إشعارات بأحوال قراءة مختلفة.
 */
import { PrismaClient } from '@prisma/client';
import { randomBytes, scrypt } from 'node:crypto';

const db = new PrismaClient();
const FORCE = process.argv.includes('--force');
const TODAY = new Date(); // اليوم الفعلي — مركز المتابعة يعتمد حدود UTC
const DAY = 24 * 60 * 60 * 1000;
const Y = TODAY.getUTCFullYear();

function hashPassword(password: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const salt = randomBytes(16);
    scrypt(password.normalize('NFKC'), salt, 64, { N: 16384, r: 8, p: 1 }, (err, key) => {
      if (err) reject(err); else resolve(`s2$16384$8$1$${salt.toString('hex')}$${key.toString('hex')}`);
    });
  });
}
/** عشوائية قابلة للتكرار — إعادة تشغيل السكربت تنتج السنة نفسها */
function mulberry32(a: number) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rng = mulberry32(1447);
const pick = <T,>(arr: T[]): T => arr[Math.floor(rng() * arr.length)];
const d = (y: number, m: number, day: number) => new Date(Date.UTC(y, m - 1, day)); // 1-based month
const inRamadan = (dt: Date) => dt >= d(2026, 2, 18) && dt <= d(2026, 3, 19);
const inSummer = (dt: Date) => dt >= d(2026, 6, 20) && dt <= d(2026, 8, 25);
const b = (chance: number) => rng() < chance;

// ─── أسماء عربية واقعية (تفرد كامل عبر مزج محكم) ───
const MALE_FIRST = ['محمد','أحمد','عبدالله','عبدالرحمن','فهد','سلطان','خالد','بندر','تركي','نايف','سعود','ريان','يوسف','إبراهيم','صالح','مازن','زياد','عمار','أنس','معاذ','عبدالعزيز','نواف','مشعل','فارس','طلال','رائد','وليد','حسن','حنظلة','مهند','سيف','خازم','غامض','سنان','بدر','عابد','سامي','منصور','هاني','مروان'];
const FEMALE_FIRST = ['سارة','مريم','نورة','جواهر','لمى','ريم','دانة','أمل','هند','لطيفة','شهد','ريما','جود','منيرة','غادة','أسماء','بتول','رقية','فريدة','سما','لين','متعب','إيمان','رغد'];
const MID_M = ['بن محمد','بن سالم','بن ناصر','بن عايض','بن غرمان','بن سعد','بن علي','بن حمود','بن عبدالرحمن','بن مساعد','بن فهد','بن سلطان','بن مازن','بن يوسف','بن خالد','بن عوض'];
const FAMILIES = ['الحربي','القحطاني','العتيبي','الدوسري','الشمري','الغامدي','الزهراني','السبيعي','المطيري','البلوي','العنزي','الرشيد','الخالدي','السلمي','الجهشي','الحمد','الثقفي','المالكي','النجار','باوزير','السديس','الشهري','الأحمدي','القاسم'];
const SESSION_NOTES = ['إتقان جيد، ردده في الغد قبل الجديد','','','',' ','','','','تجويد ممتاز مد الحروف صحيح','','يحتاج تثبيت المخارج','','أعاد الورد كاملاً بعد ترديد','','تقدم ملحوظ هذا الأسبوع','','لم يكمل الورد، أُرجئ للسبت','',''];
const ABSENT_NOTES = ['إذن مرضي','سفر مع الأسرة','بعذر ولي الأمر','ظرف عائلي طارئ','مرض']
const LATE_NOTES = ['تأخر بسبب النقل','','','','','','','','','', ''];
const EXCUSED_NOTES = ['بعذر ولي الأمر','','','','حضور دورة قصيرة'];

async function main() {
  if (!process.env.DATABASE_URL?.includes('localhost') && !process.env.DATABASE_URL?.includes('127.0.0.1')) {
    if (!FORCE) { console.error('رفض: DATABASE_URL ليس محلياً. مرر --force صراحة للإنتاج.'); process.exit(1); }
  }
  const marker = await db.setting.findFirst({ where: { key: 'platform.demoData' } });
  if (marker && !FORCE) { console.log('البذور مزروعة مسبقاً — استخدم --force لإعادة الزرع.'); process.exit(0); }

  // ═══ تنظيف كامل بالترتيب العكسي للعلاقات (يُبقي مدير النظام admin) ═══
  const admin = await db.user.findUniqueOrThrow({ where: { username: 'admin' } });
  for (const t of ['auditLog','staffSession','loginAttempt','notification','guardianNotice','guardianToken','guardianSession',
    'activityParticipant','activity','certificate','exam','teacherSalary','planItem','attendanceRecord','recitationSession',
    'enrollment','student','halaqah','level','guardianStudent','guardian','teacher','importJob','fieldConfig','setting']) {
    await (db as any)[t].deleteMany();
  }
  await db.roleAssignment.deleteMany({});
  await db.user.deleteMany({ where: { username: { not: 'admin' } } });
  await db.mosque.deleteMany({});
  await db.complex.deleteMany({});
  await db.roleAssignment.create({ data: { userId: admin.id, role: 'ADMIN' } });

  // ═══ المجمع والمساجد والمستويات ═══
  const complex = await db.complex.create({ data: {
    name: 'مجمع النور التعليمي', code: 'NUR-EDU-1447', address: 'الرياض — حي النرجس، طريق أنس بن مالك', phone: '0114956870' } });
  const mosqueDefs = [
    { name: 'مسجد الرحمة', address: 'حي المروج — شارع ابن رضوان' },
    { name: 'مسجد الفرقان', address: 'حي النرجس — شارع العنقاء' },
    { name: 'مسجد الأنصار', address: 'حي الياسمين — شارع مكة' },
  ];
  const mosques: any[] = [];
  for (const m of mosqueDefs) mosques.push(await db.mosque.create({ data: { complexId: complex.id, name: m.name, address: m.address } }));
  const levels: any[] = [];
  for (const lv of [['التأسيسي', 1], ['المتوسط', 2], ['المتقدم', 3]] as const) {
    levels.push(await db.level.create({ data: { complexId: complex.id, name: lv[0], orderIndex: lv[1] } }));
  }

  // ═══ المستخدمون ═══
  const pass = await hashPassword('Tahfiz#2026');
  const mkUser = (username: string, name: string, extra: object = {}) =>
    db.user.create({ data: { username, name, passwordHash: pass, phone: '05' + String(50000000 + Math.floor(rng() * 40000000)), ...extra } });
  const uAdmin = await mkUser('demo_admin', 'عبدالعزيز بن ناصر الدوسري');
  await db.roleAssignment.create({ data: { userId: uAdmin.id, role: 'ADMIN' } });
  const uManager = await mkUser('demo_manager', 'سعد بن محمد العتيبي', { email: 'manager@nur-edu.sa' });
  await db.roleAssignment.create({ data: { userId: uManager.id, role: 'COMPLEX_MANAGER', complexId: complex.id } });
  const uSupervisor = await mkUser('demo_supervisor', 'ماهر بن سعيد القرني');
  await db.roleAssignment.create({ data: { userId: uSupervisor.id, role: 'MOSQUE_SUPERVISOR', mosqueId: mosques[0].id } });

  const teacherDefs = [
    { username: 'demo_teacher', name: 'الشيخ خالد بن سليمان المطيري', spec: 'تجويد وإقراء', emp: 'T-1001', hire: d(2019, 9, 1), mosque: 0 },
    { username: 'mhammad_alomari', name: 'محمد بن حمود العمري', spec: 'حفظ ومراجعة', emp: 'T-1002', hire: d(2021, 2, 15), mosque: 0 },
    { username: 'salem_alshahri', name: 'سالم بن قايد الشهري', spec: 'حفظ ومراجعة', emp: 'T-1003', hire: d(2020, 10, 3), mosque: 0 },
    { username: 'abdulaziz_alsakni', name: 'عبدالعزيز بن راشد السكني', spec: 'إقراء وقراءات', emp: 'T-1004', hire: d(2018, 11, 20), mosque: 1 },
    { username: 'fahd_alhazli', name: 'فهد بن علي الهذلي', spec: 'حفظ', emp: 'T-1005', hire: d(2022, 6, 10), mosque: 1 },
    { username: 'yousef_almansuri', name: 'يوسف بن زيد المنصوري', spec: 'تجويد', emp: 'T-1006', hire: d(2023, 1, 8), mosque: 1 },
    { username: 'nura_altuwaili', name: 'نورة سعيد الطويل', spec: 'تجويد وإقراء', emp: 'T-2001', hire: d(2020, 3, 1), mosque: 2 },
    { username: 'amal_alhamad', name: 'أمل خالد الحمد', spec: 'حفظ', emp: 'T-2002', hire: d(2021, 8, 22), mosque: 2 },
    { username: 'fatima_alnajjar', name: 'فاطمة عبدالرحمن النجار', spec: 'حفظ ومراجعة', emp: 'T-2003', hire: d(2019, 5, 17), mosque: 2 },
  ];
  const teachers: any[] = [];
  for (const t of teacherDefs) {
    const u = await mkUser(t.username, t.name);
    await db.roleAssignment.create({ data: { userId: u.id, role: 'TEACHER', mosqueId: mosques[t.mosque].id } });
    const prof = await db.teacher.create({ data: { userId: u.id, employeeNo: t.emp, specialization: t.spec, hireDate: t.hire } });
    teachers.push({ prof, user: u, mosqueIdx: t.mosque });
  }

  // ═══ الحلقات ═══
  const halaqahDefs = [
    { name: 'حلقة معاذ بن جبل', mosque: 0, gender: 'MALE', days: [0, 1, 2, 3, 4], time: '16:00', cap: 18, level: 1, color: '#0d9488' },
    { name: 'حلقة عبدالله بن عمر', mosque: 0, gender: 'MALE', days: [0, 2, 4], time: '17:30', cap: 15, level: 2, color: '#d97706' },
    { name: 'حلقة أبي بن كعب', mosque: 0, gender: 'MALE', days: [0, 1, 2, 3, 4], time: '19:15', cap: 20, level: 3, color: '#7c3aed' },
    { name: 'حلقة عبدالله بن مسعود', mosque: 1, gender: 'MALE', days: [0, 1, 2, 3, 4], time: '16:00', cap: 18, level: 1, color: '#0284c7' },
    { name: 'حلقة سعد بن أبي وقاص', mosque: 1, gender: 'MALE', days: [0, 2, 4], time: '18:00', cap: 16, level: 2, color: '#dc2626' },
    { name: 'حلقة أنس بن مالك', mosque: 1, gender: 'MALE', days: [0, 1, 3, 4], time: '19:00', cap: 14, level: 3, color: '#059669' },
    { name: 'حلقة عائشة بنت أبي بكر', mosque: 2, gender: 'FEMALE', days: [0, 1, 2, 3, 4], time: '16:30', cap: 18, level: 1, color: '#b45309' },
    { name: 'حلقة خديجة الكبرى', mosque: 2, gender: 'FEMALE', days: [0, 2, 4], time: '17:45', cap: 16, level: 2, color: '#6d28d9' },
    { name: 'حلقة حفصة بنت عمر', mosque: 2, gender: 'FEMALE', days: [0, 1, 2, 3, 4], time: '19:00', cap: 15, level: 3, color: '#475569' },
  ];
  const halaqat: any[] = [];
  for (let i = 0; i < halaqahDefs.length; i++) {
    const h = halaqahDefs[i];
    const rec = await db.halaqah.create({ data: {
      mosqueId: mosques[h.mosque].id, name: h.name, capacity: h.cap, teacherId: teachers[i].prof.id,
      levelId: levels[h.level - 1].id, gender: h.gender as never, color: h.color,
      schedule: { days: h.days, time: h.time } as never,
    } });
    halaqat.push({ rec, ...h, teacher: teachers[i] });
  }

  // ═══ الطلاب: 84 — أسماء فريدة، أعمار 8-18، جودة متفاوتة ═══
  const usedNames = new Set<string>();
  function studentName(gender: 'MALE' | 'FEMALE'): string {
    for (let tries = 0; tries < 60; tries++) {
      const first = gender === 'MALE' ? pick(MALE_FIRST) : pick(FEMALE_FIRST);
      const mid = gender === 'MALE' ? pick(MID_M) : 'بن عبدالعزيز';
      const fam = pick(FAMILIES);
      const full = gender === 'MALE' ? `${first} ${mid} ${fam}` : `${first} عبدالعزيز ${fam}`;
      if (!usedNames.has(full)) { usedNames.add(full); return full; }
    }
    return `طالب ${usedNames.size + 1}`;
  }
  const QUALITY_NOTES = ['متفوق في الحفظ، مرشح لمسابقة المجمع','','','','','','','','يحتاج متابعة الواجبات المنزلية','','','انتقل من مسجد آخر في رجب','','','','خجول في التسميع الجماعي، تحسن ملحوظ مؤخراً'];
  const studentsPerH = [12, 10, 11, 12, 9, 8, 11, 10, 9]; // المجموع 92؟ مجموع: 12+10+11+12+9+8+11+10+9 = 92
  const allStudents: { rec: { id: string; name: string; mosqueId: string; complexId: string }; hIdx: number; q: number; enrolled: Date; archived: Date | null; surah: number; ayah: number; pace: number }[] = [];
  let codeN = 0;
  const MEMO_NOTES_BEFORE = ['جزء عم', 'جزءان', 'ثلاثة أجزاء', 'خمسة أجزاء', 'لا شيء — مبتدئ', 'نصف جزء'];
  for (let hIdx = 0; hIdx < halaqat.length; hIdx++) {
    const h = halaqat[hIdx];
    for (let n = 0; n < studentsPerH[hIdx]; n++) {
      const gender = h.gender as 'MALE' | 'FEMALE';
      const name = studentName(gender);
      codeN++;
      const age = 8 + Math.floor(rng() * 10);
      const q = 0.80 + rng() * 0.19; // نطاق الجودة البشري
      const enrollMonthsAgo = 2 + Math.floor(rng() * 11);
      const enrolled = new Date(TODAY.getTime() - enrollMonthsAgo * 30 * DAY);
      // 4 طلاب مؤرشفون (ترك/انتقل) — حضر جزءاً من السنة ثم انقطع
      const archived = codeN % 23 === 7 && codeN < 60 ? new Date(TODAY.getTime() - (30 + rng() * 120) * DAY) : null;
      const rec = await db.student.create({ data: {
        name, studentCode: `1447-${String(codeN).padStart(3, '0')}`,
        birthDate: new Date(Date.UTC(Y - age, Math.floor(rng() * 12), 1 + Math.floor(rng() * 27))),
        gender, mosqueId: mosques[h.mosque].id, complexId: complex.id,
        halaqahId: archived ? null : h.rec.id, levelId: levels[h.level - 1].id,
        archivedAt: archived, notes: rng() < 0.3 ? pick(QUALITY_NOTES) : null,
        customFields: { memorizedBefore: pick(MEMO_NOTES_BEFORE) } as never,
        createdAt: enrolled,
      } });
      await db.enrollment.create({ data: { studentId: rec.id, halaqahId: h.rec.id, enrolledAt: enrolled, leftAt: archived } });
      // مؤشر الحفظ الحالي: التقدم أسبوعياً من جزء عم صعوداً (سور 114 → 1)
      const progress = Math.floor((1 - q) * 40 + rng() * 25); // كلما زادت الجودة قلَّ ما بقي
      allStudents.push({ rec, hIdx, q, enrolled, archived, surah: 114 - Math.floor(progress / 8), ayah: 1 + Math.floor(rng() * 6), pace: 0.5 + q * 0.45 });
    }
  }

  // ═══ سنة الحضور والتسميع ═══
  const start = d(Y - 1, 12, 10);
  const end = d(Y, 12, 10);
  const NO_TODAY = new Set([2, 5, 7]); // حلقات لم تسجل حضور اليوم — تُغذي مركز المتابعة
  const sickUntil = new Map<string, Date>();
  const attBatch: { halaqahId: string; studentId: string; date: Date; status: string; note: string | null; recordedBy: string }[] = [];
  const sesBatch: { studentId: string; halaqahId: string; teacherId: string; date: Date; type: string; surahNumber: number; fromAyah: number; toAyah: number; ayahCount: number; grade: string | null; mistakesCount: number; notes: string | null; createdBy: string }[] = [];
  for (const st of allStudents) {
    const h = halaqat[st.hIdx];
    if (st.archived && st.archived < start) continue;
    for (let ts = start.getTime(); ts <= end.getTime(); ts += DAY) {
      const dt = new Date(ts);
      if (st.enrolled > dt) continue;
      if (st.archived && dt >= st.archived) break;
      if (!h.days.includes(dt.getUTCDay())) continue;
      const isToday = dt.getTime() === end.getTime();
      if (isToday && NO_TODAY.has(st.hIdx)) continue;
      // جودة يومية: أساس الطالب + موسم رمضان (مواظبة أعلى) + الصيف (تراجع)
      let base = st.q;
      if (inRamadan(dt)) base += 0.03;
      if (inSummer(dt)) base -= 0.14;
      const sick = sickUntil.get(st.rec.id);
      let status: string;
      let note: string | null = null;
      if (sick && sick > dt) { status = 'ABSENT'; if (b(0.5)) note = 'إذن مرضي'; }
      else if (rng() < base) status = 'PRESENT';
      else {
        const r = rng();
        if (r < 0.45) { status = 'LATE'; note = pick(LATE_NOTES) || null; }
        else if (r < 0.75) { status = 'EXCUSED'; note = pick(EXCUSED_NOTES) || null; }
        else {
          status = 'ABSENT'; note = pick(ABSENT_NOTES) || null;
          if (b(0.3)) sickUntil.set(st.rec.id, new Date(dt.getTime() + (2 + rng() * 4) * DAY)); // غياب متسلسل
        }
      }
      if (isToday) sickUntil.delete(st.rec.id);
      attBatch.push({ halaqahId: h.rec.id, studentId: st.rec.id, date: dt, status, note, recordedBy: h.teacher.user.id });
      // التسميع: احتمال يتناسب مع الجودة والموسم
      let pSes = 0.55 + st.q * 0.3;
      if (inSummer(dt)) pSes -= 0.25;
      if (rng() < pSes) {
        const type = rng() < 0.62 ? 'MEMORIZE' : rng() < 0.9 ? 'REVIEW' : 'TALQEEN';
        const ayahCount = Math.max(3, Math.round(3 + st.pace * 9 + rng() * 3));
        const gr = rng() < st.q - 0.08 ? 'EXCELLENT' : rng() < st.q ? 'VERY_GOOD' : rng() < st.q + 0.12 ? 'GOOD' : rng() < 0.9 ? 'FAIR' : 'NEEDS_WORK';
        const mistakes = gr === 'EXCELLENT' ? Math.floor(rng() * 2) : gr === 'VERY_GOOD' ? 1 + Math.floor(rng() * 2) : gr === 'GOOD' ? 2 + Math.floor(rng() * 2) : 3 + Math.floor(rng() * 3);
        const from = st.ayah;
        const to = Math.min(286, from + ayahCount);
        sesBatch.push({ studentId: st.rec.id, halaqahId: h.rec.id, teacherId: h.teacher.prof.id, date: dt, type,
          surahNumber: st.surah, fromAyah: from, toAyah: to, ayahCount,
          grade: gr, mistakesCount: mistakes, notes: rng() < 0.14 ? pick(SESSION_NOTES) || null : null, createdBy: h.teacher.user.id });
        // تقدم المؤشر: سور صاعدة نحو البقرة
        if (to >= 286 && st.surah > 1) { st.surah--; st.ayah = 1; }
        else { st.ayah = to + 1; if (st.ayah > 286) { if (st.surah > 1) { st.surah--; st.ayah = 1; } } }
        if (st.ayah >= 286) st.ayah = 280;
      }
      if (attBatch.length >= 1800) { await db.attendanceRecord.createMany({ data: attBatch as never }); attBatch.length = 0; }
      if (sesBatch.length >= 1800) { await db.recitationSession.createMany({ data: sesBatch as never }); sesBatch.length = 0; }
    }
  }
  if (attBatch.length) await db.attendanceRecord.createMany({ data: attBatch as never });
  if (sesBatch.length) await db.recitationSession.createMany({ data: sesBatch as never });

  // ═══ الاختبارات: شهرية + نهائي + تحديد مستوى ═══
  const examDefs: { studentId: string; halaqahId: string; examinerId: string; kind: string; date: Date; fromSurah: number | null; toSurah: number | null; juzCount: number | null; score: number; notes: string | null; mosqueId: string; complexId: string }[] = [];
  const EXAM_NOTES = ['اختبار شهري — أداء مستقر', null, 'ممتاز، استمر على الورد', 'يحتاج مراجعة التجويد', null];
  for (const st of allStudents) {
    if (st.archived) continue;
    const h = halaqat[st.hIdx];
    const mosque = mosques[h.mosque];
    const monthlyStarts = [d(2026, 1, 22), d(2026, 2, 24), d(2026, 3, 24), d(2026, 4, 22), d(2026, 5, 24), d(2026, 8, 24), d(2026, 9, 22), d(2026, 10, 22), d(2026, 11, 24)];
    for (const md of monthlyStarts) {
      if (md < st.enrolled) continue;
      const score = Math.min(99, Math.round(52 + st.q * 42 + rng() * 8));
      examDefs.push({ studentId: st.rec.id, halaqahId: h.rec.id, examinerId: h.teacher.prof.id, kind: 'MONTHLY', date: md,
        fromSurah: st.surah, toSurah: Math.min(114, st.surah + 6), juzCount: null, score,
        notes: pick(EXAM_NOTES) || null, mosqueId: mosque.id, complexId: complex.id });
    }
    // نهائي منتصف العام لأصحاب الأداء المستقر
    if (st.q > 0.87 && d(2026, 6, 10) > st.enrolled) {
      examDefs.push({ studentId: st.rec.id, halaqahId: h.rec.id, examinerId: h.teacher.prof.id, kind: 'FINAL', date: d(2026, 6, 10),
        fromSurah: null, toSurah: null, juzCount: 5 + Math.floor(rng() * 10), score: Math.min(99, Math.round(60 + st.q * 38)),
        notes: 'الاختبار النهائي — جزءان محفوظان ترديداً', mosqueId: mosques[h.mosque].id, complexId: complex.id });
    }
    // تحديد مستوى عند الالتحاق
    if (b(0.35)) {
      examDefs.push({ studentId: st.rec.id, halaqahId: h.rec.id, examinerId: h.teacher.prof.id, kind: 'PLACEMENT', date: new Date(st.enrolled.getTime() + 5 * DAY),
        fromSurah: null, toSurah: null, juzCount: Math.floor(rng() * 6), score: Math.round(50 + st.q * 45),
        notes: 'اختبار تحديد مستوى عند الالتحاق', mosqueId: mosques[h.mosque].id, complexId: complex.id });
    }
  }
  for (let i = 0; i < examDefs.length; i += 1500) await db.exam.createMany({ data: examDefs.slice(i, i + 1500) as never });

  // ═══ الرواتب: 13 شهراً لكل معلم ═══
  const salBatch: object[] = [];
  for (const t of teachers) {
    const mosque = mosques[t.mosqueIdx];
    const base = 3200 + Math.floor(rng() * 12) * 75;
    const months: [number, number][] = [[2025, 12], ...Array.from({ length: 12 }, (_, i) => [2026, i + 1] as [number, number])];
    for (const [yy, mm] of months) {
      const isCurrent = yy === Y && mm === TODAY.getUTCMonth() + 1;
      const bonus = b(0.3) ? pick([150, 200, 300, 400, 500]) : 0;
      const ded = b(0.12) ? pick([50, 100, 150, 250]) : 0;
      salBatch.push({ teacherId: t.prof.id, year: yy, month: mm, baseAmount: base, bonus, deduction: ded,
        status: isCurrent ? 'PENDING' : 'PAID',
        paidAt: isCurrent ? null : new Date(Date.UTC(yy, mm - 1, 27)),
        paidMethod: isCurrent ? null : pick(['تحويل بنكي', 'تحويل بنكي', 'تحويل بنكي', 'نقدي']),
        note: bonus >= 400 ? 'مكافأة تحضير مسابقة المجمع' : null,
        mosqueId: mosque.id, complexId: complex.id });
    }
  }
  for (let i = 0; i < salBatch.length; i += 500) await db.teacherSalary.createMany({ data: salBatch.slice(i, i + 500) as never });

  // ═══ الشهادات ═══
  const sorted = [...allStudents].filter((s) => !s.archived).sort((a, b2) => b2.q - a.q);
  const certDefs: object[] = [];
  let serialN = 0;
  const addCert = (st: typeof allStudents[number], kind: string, juzCount: number | null, grade: string, issuedAt: Date, note: string | null) => {
    serialN++;
    const h = halaqat[st.hIdx];
    certDefs.push({ serial: `CT-${Y}-${String(serialN).padStart(5, '0')}`, studentId: st.rec.id, kind, juzCount, grade,
      note, mosqueId: mosques[h.mosque].id, complexId: complex.id, issuedAt });
  };
  // ختمة كاملة للأعلى حفظاً + أجزاء للعشرة الأوائل
  addCert(sorted[0], 'COMPLETION', 30, 'EXCELLENT', d(2026, 9, 15), 'إتمام حفظ القرآن كاملاً — التربية والعناية');
  for (let i = 1; i < 11; i++) {
    const juz = Math.max(1, Math.round((11 - i) * 1.8));
    addCert(sorted[i], 'JUZ', juz, i < 4 ? 'EXCELLENT' : 'VERY_GOOD', new Date(d(2026, 9, 15).getTime() + i * 2 * DAY), null);
  }
  for (let i = 11; i < 16; i++) addCert(sorted[i], 'EXCELLENCE', null, 'VERY_GOOD', d(2026, 5, 20), 'تفوق في مسابقة حفظ جزء عم');
  for (let i = 16; i < 20; i++) addCert(sorted[i], 'APPRECIATION', null, 'GOOD', d(2026, 3, 20), 'شكر وتقدير على المواظبة');
  for (let i = 0; i < certDefs.length; i += 200) await db.certificate.createMany({ data: certDefs.slice(i, i + 200) as never });

  // ═══ الأنشطة والمسابقات (منتهية + مرتقبة) مع مشاركين وترتيب ═══
  const activityDefs = [
    { title: 'مسابقة حفظ جزء عم', type: 'COMPETITION', status: 'COMPLETED', startsAt: d(2026, 5, 20), mosque: 0, desc: 'بين حلقات مسجد الرحمة — ترديد أمام لجنة من الإقراء' },
    { title: 'مسابقة أفضل تلاوة', type: 'COMPETITION', status: 'COMPLETED', startsAt: d(2026, 3, 12), mosque: 1, desc: 'تحكيم على أحكام التجويد' },
    { title: 'مسابقة الجوامع الكلم', type: 'COMPETITION', status: 'COMPLETED', startsAt: d(2026, 9, 12), mosque: 1, desc: 'معاني المفردات وأغراض السور' },
    { title: 'حفل ختم الدفعة الأولى', type: 'EVENT', status: 'COMPLETED', startsAt: d(2026, 6, 18), mosque: null, desc: 'تكريم الختمة والثلاثين جزءاً بحضور أولياء الأمور' },
    { title: 'يوعي: برنامج السيرة الصباحي', type: 'ACTIVITY', status: 'COMPLETED', startsAt: d(2026, 4, 8), mosque: 2, desc: 'قصص النبوة خلال الأسبوع' },
    { title: 'مسابقة أسر العطاء', type: 'ACTIVITY', status: 'COMPLETED', startsAt: d(2026, 10, 5), mosque: 0, desc: 'نشاط تشاركي بين الطلاب وأولياء أمورهم' },
    { title: 'مسابقة حفظ سورة النبأ الشهرية', type: 'COMPETITION', status: 'PLANNED', startsAt: new Date(TODAY.getTime() + 8 * DAY), mosque: 0, desc: 'ترديد في مسجد الرحمة — قيمة في الجائزة الأولى' },
    { title: 'حفل ختام العام التحفيزي', type: 'EVENT', status: 'PLANNED', startsAt: new Date(TODAY.getTime() + 14 * DAY), mosque: null, desc: 'توزيع الشهادات وتكريم المتفوقين' },
    { title: 'لقاء أولياء الأمور الربعي', type: 'ACTIVITY', status: 'PLANNED', startsAt: new Date(TODAY.getTime() + 20 * DAY), mosque: 1, desc: 'تعريف أولياء الأمور بوورد أبنائهم' },
    { title: 'مسابقة رمضانية — يوميات النبي', type: 'COMPETITION', status: 'PLANNED', startsAt: new Date(TODAY.getTime() + 65 * DAY), mosque: null, desc: 'أسبوع التهاني — مسابقة على مدار الأسبوع' },
  ];
  for (const a of activityDefs) {
    const act = await db.activity.create({ data: {
      complexId: complex.id, mosqueId: a.mosque === null ? null : mosques[a.mosque].id,
      title: a.title, description: a.desc, type: a.type as never, status: a.status as never,
      startsAt: a.startsAt, endsAt: a.status === 'COMPLETED' ? new Date(a.startsAt.getTime() + 3 * 3600 * 1000) : null,
      createdBy: uManager.id, color: a.type === 'COMPETITION' ? '#d97706' : a.type === 'EVENT' ? '#7c3aed' : '#0284c7',
    } });
    if (a.status === 'COMPLETED' && a.type === 'COMPETITION') {
      const hostStudents = allStudents.filter((s) => !s.archived && (a.mosque === null || halaqat[s.hIdx].mosque === a.mosque)).sort(() => rng() - 0.5).slice(0, 8);
      const parts = hostStudents.map((s, i) => ({ activityId: act.id, studentId: s.rec.id,
        score: Math.round(96 - i * 3.2 + rng() * 4), rank: i < 3 ? i + 1 : null, notes: i === 0 ? 'المركز الأول — وجاء بتقدير ممتاز' : null }));
      for (const p of parts) await db.activityParticipant.create({ data: p as never });
    }
  }

  // ═══ خطط فردية ═══
  const PLAN_SURAHS = [18, 36, 55, 67, 78, 2]; // الكهف، يس، الرحمن، الملك، النبأ، البقرة
  for (let i = 0; i < 18; i++) {
    const st = sorted[20 + i * 3];
    const sn = PLAN_SURAHS[i % PLAN_SURAHS.length];
    const kind = b(0.6) ? 'REVIEW' : 'MEMORIZE';
    const status = pick(['PENDING', 'IN_PROGRESS', 'IN_PROGRESS', 'DONE']);
    await db.planItem.create({ data: { studentId: st.rec.id, kind: kind as never, surahNumber: sn,
      fromAyah: 1, toAyah: kind === 'REVIEW' ? null : 20, targetDate: status === 'DONE' ? d(2026, 11, 30) : new Date(TODAY.getTime() + (10 + rng() * 30) * DAY),
      status: status as never, completedAt: status === 'DONE' ? d(2026, 11, 28) : null,
      notes: status === 'DONE' ? 'أُنجزت بامتياز' : 'خطة أسبوعية بنصف وردة' } });
  }

  // ═══ أولياء الأمور وروابطهم ═══
  const guardianDefs = [
    { username: 'demo_guardian', name: 'محمد بن إبراهيم القحطاني', rel: 'أب' },
    { username: 'walid_alrashidi', name: 'وليد بن عايض الرشيد', rel: 'أب' },
    { username: 'sultan_alshammari', name: 'سلطان بن ناصر الشمري', rel: 'عم' },
  ];
  for (const g of guardianDefs) {
    const u = await db.user.create({ data: { username: g.username, name: g.name, passwordHash: pass, phone: '0551234567' } });
    const prof = await db.guardian.create({ data: { userId: u.id, phone: '0551234567' } });
    const kids = allStudents.filter((s) => !s.archived && s.rec.name.includes(g.name.split(' ').pop()!.slice(0, 4))).slice(0, 2);
    const linked = kids.length >= 2 ? kids : allStudents.filter((s) => !s.archived).slice(0, 2);
    for (const k of linked) await db.guardianStudent.create({ data: { guardianId: prof.id, studentId: k.rec.id, relation: g.rel } });
  }

  // ═══ الإشعارات ═══
  const notifDefs = [
    { to: uAdmin, title: 'مسير رواتب ديسمبر جاهز للصرف', body: 'أُعد مسير رواتب الشهر الحالي لجميع معلمي المجمع (9 معلمين). يرجى المراجعة والاعتماد من صفحة الرواتب.', daysAgo: 0, unread: true },
    { to: uAdmin, title: 'تقرير شهري: انتظام الحلقات', body: 'متوسط الحضور الشهري 91%. حلقة أنس بن مالك الأعلى انتظاماً، وحلقة سعد بن أبي وقاص تحتاج متابعة غياب الصيف.', daysAgo: 2, unread: true },
    { to: uAdmin, title: 'مذكرات: لقاء أولياء الأمور', body: 'حدد الأستاذ سعد العتيبي موعد اللقاء الربعي — يرجى اعتماد القاعة المركزية.', daysAgo: 5, unread: false },
    { to: uManager, title: 'موافقة طلب نقل طالب', body: 'طلب نقل الطالب ريان غرمان الشهري من حلقة معاذ بن جبل إلى حلقة عبدالله بن عمر — بانتظار موافقتك.', daysAgo: 1, unread: true },
    { to: uManager, title: 'نتائج مسابقة الجوامع الكلم', body: 'تمت المسابقة بمشاركة 8 طلاب. المركز الأول: عبدالرحمن الحربي (حلقة أبي بن كعب). الشهادات صدرت آلياً.', daysAgo: 3, unread: false },
    { to: uManager, title: 'تذكير: تسليم مسير الرواتب', body: 'تبقى 5 أيام لتسليم مسير رواتب الشهر للإدارة المالية.', daysAgo: 7, unread: false },
    { to: teachers[0].user, title: 'تذكير باختبار الشهر', body: 'اختبار حلقة معاذ بن جبل الشهري السبت القادم — جزء تبارك ترديداً.', daysAgo: 1, unread: true },
    { to: teachers[0].user, title: 'شكر وتقدير', body: 'أثنى المشرف ماهر القرني على انتظام تسجيل حضور حلقتك خلال الأسبوع.', daysAgo: 9, unread: false },
  ];
  for (const n of notifDefs) {
    const createdAt = new Date(TODAY.getTime() - n.daysAgo * DAY - Math.floor(rng() * 6 * 3600 * 1000));
    await db.notification.create({ data: { userId: n.to.id, senderId: uManager.id, title: n.title, body: n.body,
      kind: 'NOTICE', readAt: n.unread ? null : new Date(createdAt.getTime() + 2 * 3600 * 1000), createdAt } });
  }
  // تذكير مجدول مستقبلي — لا يظهر إلا عند استحقاقه
  await db.notification.create({ data: { userId: uAdmin.id, senderId: uManager.id, kind: 'REMINDER',
    title: 'اجتماع المجلس الإداري الشهري', body: 'يذكّرك النظام بالاجتماع الشهري لمجلس المجمع — قاعة الاجتماعات 9:00 صباحاً.',
    remindAt: new Date(TODAY.getTime() + 2 * DAY), createdAt: new Date(TODAY.getTime() - 3600 * 1000) } });
  const notices = [
    { mosque: 0, title: 'مسابقة حفظ سورة النبأ', body: 'يُشرف مسجد الرحمة على المسابقة الشهرية السبت القادم بعد العصر — حضور أولياء الأمور مطلوب.' },
    { mosque: 1, title: 'لقاء أولياء الأمور', body: 'دعوة لحضور اللقاء الربعي في مسجد الفرقان — تُعرض نتائج الأبناء خلال التسميع.' },
    { mosque: null, title: 'حفل ختام العام التحفيزي', body: 'المجمع يحتفل بختم العام بحضور جميع الحلقات — التذكير بالزي الرسمي.' },
  ];
  for (const gn of notices) await db.guardianNotice.create({ data: { mosqueId: gn.mosque === null ? null : mosques[gn.mosque].id, title: gn.title, body: gn.body } });

  // ═══ الإعدادات (الهوية والعام والتقارير) ═══
  const settingsRows: [string, object][] = [
    ['section:identity', { theme: 'emerald', logoUrl: '' }],
    ['section:general', { organizationName: 'مجمع النور التعليمي', academicYear: '1447هـ', language: 'ar', weekStart: 0, attendanceDeadlineMin: 30 }],
    ['section:report', { headerText: 'مجمع النور التعليمي للتحفيظ', subHeaderText: 'إدارة التعليم والتحفيظ — الرياض', footerText: 'هذا التقرير صدر آلياً من منصة إدارة التحفيظ', showLogo: true }],
    ['section:export', { students: ['studentCode', 'name', 'mosqueName', 'halaqahName', 'levelName', 'gender'], teachers: ['name', 'phone', 'employeeNo', 'specialization'], sessions: ['date', 'studentName', 'type', 'surahNumber', 'fromAyah', 'toAyah', 'grade'], attendance: ['date', 'studentName', 'status'] }],
    ['section:portal', { welcomeText: 'مرحباً بك في بوابة أولياء أمور مجمع النور التعليمي', tokenTtlDays: 365, sessionTtlHours: 12, maxLoginFailures: 5 }],
  ];
  for (const [key, value] of settingsRows) {
    await db.setting.create({ data: { key, value: value as never, updatedBy: admin.id } });
  }
  await db.setting.create({ data: { key: 'platform.demoData', value: { seededAt: new Date().toISOString(), mode: 'realistic-v1' } as never } });

  const counts = {
    students: allStudents.length, attendances: await db.attendanceRecord.count(), sessions: await db.recitationSession.count(),
    exams: await db.exam.count(), certificates: await db.certificate.count(), salaries: await db.teacherSalary.count(),
    activities: await db.activity.count(), planItems: await db.planItem.count(), notifications: await db.notification.count(),
  };
  console.log('تمت زراعة سنة التحفيظ الواقعية:', JSON.stringify(counts));
}

main().finally(() => db.$disconnect());
