-- AlterTable: إلغاء إصدار الشهادة يصبح حذفاً ناعماً — يبقى الرقم التسلسلي محجوزاً ولا يُعاد استخدامه
ALTER TABLE "Certificate" ADD COLUMN "cancelledAt" TIMESTAMP(3);
