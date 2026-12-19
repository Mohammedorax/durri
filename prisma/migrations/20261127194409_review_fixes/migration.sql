-- DropIndex
DROP INDEX "Setting_key_complexId_idx";

-- CreateIndex
CREATE INDEX "AuditLog_complexId_createdAt_idx" ON "AuditLog"("complexId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_mosqueId_createdAt_idx" ON "AuditLog"("mosqueId", "createdAt");

-- CreateIndex
CREATE INDEX "RoleAssignment_role_isActive_idx" ON "RoleAssignment"("role", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "RoleAssignment_userId_role_complexId_mosqueId_key" ON "RoleAssignment"("userId", "role", "complexId", "mosqueId");

-- CreateIndex
CREATE UNIQUE INDEX "Setting_key_complexId_key" ON "Setting"("key", "complexId");

-- CreateIndex
CREATE INDEX "Student_halaqahId_archivedAt_idx" ON "Student"("halaqahId", "archivedAt");

