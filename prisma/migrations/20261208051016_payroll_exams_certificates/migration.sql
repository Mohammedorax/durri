-- CreateEnum
CREATE TYPE "PayrollStatus" AS ENUM ('PENDING', 'PAID');

-- CreateEnum
CREATE TYPE "ExamKind" AS ENUM ('MONTHLY', 'FINAL', 'PLACEMENT');

-- CreateEnum
CREATE TYPE "CertificateKind" AS ENUM ('COMPLETION', 'JUZ', 'EXCELLENCE', 'APPRECIATION');

-- CreateTable
CREATE TABLE "TeacherSalary" (
    "id" TEXT NOT NULL,
    "teacherId" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "month" INTEGER NOT NULL,
    "baseAmount" INTEGER NOT NULL,
    "bonus" INTEGER NOT NULL DEFAULT 0,
    "deduction" INTEGER NOT NULL DEFAULT 0,
    "status" "PayrollStatus" NOT NULL DEFAULT 'PENDING',
    "paidAt" TIMESTAMP(3),
    "paidMethod" TEXT,
    "note" TEXT,
    "mosqueId" TEXT,
    "complexId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TeacherSalary_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Exam" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "halaqahId" TEXT,
    "examinerId" TEXT,
    "kind" "ExamKind" NOT NULL DEFAULT 'MONTHLY',
    "date" TIMESTAMP(3) NOT NULL,
    "fromSurah" INTEGER,
    "toSurah" INTEGER,
    "juzCount" INTEGER,
    "score" INTEGER,
    "notes" TEXT,
    "mosqueId" TEXT,
    "complexId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Exam_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Certificate" (
    "id" TEXT NOT NULL,
    "serial" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "kind" "CertificateKind" NOT NULL,
    "title" TEXT,
    "juzCount" INTEGER,
    "grade" "Grade",
    "examId" TEXT,
    "note" TEXT,
    "mosqueId" TEXT,
    "complexId" TEXT,
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Certificate_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TeacherSalary_year_month_idx" ON "TeacherSalary"("year", "month");

-- CreateIndex
CREATE INDEX "TeacherSalary_teacherId_idx" ON "TeacherSalary"("teacherId");

-- CreateIndex
CREATE INDEX "TeacherSalary_status_idx" ON "TeacherSalary"("status");

-- CreateIndex
CREATE INDEX "TeacherSalary_mosqueId_idx" ON "TeacherSalary"("mosqueId");

-- CreateIndex
CREATE INDEX "TeacherSalary_complexId_idx" ON "TeacherSalary"("complexId");

-- CreateIndex
CREATE UNIQUE INDEX "TeacherSalary_teacherId_year_month_key" ON "TeacherSalary"("teacherId", "year", "month");

-- CreateIndex
CREATE INDEX "Exam_studentId_idx" ON "Exam"("studentId");

-- CreateIndex
CREATE INDEX "Exam_date_idx" ON "Exam"("date");

-- CreateIndex
CREATE INDEX "Exam_kind_idx" ON "Exam"("kind");

-- CreateIndex
CREATE INDEX "Exam_halaqahId_idx" ON "Exam"("halaqahId");

-- CreateIndex
CREATE INDEX "Exam_mosqueId_idx" ON "Exam"("mosqueId");

-- CreateIndex
CREATE INDEX "Exam_complexId_idx" ON "Exam"("complexId");

-- CreateIndex
CREATE UNIQUE INDEX "Certificate_serial_key" ON "Certificate"("serial");

-- CreateIndex
CREATE INDEX "Certificate_studentId_idx" ON "Certificate"("studentId");

-- CreateIndex
CREATE INDEX "Certificate_issuedAt_idx" ON "Certificate"("issuedAt");

-- CreateIndex
CREATE INDEX "Certificate_kind_idx" ON "Certificate"("kind");

-- CreateIndex
CREATE INDEX "Certificate_mosqueId_idx" ON "Certificate"("mosqueId");

-- CreateIndex
CREATE INDEX "Certificate_complexId_idx" ON "Certificate"("complexId");

-- AddForeignKey
ALTER TABLE "TeacherSalary" ADD CONSTRAINT "TeacherSalary_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "Teacher"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Exam" ADD CONSTRAINT "Exam_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Exam" ADD CONSTRAINT "Exam_halaqahId_fkey" FOREIGN KEY ("halaqahId") REFERENCES "Halaqah"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Exam" ADD CONSTRAINT "Exam_examinerId_fkey" FOREIGN KEY ("examinerId") REFERENCES "Teacher"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Certificate" ADD CONSTRAINT "Certificate_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Certificate" ADD CONSTRAINT "Certificate_examId_fkey" FOREIGN KEY ("examId") REFERENCES "Exam"("id") ON DELETE SET NULL ON UPDATE CASCADE;
