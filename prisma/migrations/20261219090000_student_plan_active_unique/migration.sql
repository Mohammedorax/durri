-- خطة نشطة واحدة على الأكثر لكل (طالب، قالب) — حارس قاعدة بيانات لسباق createPlansFromTemplate
CREATE UNIQUE INDEX "StudentPlan_active_template_unique"
ON "StudentPlan" ("studentId", "templateId")
WHERE "status" = 'ACTIVE' AND "templateId" IS NOT NULL;
