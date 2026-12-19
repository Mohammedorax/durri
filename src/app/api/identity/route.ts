import { NextRequest } from 'next/server';
import { handle, json } from '@/server/api';
import { effectiveSettings } from '@/server/modules/settings';
import { isSafeLogoDataUrl } from '@/server/policies/settings';

// الهوية العامة غير الحساسة (السمة اللونية والشعار واسم المنظمة والعام الدراسي واللغة الافتراضية
// ونص ترحيب البوابة) — متاحة للجميع لتطبيقها قبل الدخول: شاشة دخول الموظفين، بوابة أولياء الأمور،
// وصفحة الهبوط. كلها نصوص تُعرض للعموم أصلاً. لا تُفصح أي بيانات مستخدمين.
export async function GET(_req: NextRequest) {
  return handle(async () => {
    const [identity, general, portal] = await Promise.all([
      effectiveSettings('identity', null).catch((): Record<string, unknown> => ({ theme: 'emerald', logoUrl: '' })),
      effectiveSettings('general', null).catch((): Record<string, unknown> => ({ organizationName: '' })),
      effectiveSettings('portal', null).catch((): Record<string, unknown> => ({ welcomeText: '' })),
    ]);
    const logoUrl = String(identity.logoUrl ?? '');
    return json({
      theme: String(identity.theme ?? 'emerald'),
      logoUrl: isSafeLogoDataUrl(logoUrl) ? logoUrl : '',
      organizationName: String(general.organizationName ?? ''),
      academicYear: String(general.academicYear ?? '').slice(0, 20),
      // قيمة خارج {ar,en} لا تصل من الإعدادات (تحقق خادم) — القرار هنا دفاعي فقط
      language: general.language === 'en' ? 'en' : 'ar',
      welcomeText: String(portal.welcomeText ?? '').slice(0, 200),
    });
  });
}
