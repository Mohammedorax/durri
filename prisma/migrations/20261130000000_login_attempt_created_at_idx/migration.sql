-- فهرس createdAt لتشذيب LoginAttempt بكفاءة: الحذف بالتاريخ لا يستفيد من الفهرس الحالي
-- (channel, identifier, createdAt) لغياب قيد على العمودين الأولين
CREATE INDEX "LoginAttempt_createdAt_idx" ON "LoginAttempt"("createdAt");
