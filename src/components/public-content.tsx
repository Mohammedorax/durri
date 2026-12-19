// محتوى الصفحات العامة القانونية والتعريفية — عربي وإنجليزي (مراجعة قانونية عملية 2026-12-19)
import type { PublicLang } from './public-shell';
import { LastUpdated } from './public-shell';

export function PrivacyContent({ lang }: { lang: PublicLang }) {
  if (lang === 'en') {
    return (
      <>
        <LastUpdated lang="en" />
        <p>This Privacy Policy explains how the <strong>Durri</strong> platform (“Durri”, “we”, “us”) processes personal data when you use the platform, its staff interface and the guardian portal. It is drafted to reflect applicable data-protection principles and should be read together with our <a href="/en/terms">Terms of Use</a>.</p>

        <h2>1. Roles and scope</h2>
        <ul>
          <li><strong>The educational entity</strong> (complex, mosque or center) is the <strong>data controller</strong> for the students, teachers, guardians and educational records it enters. It is responsible for the lawfulness of collecting and holding that data.</li>
          <li><strong>Durri</strong> acts as a <strong>service provider / processor</strong> for that entity data, processing it only on the entity&apos;s instructions and to operate the service. Durri acts as an independent controller for platform staff accounts and the security logs needed to protect the service.</li>
          <li>This Policy does not cover third-party websites or services that an educational entity may link to or open separately.</li>
        </ul>

        <h2>2. Data we process</h2>
        <ul>
          <li><strong>Account and login data:</strong> name, username, role, assigned scope, phone or email when entered by an administrator, and a salted scrypt password hash. We never store raw passwords.</li>
          <li><strong>Organization data:</strong> names and details of complexes, mosques, circles, levels, schedules and custom fields configured by the entity.</li>
          <li><strong>Student, teacher and guardian data:</strong> name, student code, date of birth, gender, contact details, notes, custom-field values and family links.</li>
          <li><strong>Educational records:</strong> recitation, memorization and review sessions, verses, grades and mistakes; attendance, absence and excuses; plans, templates, exams, certificates, activities and payroll when enabled.</li>
          <li><strong>Guardian portal data:</strong> raw portal tokens are never stored; only a cryptographic hash of the token is kept, together with the sessions linked to it.</li>
          <li><strong>Technical and security data:</strong> IP address, sign-in timestamps, failed attempts and an audit log of administrative and security events.</li>
          <li><strong>Browser local storage:</strong> a signed HttpOnly session cookie for staff users, plus theme and language preferences. We do not use advertising or cross-site tracking cookies.</li>
        </ul>

        <h2>3. Purposes and legal bases</h2>
        <ul>
          <li>Providing and operating the educational service at the entity&apos;s request (performance of the service / controller instructions).</li>
          <li>Protecting the platform, preventing unauthorized access and misuse (legitimate interest in security).</li>
          <li>Producing reports and exports requested by the entity.</li>
          <li>Complying with applicable laws and valid official requests.</li>
        </ul>
        <p><strong>We do not sell personal data</strong> and do not use it for advertising, profiling or marketing.</p>

        <h2>4. Sharing and sub-processors</h2>
        <ul>
          <li>Cloud hosting and managed database providers (such as Vercel and Neon/PostgreSQL) strictly to the extent needed to run the service.</li>
          <li>Email or messaging providers only when activated by the operating entity.</li>
          <li>No disclosure to third parties for commercial or marketing purposes.</li>
          <li>Disclosure to competent authorities only where required by law, and only to the extent necessary.</li>
        </ul>

        <h2>5. International transfers</h2>
        <p>Data may be hosted by cloud providers in different geographic regions. Where data is transferred across borders, the operating entity and Durri rely on appropriate contractual and technical safeguards to protect it.</p>

        <h2>6. Retention, archiving and backups</h2>
        <ul>
          <li>Data is retained while the account or entity remains active and for the period required by operational, contractual or legal obligations.</li>
          <li>Archiving is logical: the record remains in the database, is hidden from active lists and can be restored.</li>
          <li>Audit logs are retained for the period set by the entity&apos;s policy and applicable regulations.</li>
          <li>Backups follow the operating entity&apos;s policy. Entities should schedule regular backups and export important reports to CSV.</li>
        </ul>

        <h2>7. Information security</h2>
        <p>We apply HTTPS transport, salted scrypt password hashing, HttpOnly/Secure/SameSite session cookies, origin checks against CSRF, server-side role-based access control and scope isolation on every request, login rate limiting, an audit log, hashed guardian portal tokens and encrypted teacher passwords inside import jobs. No system is completely secure; the educational entity should manage accounts and permissions carefully and report any suspicion to its system administrator.</p>

        <h2>8. Children&apos;s privacy</h2>
        <p>Records of students under 18 are managed by the educational entity in accordance with guardian consent and applicable regulations. We do not collect data directly from children, and the guardian portal lets only the authorized guardian follow their child&apos;s record using a personal token.</p>

        <h2>9. Your rights</h2>
        <ul>
          <li>Request access to or a copy of the data (including the CSV and report exports available in the platform).</li>
          <li>Request correction of inaccurate data.</li>
          <li>Request deletion or archiving where applicable.</li>
          <li>Object to or request restriction of processing, and withdraw consent where consent is the legal basis.</li>
          <li>Lodge a complaint with the competent data-protection authority in the entity&apos;s jurisdiction.</li>
        </ul>
        <p>Please direct requests first to the system administrator of the educational entity responsible for your data; we assist the entity in fulfilling verified requests.</p>

        <h2>10. Data breaches</h2>
        <p>If a breach affecting personal data is confirmed, we follow containment, assessment and notification procedures and inform the educational entity and the competent authority as required by applicable law.</p>

        <h2>11. Changes and contact</h2>
        <p>We may update this Policy; material changes will be announced before they take effect and the last-updated date above will always reflect the current version. For privacy questions, contact your entity&apos;s system administrator or use the <a href="/en/help#contact">Help page</a>.</p>
      </>
    );
  }
  return (
    <>
      <LastUpdated lang="ar" />
      <p>توضّح هذه السياسة كيف تتعامل منصة <strong>دُرِّي</strong> مع البيانات الشخصية عند استخدام المنصة وواجهة الموظفين وبوابة أولياء الأمور. صيغت أحكامها لتستند إلى مبادئ حماية البيانات المعمول بها، وتُقرأ مع <a href="/terms">شروط الاستخدام</a>.</p>

      <h2>1) أدوار الأطراف ونطاق السياسة</h2>
      <ul>
        <li><strong>الجهة التعليمية</strong> (المجمع أو المسجد أو المركز) هي <strong>المتحكّم</strong> في بيانات الطلاب والمعلمين وأولياء الأمور والسجلات التعليمية التي تُدخلها، وهي المسؤولة عن مشروعية جمعها وحيازتها.</li>
        <li><strong>دُرِّي</strong> تعمل بوصفها <strong>مزوّد خدمة (معالجاً)</strong> لهذه البيانات، تعالجها بأمر الجهة التعليمية ولأغراض تشغيل الخدمة فقط، وتعمل متحكماً مستقلاً في بيانات حسابات موظفي المنصة وسجلات الأمان اللازمة لحماية الخدمة.</li>
        <li>لا تشمل هذه السياسة أي مواقع أو خدمات خارجية قد تفتحها الجهة التعليمية أو ترتبط بها بصورة مستقلة.</li>
      </ul>

      <h2>2) البيانات التي نعالجها</h2>
      <ul>
        <li><strong>بيانات الحساب والدخول:</strong> الاسم واسم المستخدم والدور والنطاق، والهاتف أو البريد إن أدخلهما المسؤول، وبصمة كلمة المرور المشتقة بخوارزمية scrypt مع ملح فريد. لا نحفظ كلمة المرور الخام إطلاقاً.</li>
        <li><strong>بيانات الهيكل التنظيمي:</strong> أسماء المجمعات والمساجد والحلقات والمستويات والجداول والحقول المخصصة التي تضبطها الجهة.</li>
        <li><strong>بيانات الطلاب والمعلمين وأولياء الأمور:</strong> الاسم ورمز الطالب وتاريخ الميلاد والجنس وبيانات التواصل والملاحظات وقيم الحقول المخصصة والروابط الأسرية.</li>
        <li><strong>السجلات التعليمية:</strong> جلسات التسميع والحفظ والمراجعة والتلقين والآيات والدرجات والأخطاء، والحضور والغياب والأعذار، والخطط والقوالب والاختبارات والشهادات والأنشطة والرواتب عند تفعيلها.</li>
        <li><strong>بيانات بوابة ولي الأمر:</strong> لا نخزّن رمز البوابة الخام إطلاقاً؛ تُحفظ تجزئته التشفيرية فقط مع الجلسات المرتبطة به.</li>
        <li><strong>البيانات التقنية والأمنية:</strong> عنوان IP وأوقات الدخول والمحاولات الفاشلة وسجل تدقيق للأحداث الإدارية والأمنية.</li>
        <li><strong>التخزين المحلي في المتصفح:</strong> كوكي جلسة موقّع (HttpOnly) لحسابات الموظفين، وتفضيلات المظهر واللغة. لا نستخدم كوكيز تتبّع إعلاني أو تتبّعاً عبر المواقع.</li>
      </ul>

      <h2>3) أغراض المعالجة وأسسها</h2>
      <ul>
        <li>تقديم الخدمة التعليمية وتشغيلها بناءً على طلب الجهة التعليمية (تنفيذ الخدمة وتعليمات المتحكّم).</li>
        <li>حماية المنصة ومنع الوصول غير المصرح به وإساءة الاستخدام (المصلحة المشروعة في الأمن).</li>
        <li>إعداد التقارير والتصدير التي تطلبها الجهة.</li>
        <li>الالتزام بالأنظمة السارية والطلبات الرسمية الصحيحة.</li>
      </ul>
      <p><strong>لا نبيع البيانات الشخصية</strong> ولا نستخدمها للإعلانات أو التنميط التسويقي.</p>

      <h2>4) المشاركة ومزوّدو الخدمات الفرعيون</h2>
      <ul>
        <li>مزوّدو الاستضافة السحابية وقواعد البيانات المُدارة (مثل Vercel وNeon/PostgreSQL) بالقدر اللازم لتشغيل الخدمة فقط.</li>
        <li>مزوّدو البريد أو الرسائل عند تفعيلهم بمعرفة الجهة المشغّلة.</li>
        <li>لا إفصاح لأطراف ثالثة لأغراض تجارية أو تسويقية.</li>
        <li>الإفصاح للجهات المختصة عند وجود سند نظامي، وبالقدر المطلوب فقط.</li>
      </ul>

      <h2>5) نقل البيانات خارج النطاق الجغرافي</h2>
      <p>قد تُستضاف البيانات لدى مزودي خدمات سحابية في نطاقات جغرافية مختلفة. وعند نقل البيانات عبر الحدود تعتمد الجهة المشغّلة ومنصة دُرِّي الضمانات التعاقدية والتقنية المناسبة لحمايتها.</p>

      <h2>6) الاحتفاظ والأرشفة والنسخ الاحتياطي</h2>
      <ul>
        <li>تُحفظ البيانات ما دام الحساب أو الجهة قائماً، وللمدة اللازمة للوفاء بالالتزامات التشغيلية والتعاقدية والنظامية.</li>
        <li>الأرشفة منطقية: يبقى السجل في قاعدة البيانات ولا يظهر في القوائم النشطة ويمكن استرجاعه لاحقاً.</li>
        <li>تُحفظ سجلات التدقيق للمدة التي تحددها سياسة الجهة والأنظمة السارية.</li>
        <li>تتبع النسخ الاحتياطية سياسة الجهة المشغّلة، ويُنصح بجدولة نسخ دورية وتصدير التقارير المهمة بصيغة CSV.</li>
      </ul>

      <h2>7) أمن المعلومات</h2>
      <p>نطبّق اتصالات مشفّرة عبر HTTPS، وتجزئة كلمات المرور بخوارزمية scrypt مع ملح فريد، وكوكيز جلسة بخصائص HttpOnly وSecure وSameSite، وفحص الأصل للحماية من CSRF، وتحققاً من الصلاحيات على الخادم وعزل النطاق في كل طلب، وتحديداً لمحاولات الدخول، وسجل تدقيق، وتجزئة رموز بوابة ولي الأمر، وتشفير كلمات مرور المعلمين داخل مهام الاستيراد. ولا يوجد نظام آمن بنسبة مئة بالمئة؛ وعلى الجهة التعليمية إدارة الحسابات والصلاحيات بعناية وإبلاغ مسؤول النظام عند أي اشتباه.</p>

      <h2>8) خصوصية الأطفال</h2>
      <p>تُدار سجلات الطلاب دون الثامنة عشرة من قِبل الجهة التعليمية وفق موافقة ولي الأمر والأنظمة ذات العلاقة. لا نجمع بيانات من الأطفال مباشرة، وبوابة ولي الأمر تتيح لولي الأمر المعتمد فقط متابعة سجل ابنه باستخدام رمز شخصي.</p>

      <h2>9) حقوق أصحاب البيانات</h2>
      <ul>
        <li>طلب الاطلاع على البيانات أو الحصول على نسخة منها (بما في ذلك تصدير CSV والتقارير المتاحة في المنصة).</li>
        <li>طلب تصحيح البيانات غير الدقيقة.</li>
        <li>طلب الحذف أو الأرشفة حيث ينطبق.</li>
        <li>الاعتراض على المعالجة أو طلب تقييدها، وسحب الموافقة متى كانت هي الأساس النظامي.</li>
        <li>تقديم شكوى إلى الجهة الرقابية المختصة بحماية البيانات في بلد الجهة.</li>
      </ul>
      <p>يُوجَّه الطلب أولاً إلى مسؤول النظام في الجهة التعليمية المسؤولة عن بياناتكم؛ ونساعد الجهة في تنفيذ الطلبات الموثقة.</p>

      <h2>10) الإفصاح عن خروقات البيانات</h2>
      <p>عند ثبوت خرق يؤثر على البيانات الشخصية نتبع إجراءات الاحتواء والتقييم والإبلاغ، ونحيط الجهة التعليمية والجهة المختصة وفق ما تقتضيه الأنظمة السارية.</p>

      <h2>11) التعديلات والتواصل</h2>
      <p>قد نحدّث هذه السياسة، وتُعلن التغييرات الجوهرية قبل سريانها، ويظهر تاريخ آخر تحديث أعلى الصفحة دائماً. لأي استفسار عن الخصوصية تواصلوا مع مسؤول النظام في جهتكم أو عبر <a href="/help#contact">صفحة المساعدة</a>.</p>
    </>
  );
}

export function TermsContent({ lang }: { lang: PublicLang }) {
  if (lang === 'en') {
    return (
      <>
        <LastUpdated lang="en" />
        <p>These Terms of Use (“Terms”) govern access to and use of the <strong>Durri</strong> platform and guardian portal. By using the platform you confirm that you have read, understood and agreed to these Terms. If you use the platform on behalf of an educational entity, you confirm that you are authorized to bind that entity.</p>

        <h2>1. Definitions</h2>
        <ul>
          <li><strong>Platform:</strong> the Durri web application, its APIs, reports, print templates and guardian portal.</li>
          <li><strong>Educational entity:</strong> the complex, mosque or center operating its account on the platform.</li>
          <li><strong>User:</strong> any administrator, supervisor, teacher, student or guardian with access credentials.</li>
        </ul>

        <h2>2. Eligibility, accounts and security</h2>
        <ul>
          <li>You must use accurate credentials, keep passwords confidential and not share your account. Everything performed through an account is attributed to its owner.</li>
          <li>The system administrator must change any temporary password immediately, deactivate unused accounts and review permissions periodically.</li>
          <li>Demo accounts and sample data are for evaluation only and must not be used for real student records.</li>
        </ul>

        <h2>3. Limited license</h2>
        <p>Subject to these Terms, you receive a limited, non-exclusive, non-transferable and revocable license to access and use the platform for the internal educational and administrative purposes of the educational entity.</p>

        <h2>4. Acceptable use</h2>
        <ul>
          <li>You may not attempt to access data outside your authorized scope, probe or bypass permissions, disrupt the service, exploit vulnerabilities, reverse engineer the software, or upload malicious content.</li>
          <li>You may not use the platform to send spam, harvest other people&apos;s data without lawful basis, or enter content that violates applicable laws or educational ethics.</li>
        </ul>

        <h2>5. Educational entity responsibilities</h2>
        <ul>
          <li>The entity is responsible for the accuracy and lawfulness of student, teacher, guardian and educational data it enters, and for having the proper legal basis and consents.</li>
          <li>The entity manages guardian portal tokens, delivers them securely, sets their validity, and revokes them when no longer needed.</li>
          <li>The entity must keep its own backups of critical data, export important reports regularly, and comply with data-protection and child-privacy laws applicable to it.</li>
        </ul>

        <h2>6. Data ownership and intellectual property</h2>
        <p>The educational entity retains all rights in its data. The platform software, design, documentation, and print templates (excluding entity data) are owned by the platform operators and protected by applicable law; no rights are granted except the limited license above.</p>

        <h2>7. Privacy</h2>
        <p>Our handling of personal data is described in the <a href="/en/privacy">Privacy Policy</a>, which forms part of these Terms.</p>

        <h2>8. Availability, maintenance and changes</h2>
        <ul>
          <li>We aim to provide a stable and secure service, but the platform is provided on an &quot;as available&quot; basis and may be interrupted for maintenance, updates or events beyond our reasonable control.</li>
          <li>We may improve, modify or discontinue features with reasonable notice where practicable.</li>
        </ul>

        <h2>9. Disclaimers</h2>
        <p>The platform is a management tool and does not provide legal, religious, financial or pedagogical advice. Educational and administrative decisions based on platform data remain the responsibility of the educational entity. To the maximum extent permitted by law, the platform is provided without implied warranties of merchantability, fitness for a particular purpose or uninterrupted operation.</p>

        <h2>10. Limitation of liability</h2>
        <p>To the maximum extent permitted by applicable law, the platform operators are not liable for indirect, incidental, consequential or punitive damages, or for loss of data that the entity failed to back up or export. The aggregate liability arising from or relating to the service is limited to the fees paid for the service during the twelve months preceding the claim. Nothing in these Terms excludes liability that cannot be excluded by law.</p>

        <h2>11. Suspension and termination</h2>
        <ul>
          <li>We may suspend or terminate access for breach of these Terms, non-payment, or misuse that endangers the platform or others.</li>
          <li>The educational entity may stop using the service and export its data using the available CSV and report tools before closure.</li>
          <li>Provisions that by their nature survive termination (including ownership, disclaimers, liability limits and governing law) remain in effect.</li>
        </ul>

        <h2>12. Amendments</h2>
        <p>We may update these Terms; material changes will be notified with reasonable advance notice where practicable. Continued use after changes take effect constitutes acceptance of the updated Terms.</p>

        <h2>13. Governing law and disputes</h2>
        <p>These Terms are governed by the laws in force at the principal place of business of the platform operator. The parties will first attempt to resolve any dispute amicably within thirty days; otherwise the competent courts at that place have jurisdiction, unless mandatory law provides otherwise.</p>

        <h2>14. General</h2>
        <p>If any provision is held invalid, the remaining provisions stay in force. Failure to enforce a right is not a waiver. These Terms, together with the Privacy Policy, constitute the entire agreement regarding use of the platform.</p>

        <h2>15. Contact</h2>
        <p>For questions about these Terms, contact your entity&apos;s system administrator or use the <a href="/en/help#contact">Help page</a>.</p>
      </>
    );
  }
  return (
    <>
      <LastUpdated lang="ar" />
      <p>تنظّم شروط الاستخدام هذه («الشروط») الوصول إلى منصة <strong>دُرِّي</strong> وبوابة أولياء الأمور واستخدامهما. وباستخدامكم المنصة فإنكم تقرّون بقراءة هذه الشروط وفهمها والموافقة عليها. وإذا كنتم تستخدمون المنصة باسم جهة تعليمية فإنكم تقرّون بأهليتكم لتمثيلها وإلزامها بهذه الشروط.</p>

      <h2>1) التعريفات</h2>
      <ul>
        <li><strong>المنصة:</strong> تطبيق دُرِّي وواجهات API والتقارير وقوالب الطباعة وبوابة أولياء الأمور.</li>
        <li><strong>الجهة التعليمية:</strong> المجمع أو المسجد أو المركز الذي يشغّل حسابه على المنصة.</li>
        <li><strong>المستخدم:</strong> كل مدير أو مشرف أو معلم أو طالب أو ولي أمر لديه بيانات دخول.</li>
      </ul>

      <h2>2) الأهلية والحسابات وأمنها</h2>
      <ul>
        <li>يجب استخدام بيانات دخول صحيحة والحفاظ على سرية كلمات المرور وعدم مشاركة الحساب؛ وكل ما يجري من خلال الحساب يُنسب لصاحبه.</li>
        <li>على مسؤول النظام تغيير أي كلمة مرور مؤقتة فوراً، وتعطيل الحسابات غير المستخدمة، ومراجعة الصلاحيات دورياً.</li>
        <li>الحسابات التجريبية والبيانات العيّنية مخصّصة للتجربة والاطلاع فقط، ولا يجوز استخدامها لسجلات طلاب حقيقية.</li>
      </ul>

      <h2>3) الترخيص المحدود</h2>
      <p>نهبّ إليكم — وفق هذه الشروط — ترخيصاً محدوداً غير حصري وغير قابل للتحويل وقابلاً للإلغاء لاستخدام المنصة للأغراض التعليمية والإدارية الداخلية للجهة التعليمية.</p>

      <h2>4) الاستخدام المقبول</h2>
      <ul>
        <li>يُمنع محاولة الوصول إلى بيانات خارج نطاقكم المصرح به، أو استطلاع الصلاحيات أو تجاوزها، أو تعطيل الخدمة، أو استغلال الثغرات، أو إجراء هندسة عكسية للبرمجيات، أو رفع محتوى ضار.</li>
        <li>يُمنع استخدام المنصة لإرسال رسائل مزعجة، أو جمع بيانات الآخرين دون سند نظامي، أو إدخال محتوى يخالف الأنظمة السارية أو أخلاقيات العمل التعليمي.</li>
      </ul>

      <h2>5) مسؤوليات الجهة التعليمية</h2>
      <ul>
        <li>الجهة مسؤولة عن دقة ومشروعية بيانات الطلاب والمعلمين وأولياء الأمور والسجلات التي تُدخلها، وعن وجود الأساس النظامي والموافقات اللازمة.</li>
        <li>تتولى الجهة إدارة رموز بوابة أولياء الأمور وتسليمها بأمان وتحديد مدتها وإلغاءها عند انتهاء الحاجة إليها.</li>
        <li>على الجهة الاحتفاظ بنسخ احتياطية خاصة بها للبيانات المهمة، وتصدير التقارير الجوهرية دورياً، والالتزام بأنظمة حماية البيانات وخصوصية الأطفال السارية عليها.</li>
      </ul>

      <h2>6) ملكية البيانات والملكية الفكرية</h2>
      <p>تحتفظ الجهة التعليمية بكامل الحقوق في بياناتها. أما برمجيات المنصة وتصميمها ووثائقها وقوالب الطباعة (باستثناء بيانات الجهة) فهي مملوكة لمشغّلي المنصة ومحمية بالأنظمة السارية، ولا يُمنح أي حق سوى الترخيص المحدود أعلاه.</p>

      <h2>7) الخصوصية</h2>
      <p>تتضح معالجتنا للبيانات الشخصية في <a href="/privacy">سياسة الخصوصية</a> التي تُعد جزءاً لا يتجزأ من هذه الشروط.</p>

      <h2>8) توافر الخدمة والصيانة والتغييرات</h2>
      <ul>
        <li>نسعى لتوفير خدمة مستقرة وآمنة، لكن المنصة تُقدَّم «حسب التوافر» وقد تتوقف جزئياً لأعمال الصيانة أو التحديث أو لأسباب خارجة عن إرادتنا المعقولة.</li>
        <li>يجوز لنا تحسين الخدمة أو تعديل مزاياها أو إيقاف بعضها مع إشعار معقول حيثما أمكن.</li>
      </ul>

      <h2>9) إخلاء الضمانات</h2>
      <p>المنصة أداة إدارية ولا تقدّم استشارات قانونية أو شرعية أو مالية أو تربوية. وتبقى القرارات التعليمية والإدارية المبنية على بيانات المنصة من مسؤولية الجهة التعليمية. وضمن الحدود التي يجيزها النظام، تُقدَّم المنصة دون ضمانات ضمنية بالقابلية للتسويق أو الملاءمة لغرض معين أو استمرار التشغيل دون انقطاع.</p>

      <h2>10) حدود المسؤولية</h2>
      <p>ضمن الحدود التي يجيزها النظام الساري، لا يتحمل مشغّلو المنصة المسؤولية عن الأضرار غير المباشرة أو التبعية أو العرضية أو العقابية، ولا عن فقد بيانات لم تحتفظ الجهة بنسخ احتياطية منها أو تصدّرها. وتقتصر المسؤولية الإجمالية الناشئة عن الخدمة أو المتعلقة بها على الرسوم المدفوعة مقابل الخدمة خلال الاثني عشر شهراً السابقة للمطالبة. ولا يُستبعد بهذه الشروط أي مسؤولية لا يجوز استبعادها نظاماً.</p>

      <h2>11) تعليق الخدمة وإنهاؤها</h2>
      <ul>
        <li>يجوز لنا تعليق الوصول أو إنهاؤه عند الإخلال بهذه الشروط، أو عدم السداد، أو إساءة الاستخدام التي تعرّض المنصة أو الآخرين للخطر.</li>
        <li>يجوز للجهة التعليمية التوقف عن استخدام الخدمة وتصدير بياناتها عبر أدوات CSV والتقارير المتاحة قبل الإغلاق.</li>
        <li>تبقى الأحكام التي تقتضي طبيعتها الاستمرار بعد الإنهاء نافذة، بما فيها الملكية وإخلاء الضمانات وحدود المسؤولية والقانون الواجب التطبيق.</li>
      </ul>

      <h2>12) تعديل الشروط</h2>
      <p>يجوز لنا تحديث هذه الشروط، وتُبلَّغ التغييرات الجوهرية بإشعار مسبق معقول حيثما أمكن. ويُعد استمرار الاستخدام بعد سريان التغييرات موافقةً على الشروط المحدّثة.</p>

      <h2>13) القانون الواجب التطبيق وتسوية المنازعات</h2>
      <p>تخضع هذه الشروط لأنظمة الدولة السارية في المركز الرئيسي لأعمال مشغّل المنصة. ويسعى الطرفان أولاً إلى تسوية أي نزاع ودياً خلال ثلاثين يوماً، وإلا اختصت المحاكم المختصة في ذلك المكان، ما لم تقضِ الأنظمة الآمرة بغير ذلك.</p>

      <h2>14) أحكام عامة</h2>
      <p>إذا قُضي ببطلان أي حكم بقي سائر الأحكام نافذاً، ولا يُعد عدم استعمال أي حق تنازلاً عنه. وتشكّل هذه الشروط مع سياسة الخصوصية كامل الاتفاق المتعلق باستخدام المنصة.</p>

      <h2>15) التواصل</h2>
      <p>لأي استفسار عن هذه الشروط تواصلوا مع مسؤول النظام في جهتكم أو عبر <a href="/help#contact">صفحة المساعدة</a>.</p>
    </>
  );
}

export function HelpContent({ lang }: { lang: PublicLang }) {
  if (lang === 'en') {
    return (
      <>
        <h2>1. Set up the platform</h2>
        <ol>
          <li>Sign in as the system administrator through the <a href="/">platform login</a> and change any temporary password immediately.</li>
          <li>From the “Complexes &amp; Mosques” screen, create the complex and then its mosques.</li>
          <li>From “Circles”, “Levels” and “Teachers”, build the educational structure and assign teachers to circles.</li>
          <li>From “Users &amp; Permissions”, create accounts and assign the appropriate roles and scopes.</li>
          <li>From “Settings &amp; Branding”, set the organization name, academic year, logo, color theme, print identity and default interface language.</li>
        </ol>

        <h2>2. Importing students and teachers</h2>
        <ul>
          <li>From the “Import &amp; Export” screen, download the CSV template for the desired entity.</li>
          <li>Upload the file or paste its content, then click “Preview before committing” to review valid, duplicate and rejected rows with reasons.</li>
          <li>When satisfied, click “Confirm import”; the process is atomic and invalid rows are never partially applied.</li>
          <li>Use UTF-8 CSV files (up to 2MB) with the exact column names of the template. You can export current data to CSV at any time from the same screen and from Reports.</li>
        </ul>

        <h2>3. Roles and scopes</h2>
        <ul>
          <li><strong>System administrator:</strong> manages global settings, users, permissions, branding and views the audit log.</li>
          <li><strong>Complex manager:</strong> manages the mosques, circles, students, teachers and reports within their complex.</li>
          <li><strong>Mosque supervisor:</strong> follows up circles, attendance and students of their mosque.</li>
          <li><strong>Teacher:</strong> records recitation sessions, attendance, plans and exams for students of their assigned circles.</li>
          <li><strong>Student:</strong> signs in to view their own progress.</li>
          <li><strong>Guardian:</strong> signs in through the guardian portal with a personal token linked to one student.</li>
        </ul>
        <p>Authorization is enforced on the server for every read and write; hiding a button in the interface is never a security control.</p>

        <h2>4. Guardian portal</h2>
        <p>From the “Guardian Tokens” screen, a supervisor issues a personal token for a student and hands it to the guardian. The raw token is shown only once at issue or rotation; only its hash is stored. You can set a validity period, rotate or revoke the token at any time, and all sessions linked to it are revoked immediately. The guardian then sees only that student&apos;s notifications, plans, exams, certificates, recent sessions and attendance record.</p>

        <h2>5. Language and direction</h2>
        <p>The interface is fully available in Arabic (RTL) and English (LTR). Switch the language from the app header, the login screen, the guardian portal or the language link on public pages; the platform remembers your choice in the browser, and the organization&apos;s default language applies when no personal preference is stored. Dates, numbers, grade labels and surah names follow the active language.</p>

        <h2>6. Privacy, security and backups</h2>
        <p>Review the <a href="/en/privacy">Privacy Policy</a> and <a href="/en/terms">Terms of Use</a>. We recommend scheduling regular database backups and exporting critical reports to CSV periodically. Report any suspected account compromise to your system administrator immediately.</p>

        <h2>7. Frequently asked questions</h2>
        <h3>Does the platform work on mobile?</h3>
        <p>Yes. All screens are responsive from phones to wide desktops, and import/export works from modern mobile browsers.</p>
        <h3>Can each complex customize its identity?</h3>
        <p>Yes. From “Settings &amp; Branding”, a complex manager can pick a color theme and logo for their complex within their scope, and the system administrator can set global print identity, fonts and colors.</p>
        <h3>Is data preserved if the connection drops?</h3>
        <p>The platform shows a clear message when the network fails and keeps your form inputs; operations are saved on the server only after confirmation.</p>
        <h3>Can we export our data?</h3>
        <p>Yes. Students, teachers, sessions, attendance and exam results can be exported to CSV according to your scope, and reports can be printed or saved as PDF from the browser print dialog.</p>
        <h3>Does the platform support English?</h3>
        <p>Yes, the full interface — including screens, dialogs, validation messages, dates, labels and these public pages — is available in English as well as Arabic.</p>

        <h2 id="contact">8. Contact and support</h2>
        <p>For technical support, privacy requests or questions about the Terms, contact the system administrator of your educational entity. You can also review the <a href="/en/privacy">Privacy Policy</a>, <a href="/en/terms">Terms of Use</a> and <a href="/en/status">Service Status</a>.</p>
      </>
    );
  }
  return (
    <>
      <h2>1) تهيئة المنصة</h2>
      <ol>
        <li>يسجّل مدير النظام الدخول من <a href="/">صفحة دخول المنصة</a> ويغيّر أي كلمة مرور مؤقتة فوراً.</li>
        <li>من شاشة «المجمعات والمساجد» يُنشئ المجمع ثم المساجد التابعة له.</li>
        <li>من «الحلقات» و«المستويات» و«المعلمون» يُنشئ الهيكل التعليمي ويسند المعلمين إلى الحلقات.</li>
        <li>من «المستخدمون والصلاحيات» يُنشئ الحسابات ويسند الأدوار والنطاقات المناسبة.</li>
        <li>من «الإعدادات والتخصيص» يضبط اسم المنظمة والعام الدراسي والشعار والسمة اللونية وهوية الطباعة ولغة الواجهة الافتراضية.</li>
      </ol>

      <h2>2) استيراد الطلاب والمعلمين</h2>
      <ul>
        <li>من شاشة «الاستيراد والتصدير» نزّل قالب CSV المناسب للكيان المطلوب.</li>
        <li>ارفع الملف أو الصق محتواه، ثم اضغط «معاينة قبل الكتابة» لمراجعة الصفوف الصالحة والمكررة والمرفوضة وأسباب الرفض.</li>
        <li>بعد التأكد اضغط «تأكيد الاستيراد»؛ العملية ذرّية ولا تُطبَّق صفوف ناقصة أو جزئية.</li>
        <li>استخدم ملفات CSV بترميز UTF-8 (حتى 2MB) وبأسماء الأعمدة نفسها الواردة في القالب. ويمكنك تصدير البيانات الحالية إلى CSV في أي وقت من الشاشة نفسها ومن شاشة التقارير.</li>
      </ul>

      <h2>3) الأدوار والنطاقات</h2>
      <ul>
        <li><strong>مدير النظام:</strong> يدير الإعدادات العامة والمستخدمين والصلاحيات والهوية ويطّلع على سجل التدقيق.</li>
        <li><strong>مدير المجمع:</strong> يدير مساجد مجمعه وحلقاته وطلابه ومعلميه وتقاريره ضمن نطاقه.</li>
        <li><strong>مشرف المسجد:</strong> يتابع حلقات مسجده وحضورها وطلابها.</li>
        <li><strong>المعلم:</strong> يسجّل جلسات التسميع والحضور والخطط والاختبارات لطلاب حلقاته المسندة إليه.</li>
        <li><strong>الطالب:</strong> يدخل لمتابعة تقدمه الشخصي.</li>
        <li><strong>ولي الأمر:</strong> يدخل عبر بوابة أولياء الأمور برمز شخصي مرتبط بطالب واحد.</li>
      </ul>
      <p>التحقق من الصلاحيات يُطبَّق على الخادم في كل قراءة وكتابة؛ إخفاء زر في الواجهة ليس إجراءً أمنياً.</p>

      <h2>4) بوابة أولياء الأمور</h2>
      <p>من شاشة «رموز أولياء الأمور» يُصدر المشرف رمزاً شخصياً للطالب ويُسلّمه لولي الأمر. يُعرض الرمز الخام مرة واحدة فقط عند الإصدار أو التدوير، ولا تُحفظ إلا تجزئته. يمكن ضبط مدة الصلاحية وتدوير الرمز أو إلغاؤه في أي وقت، وتُلغى فوراً كل الجلسات المرتبطة به. بعدها يرى ولي الأمر إشعارات الطالب وخططه واختباراته وشهاداته وجلساته الأخيرة وسجل حضوره فقط.</p>

      <h2>5) اللغة والاتجاه</h2>
      <p>الواجهة متاحة بالكامل بالعربية (RTL) والإنجليزية (LTR). بدّل اللغة من ترويسة التطبيق أو شاشة الدخول أو بوابة ولي الأمر أو رابط اللغة في الصفحات العامة؛ تحفظ المنصة اختيارك في المتصفح، وتُطبَّق لغة المنظمة الافتراضية عند عدم وجود تفضيل شخصي محفوظ. وتتبع التواريخ والأرقام وتسميات التقديرات وأسماء السور اللغة النشطة.</p>

      <h2>6) الخصوصية والأمن والنسخ الاحتياطي</h2>
      <p>راجعوا <a href="/privacy">سياسة الخصوصية</a> و<a href="/terms">شروط الاستخدام</a>. نوصي بجدولة نسخ احتياطية دورية لقاعدة البيانات وتصدير التقارير المهمة إلى CSV بشكل منتظم. وأبلغوا مسؤول النظام فوراً عند أي اشتباه في اختراق حساب.</p>

      <h2>7) أسئلة شائعة</h2>
      <h3>هل تعمل المنصة على الجوال؟</h3>
      <p>نعم، جميع الشاشات متجاوبة من الهاتف إلى الشاشات العريضة، والاستيراد والتصدير يعملان من متصفحات الجوال الحديثة.</p>
      <h3>هل يمكن لكل مجمع تخصيص هويته؟</h3>
      <p>نعم، من «الإعدادات والتخصيص» يختار مدير المجمع سمة لونية وشعاراً خاصين بمجمعه ضمن نطاقه، ويضبط مدير النظام هوية الطباعة والخطوط والألوان العامة.</p>
      <h3>هل تُحفظ البيانات عند انقطاع الاتصال؟</h3>
      <p>تُظهر المنصة رسالة واضحة عند فشل الشبكة وتحتفظ بمدخلات النموذج، ولا تُحفظ العمليات على الخادم إلا بعد تأكيدها.</p>
      <h3>هل يمكن تصدير بياناتنا؟</h3>
      <p>نعم، يمكن تصدير الطلاب والمعلمين والجلسات والحضور ونتائج الاختبارات إلى CSV وفق نطاقك، وطباعة التقارير أو حفظها PDF من نافذة الطباعة في المتصفح.</p>
      <h3>هل تدعم المنصة الإنجليزية؟</h3>
      <p>نعم، الواجهة كاملة — بما فيها الشاشات والنوافذ ورسائل التحقق والتواريخ والتسميات وهذه الصفحات العامة — متاحة بالإنجليزية كما هي بالعربية.</p>

      <h2 id="contact">8) التواصل والدعم</h2>
      <p>للدعم الفني أو استفسارات الخصوصية والشروط تواصلوا مع مسؤول النظام في جهتكم التعليمية. يمكنكم أيضاً مراجعة <a href="/privacy">سياسة الخصوصية</a> و<a href="/terms">شروط الاستخدام</a> و<a href="/status">حالة الخدمة</a>.</p>
    </>
  );
}

export function StatusContent({ lang, dbOk, checkedAt }: { lang: PublicLang; dbOk: boolean; checkedAt: string }) {
  const rows = lang === 'en'
    ? [
        { name: 'Platform interface & guardian portal', ok: true, note: 'Hosting and the core web service are operating.' },
        { name: 'Database', ok: dbOk, note: dbOk ? 'The database connection is healthy.' : 'The database connection is currently unavailable; some screens may not load their data.' },
      ]
    : [
        { name: 'واجهة المنصة وبوابة أولياء الأمور', ok: true, note: 'الاستضافة والخدمة الأساسية تعملان.' },
        { name: 'قاعدة البيانات', ok: dbOk, note: dbOk ? 'الاتصال بقاعدة البيانات يعمل.' : 'تعذّر الاتصال بقاعدة البيانات حالياً؛ بعض الشاشات قد لا تحمّل بياناتها.' },
      ];
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2" role="list" aria-label={lang === 'en' ? 'Service components' : 'مكوّنات الخدمة'}>
        {rows.map((r) => (
          <div key={r.name} role="listitem" className="rounded-2xl border border-white/10 bg-white/[0.05] p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-white">{r.name}</span>
              <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${r.ok ? 'bg-brand/15 text-brand' : 'bg-destructive/15 text-destructive'}`}>
                <span aria-hidden className={`size-2 rounded-full ${r.ok ? 'bg-brand' : 'bg-destructive'}`} />
                {lang === 'en' ? (r.ok ? 'Operational' : 'Affected') : (r.ok ? 'تعمل' : 'متأثرة')}
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-white/65">{r.note}</p>
          </div>
        ))}
      </div>
      <p className="text-xs text-white/50">
        {lang === 'en' ? `Last checked: ${checkedAt} (Riyadh time). ` : `آخر فحص: ${checkedAt} (بتوقيت الرياض). `}
        {lang === 'en' ? 'For details about security and privacy see the ' : 'لتفاصيل أكثر عن الأمان والخصوصية راجع '}
        <a href={lang === 'en' ? '/en/privacy' : '/privacy'}>{lang === 'en' ? 'Privacy Policy' : 'سياسة الخصوصية'}</a>.
      </p>
    </>
  );
}
