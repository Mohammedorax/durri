-- CreateEnum
CREATE TYPE "PlanTemplateKind" AS ENUM ('MEMORIZE', 'REVIEW', 'CUMULATIVE', 'OTHER');

-- CreateEnum
CREATE TYPE "PlanFrequency" AS ENUM ('DAILY', 'WEEKLY', 'MONTHLY', 'ONCE');

-- CreateEnum
CREATE TYPE "PlanColumnType" AS ENUM ('TEXT', 'NUMBER', 'DATE');

-- CreateEnum
CREATE TYPE "StudentPlanStatus" AS ENUM ('ACTIVE', 'COMPLETED', 'ARCHIVED');

-- CreateTable
CREATE TABLE "PlanTemplate" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlanTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlanTemplateRow" (
    "id" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "orderIndex" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "kind" "PlanTemplateKind" NOT NULL DEFAULT 'MEMORIZE',
    "target" TEXT,
    "frequency" "PlanFrequency" NOT NULL DEFAULT 'DAILY',
    "required" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "PlanTemplateRow_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlanTemplateColumn" (
    "id" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "orderIndex" INTEGER NOT NULL,
    "label" TEXT NOT NULL,
    "type" "PlanColumnType" NOT NULL DEFAULT 'TEXT',
    "required" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "PlanTemplateColumn_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StudentPlan" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "templateId" TEXT,
    "templateName" TEXT NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE,
    "status" "StudentPlanStatus" NOT NULL DEFAULT 'ACTIVE',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StudentPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StudentPlanRow" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "orderIndex" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "kind" "PlanTemplateKind" NOT NULL DEFAULT 'MEMORIZE',
    "target" TEXT,
    "frequency" "PlanFrequency" NOT NULL DEFAULT 'DAILY',
    "required" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "StudentPlanRow_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StudentPlanColumn" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "orderIndex" INTEGER NOT NULL,
    "label" TEXT NOT NULL,
    "type" "PlanColumnType" NOT NULL DEFAULT 'TEXT',
    "required" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "StudentPlanColumn_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlanEntry" (
    "id" TEXT NOT NULL,
    "rowId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PlanEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlanEntryField" (
    "id" TEXT NOT NULL,
    "entryId" TEXT NOT NULL,
    "columnId" TEXT NOT NULL,
    "value" TEXT NOT NULL,

    CONSTRAINT "PlanEntryField_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PlanTemplate_name_idx" ON "PlanTemplate"("name");

-- CreateIndex
CREATE INDEX "PlanTemplateRow_templateId_orderIndex_idx" ON "PlanTemplateRow"("templateId", "orderIndex");

-- CreateIndex
CREATE INDEX "PlanTemplateColumn_templateId_orderIndex_idx" ON "PlanTemplateColumn"("templateId", "orderIndex");

-- CreateIndex
CREATE INDEX "StudentPlan_studentId_status_idx" ON "StudentPlan"("studentId", "status");

-- CreateIndex
CREATE INDEX "StudentPlan_templateId_idx" ON "StudentPlan"("templateId");

-- CreateIndex
CREATE INDEX "StudentPlanRow_planId_orderIndex_idx" ON "StudentPlanRow"("planId", "orderIndex");

-- CreateIndex
CREATE INDEX "StudentPlanColumn_planId_orderIndex_idx" ON "StudentPlanColumn"("planId", "orderIndex");

-- CreateIndex
CREATE INDEX "PlanEntry_rowId_date_idx" ON "PlanEntry"("rowId", "date");

-- CreateIndex
CREATE INDEX "PlanEntryField_entryId_idx" ON "PlanEntryField"("entryId");

-- AddForeignKey
ALTER TABLE "PlanTemplateRow" ADD CONSTRAINT "PlanTemplateRow_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "PlanTemplate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanTemplateColumn" ADD CONSTRAINT "PlanTemplateColumn_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "PlanTemplate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentPlan" ADD CONSTRAINT "StudentPlan_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentPlan" ADD CONSTRAINT "StudentPlan_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "PlanTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentPlanRow" ADD CONSTRAINT "StudentPlanRow_planId_fkey" FOREIGN KEY ("planId") REFERENCES "StudentPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentPlanColumn" ADD CONSTRAINT "StudentPlanColumn_planId_fkey" FOREIGN KEY ("planId") REFERENCES "StudentPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanEntry" ADD CONSTRAINT "PlanEntry_rowId_fkey" FOREIGN KEY ("rowId") REFERENCES "StudentPlanRow"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanEntryField" ADD CONSTRAINT "PlanEntryField_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "PlanEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanEntryField" ADD CONSTRAINT "PlanEntryField_columnId_fkey" FOREIGN KEY ("columnId") REFERENCES "StudentPlanColumn"("id") ON DELETE CASCADE ON UPDATE CASCADE;
