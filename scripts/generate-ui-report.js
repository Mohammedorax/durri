// تقرير حالة الواجهة — توليد docx عربي RTL
// وفق مهارة docx: R1 (Pure Paragraph) + لوحة DS-1، معمَّلة للاتجاه من اليمين
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
  ImageRun, PageBreak, Header, Footer, PageNumber, NumberFormat,
  AlignmentType, HeadingLevel, WidthType, BorderStyle, ShadingType,
  TableOfContents, SectionType, TableLayoutType, PageOrientation,
} = require('docx');
const fs = require('fs');

// ── لوحة DS-1 Deep Sea (تقرير عام — انسجام مع هوية الزمرد/الذهب) ──
const P = {
  bg: '0B1C2C', accent: '529286',
  cover: { titleColor: 'FFFFFF', subtitleColor: 'B0B8C0', metaColor: '90989F', footerColor: '687078' },
  table: { headerBg: '529286', headerText: 'FFFFFF', accentLine: '529286', innerLine: 'BECFCC', surface: 'E8ECEB' },
  ink: '0B1C2C', // لون العناوين في المتن
};
const ARF = { ascii: 'Arial', hAnsi: 'Arial', cs: 'Arial' };

const NB = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
const noBorders = { top: NB, bottom: NB, left: NB, right: NB };
const allNoBorders = { top: NB, bottom: NB, left: NB, right: NB, insideHorizontal: NB, insideVertical: NB };

// ── مساعدات عربية RTL ──
function ar(text, opts = {}) {
  return new TextRun({ text, rightToLeft: true, font: ARF, ...opts });
}
function bodyP(text, opts = {}) {
  return new Paragraph({
    bidirectional: true,
    alignment: AlignmentType.JUSTIFIED,
    spacing: { line: 312, after: 120 },
    children: [ar(text, { size: 24, color: '000000' })],
    ...opts,
  });
}
function h1(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1, bidirectional: true,
    alignment: AlignmentType.CENTER,
    spacing: { before: 360, after: 160, line: 380, lineRule: 'atLeast' },
    children: [ar(text, { size: 32, bold: true, color: P.ink })],
  });
}
function h2(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2, bidirectional: true,
    alignment: AlignmentType.START,
    spacing: { before: 240, after: 120, line: 360, lineRule: 'atLeast' },
    children: [ar(text, { size: 30, bold: true, color: P.ink })],
  });
}
function caption(text) {
  return new Paragraph({
    bidirectional: true, alignment: AlignmentType.CENTER,
    spacing: { before: 80, after: 200, line: 312 },
    children: [ar(text, { size: 21, color: '505050' })],
  });
}
function tableTitle(text) {
  return new Paragraph({
    bidirectional: true, alignment: AlignmentType.START, keepNext: true,
    spacing: { before: 160, after: 80, line: 312 },
    children: [ar(text, { size: 21, bold: true, color: P.ink })],
  });
}

// ── جدول أفقي الخطوط (نمط Horizontal-Only) بألوان DS-1 وبصريًا من اليمين ──
function makeTable(headers, rows, widths) {
  const cellPara = (text, bold, color, center) => new Paragraph({
    bidirectional: true,
    alignment: center ? AlignmentType.CENTER : AlignmentType.START,
    spacing: { line: 312 },
    children: [ar(String(text), { size: 21, bold: !!bold, color })],
  });
  return new Table({
    visuallyRightToLeft: true,
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    borders: {
      top: { style: BorderStyle.SINGLE, size: 2, color: P.table.accentLine },
      bottom: { style: BorderStyle.SINGLE, size: 2, color: P.table.accentLine },
      left: NB, right: NB,
      insideHorizontal: { style: BorderStyle.SINGLE, size: 1, color: P.table.innerLine },
      insideVertical: NB,
    },
    rows: [
      new TableRow({
        tableHeader: true, cantSplit: true,
        children: headers.map((t, i) => new TableCell({
          children: [cellPara(t, true, P.table.headerText, true)],
          shading: { type: ShadingType.CLEAR, fill: P.table.headerBg },
          margins: { top: 60, bottom: 60, left: 120, right: 120 },
          width: { size: widths[i], type: WidthType.PERCENTAGE },
        })),
      }),
      ...rows.map((r) => new TableRow({
        cantSplit: true,
        children: r.map((t, i) => new TableCell({
          children: [cellPara(t, false, '000000', false)],
          margins: { top: 60, bottom: 60, left: 120, right: 120 },
          width: { size: widths[i], type: WidthType.PERCENTAGE },
        })),
      })),
    ],
  });
}

// ── حساب تخطيط عنوان الغلاف (نسخة width-aware من design-system) ──
function estimateTextWidth(text, pt) {
  let w = 0;
  for (const ch of text) {
    const code = ch.codePointAt(0);
    const isCJK = (code >= 0x4e00 && code <= 0x9fff) || (code >= 0x3000 && code <= 0x303f);
    w += isCJK ? pt * 20 : pt * 11;
  }
  return w;
}
function calcTitleLayout(title, maxWidthTwips, preferredPt = 40, minPt = 24) {
  let titlePt = preferredPt;
  while (titlePt > minPt && estimateTextWidth(title, titlePt) > maxWidthTwips) titlePt -= 2;
  const lines = [];
  if (estimateTextWidth(title, titlePt) <= maxWidthTwips) { lines.push(title); }
  else {
    // كسر عند المسافات فقط (عربية)
    const words = title.split(' ');
    let cur = '';
    for (const wd of words) {
      const t = cur ? cur + ' ' + wd : wd;
      if (estimateTextWidth(t, titlePt) > maxWidthTwips && cur) { lines.push(cur); cur = wd; }
      else cur = t;
    }
    if (cur) lines.push(cur);
    if (lines.length > 1 && [...lines[lines.length - 1]].length <= 2) {
      const last = lines.pop(); lines[lines.length - 1] += ' ' + last;
    }
  }
  return { titlePt, titleLines: lines };
}
function calcCoverSpacing(params) {
  const { titleLineCount = 1, titlePt = 36, hasSubtitle = false, hasEnglishLabel = false,
    metaLineCount = 0, fixedHeight = 800, pageHeight = 16838, marginTop = 0, marginBottom = 0 } = params;
  const SAFETY = 1200;
  const usable = pageHeight - marginTop - marginBottom - SAFETY;
  const titleH = titleLineCount * (titlePt * 23 + 200);
  const subH = hasSubtitle ? (12 * 23 + 600) : 0;
  const engH = hasEnglishLabel ? (9 * 23 + 600) : 0;
  const metaH = metaLineCount * (10 * 23 + 100);
  const implicit = 3 * 300;
  const content = titleH + subH + engH + metaH + fixedHeight + implicit;
  const remaining = Math.max(usable - content, 400);
  const FOOTER_MIN = 800;
  const rawTop = Math.floor(remaining * 0.45);
  const rawBottom = Math.floor(remaining * 0.45);
  const bottomSpacing = Math.max(rawBottom, FOOTER_MIN);
  const topSpacing = Math.max(rawTop - Math.max(0, FOOTER_MIN - rawBottom), 400);
  const midSpacing = Math.max(remaining - topSpacing - bottomSpacing, 0);
  return { topSpacing, midSpacing, bottomSpacing };
}

// ── وصفة R1 معمَّلة RTL: خلفية داكنة كاملة، نص من اليمين، زخرفة بحدود فقرات فقط ──
function buildCoverR1RTL(config) {
  const padR = 1200, padL = 800;
  const availableWidth = 11906 - padR - padL - 300;
  const { titlePt, titleLines } = calcTitleLayout(config.title, availableWidth, 40, 24);
  const titleSize = titlePt * 2;
  const spacing = calcCoverSpacing({
    titleLineCount: titleLines.length, titlePt,
    hasSubtitle: !!config.subtitle, hasEnglishLabel: !!config.englishLabel,
    metaLineCount: (config.metaLines || []).length, fixedHeight: 400,
  });
  const accentRight = { style: BorderStyle.SINGLE, size: 8, color: P.accent, space: 12 };
  const children = [];

  children.push(new Paragraph({ spacing: { before: spacing.topSpacing } }));

  // الشارة الإنجليزية بحد سفلي بلون التوكيد
  children.push(new Paragraph({
    bidirectional: true, alignment: AlignmentType.START,
    indent: { right: padR, left: padL }, spacing: { after: 500 },
    border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: P.accent, space: 8 } },
    children: [new TextRun({ text: config.englishLabel.split('').join('  '), size: 18, color: P.accent, font: ARF, characterSpacing: 40 })],
  }));

  // العنوان الرئيسي بحجم محسوب وتباعد أسطر صريح (قاعدة 8)
  for (let i = 0; i < titleLines.length; i++) {
    children.push(new Paragraph({
      bidirectional: true, alignment: AlignmentType.START,
      indent: { right: padR },
      spacing: { after: i < titleLines.length - 1 ? 100 : 300, line: Math.ceil(titlePt * 23), lineRule: 'atLeast' },
      children: [ar(titleLines[i], { size: titleSize, bold: true, color: P.cover.titleColor })],
    }));
  }

  // العنوان الفرعي
  if (config.subtitle) {
    children.push(new Paragraph({
      bidirectional: true, alignment: AlignmentType.START,
      indent: { right: padR }, spacing: { after: 800, line: 340, lineRule: 'atLeast' },
      children: [ar(config.subtitle, { size: 24, color: P.cover.subtitleColor })],
    }));
  }

  // أسطر التعريف بشريط توكيد على الحافة اليمنى
  for (const line of (config.metaLines || [])) {
    children.push(new Paragraph({
      bidirectional: true, alignment: AlignmentType.START,
      indent: { right: padR + 200 }, spacing: { after: 80, line: 320, lineRule: 'atLeast' },
      border: { right: accentRight },
      children: [ar(line, { size: 24, color: P.cover.metaColor })],
    }));
  }

  children.push(new Paragraph({ spacing: { before: spacing.bottomSpacing } }));

  // ذيل الغلاف بفاصل علوي
  children.push(new Paragraph({
    bidirectional: true, alignment: AlignmentType.START,
    indent: { right: padR, left: padL },
    border: { top: { style: BorderStyle.SINGLE, size: 2, color: P.accent, space: 8 } },
    spacing: { before: 200 },
    children: [
      ar(config.footerRight || '', { size: 16, color: P.cover.footerColor }),
      new TextRun({ text: '                                        ' }),
      ar(config.footerLeft || '', { size: 16, color: P.cover.footerColor }),
    ],
  }));

  return [new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    borders: allNoBorders,
    rows: [new TableRow({
      height: { value: 16838, rule: 'exact' },
      children: [new TableCell({
        shading: { type: ShadingType.CLEAR, fill: P.bg }, borders: noBorders,
        verticalAlign: 'top',
        children,
      })],
    })],
  })];
}

// ── تذييل رقم الصفحة ──
function pageFooter() {
  return new Footer({ children: [new Paragraph({
    alignment: AlignmentType.CENTER,
    children: [new TextRun({ children: [PageNumber.CURRENT], size: 18, color: '808080', font: ARF })],
  })] });
}
function docHeader() {
  return new Header({ children: [new Paragraph({
    bidirectional: true, alignment: AlignmentType.CENTER,
    children: [ar('تقرير حالة الواجهة — منصة إدارة التحفيظ', { size: 18, color: '808080' })],
  })] });
}

// ═══ المتن ═══
const chartBuf = fs.readFileSync('/home/z/my-project/download/assets/contrast-chart.png');

const body = [];

// 1) الملخص التنفيذي
body.push(h1('أولًا: الملخص التنفيذي'));
body.push(bodyP('تقدم هذا التقرير مراجعة فنية شاملة لحالة واجهة منصة إدارة التحفيظ بعد جولتي تحسين متتاليتين: الأولى ترقية شاملة بأسلوب الزجاج السائل المستوحى من لغة Apple التصميمية، والثانية تحسين جذري للوضع الليلي وضبابية الزجاج وتناغم تقسيم الشاشة الجانبية. بنيت المراجعة على أربعة أسس متكاملة: قراءة مباشرة لمصدر الشيفرة، سبع لقطات فوتوغرافية من متصفح حقيقي تغطي الوضعين الفاتح والداكن على شاشات سطح المكتب والجوال، بوابة جودة آلية كاملة، وحسبة تباين برمجية وفق معادلة WCAG للإضاءة النسبية.'));
body.push(bodyP('النتيجة الإجمالية إيجابية: أصبحت المنصة تمتلك نظام تصميم زجاجي موحدًا بأربع كثافات موثقة برموز مركزية، ووضعًا ليليًا صبغه لون الهوية ذاته فيتكيف تلقائيًا مع أي سمة، وتباينات نصوص تجتاز الحد الأدنى (AA) بمعدل آمن، وبوابة جودة خضراء بالكامل من فحص الأنواع حتى بناء الإنتاج. في المقابل، رصدت المراجعة ثلاث ثغرات جوهرية يجب معالجتها قبل أي نشر للاستخدام الفعلي، أهمها وميض المظهر الفاتح لدى مستخدمي الوضع الداكن عند إعادة تحميل الصفحة، وشاشة الدخول التي تظل فاتحة دائمًا. جميع الثغرات المتبقية محددة الدليل والحل، وتقدر المعالجة الكاملة لأهمها بأقل من يوم عمل.'));

// 2) الخلفية والأهداف ونطاق المراجعة
body.push(h1('ثانيًا: الخلفية والأهداف ونطاق المراجعة'));
body.push(bodyP('جاءت جولة الترقية الأولى استجابة لطلب تطوير الواجهات بأسلوب Liquid Glass مع تحقيق أعلى مستوى من الأناقة والاتساق البصري، مع قيود صريحة: المحافظة الكاملة على الهوية البصرية والشعار والوظائف، ودعم الوضعين الفاتح والداكن واتجاه RTL، ومراعاة معايير WCAG 2.2 AA، وتوفير بدائل عند ضعف الأداء أو تفضيل تقليل الحركة والشفافية. وجاءت الجولة الثانية لتحسين الوضع الليلي وملاءمة الزجاج وجماليته وضبابيته، وتحسين تقسيم الشاشة الجانبية بسلاسة وتناغم، وإصلاح تناغم النصوص والعناصر في الليل.'));
body.push(bodyP('يقتصر نطاق هذه المراجعة على طبقة الواجهة: رموز التصميم في ورقة الأنماط العامة، ومكونات واجهة المستخدم، وشاشات التطبيق وبنيتها، وحركات وانتقالات الطبقة الأمامية. لا يغطي التقرير منطق الخادم وقاعدة البيانات إلا بنقطة واحدة تتقاطع مع الواجهة وهي بيانات العرض التجريبية الموجودة حاليًا في القاعدة، ولا يغطي ملفات الخدمة وبيان الويب إلا بالإشارة إلى وجودها. جمهور التقرير هو فريق تطوير المنصة ومسؤول اتخاذ قرار الإنتاج، وقد رُتبت نتائجه من الحقائق المتحقق منها إلى التوصيات القابلة للتنفيذ.'));

// 3) المنهجية
body.push(h1('ثالثًا: منهجية الفحص وأساس النتائج'));
body.push(bodyP('اعتمد الفحص على أربع أدوات متكاملة. أولها قراءة مباشرة للشيفرة المصدرية في ورقة الأنماط العامة وملف الهيكل الرئيسي ومكونات الواجهة القياسية (الأزرار والحقول والشارات وطبقات الحوارات والتنبيهات)، للتحقق من الرموز والقيم لا من الانطباعات. وثانيها الفحص البصري عبر متصفح آلي حقيقي: تسجيل دخول فعلي ثم لقطات للوحة الرئيسية وقائمة الحساب وحوار إنشاء حلقة ولوحة التنقل الجانبية، بالوضعين الفاتح والداكن، وبعرض سطح مكتب 1440 بكسل وعرض جوال 375 بكسل، مع اختبار ذهابًا وإيابًا لمفتاح المظهر والتحقق من حفظ الاختيار محليًا.'));
body.push(bodyP('وثالثها بوابة الجودة الآلية: فحص الأنواع، وفحص قواعد الكتابة، وحزمة اختبارات الخادم الكاملة، وبناء الإنتاج، ثم تشغيل نسخة إنتاجية والتحقق من نقطة الفحص الصحي. ورابعها حسبة تباين برمجية باستخدام معادلة الإضاءة النسبية المعتمدة في WCAG بعد التحويل الخطي لمكونات sRGB، طُبقت على أزواج الألوان الحرجة في سمة الذهب الحالية. واسترشدت القرارات التصميمية بثلاثة مراجع عامة: مبادئ الخامات في دليل Apple لواجهات الإنسان (مبدأ الطبقتين: المحتوى معتم والزجاج للتحكم العائم)، ودليل ui-skills (أهداف لمس لا تقل عن 44 بكسل وحلقات تركيز مرئية)، وقواعد مكافحة الرتابة في مشروع impeccable (لا بطاقات داخل بطاقات، لا نص رمادي على خلفية ملونة). ويجدر التصريح بما لم يُفحص بصريًا: مظهر التنبيهات المنبثقة في الوضع الداكن فُحص بالكود فقط، ومحاكاة تفضيل تقليل الشفافية لم تُشغَّل في المتصفح لأن أدوات الفحص المتاحة لا تدعم محاكتها، وإن كان الكود البديل موثقًا ومكتوبًا.'));

// 4) الإصلاحات والتحسينات
body.push(h1('رابعًا: الإصلاحات والتحسينات المنفذة'));
body.push(h2('4-1 نظام التصميم الزجاجي الموحد'));
body.push(bodyP('انتقلت كثافات الزجاج من أنماط متفرقة إلى نظام موحد برموز مركزية: متغيرات كثافات أربع — الزجاج العام للبطاقات، وزجاج الهيكل للترويسة والشريط الجانبي، وزجاج اللوحات للحوارات والقوائم، وزجاج الرقاقة لعناصر التحكم الصغيرة كالأزرار المحدودة والشارات — يضبط كل منها نسبة التعتيم وشدة التشبع وعمق الضباب، فوق متغيرات وهج الحافة والعدسة الركنية. وجمعت طبقة واحدة فوق كل سطح زجاجي وهجَي الحافة العلوية والعدسة الركنية الخافتة معًا، وهو ما يعطي انكسار الضوء المميز للزجاج السائل دون تكلفة طبقات إضافية. كما وُحدت مدد الحركة في ثلاثة رموز (سريع ومتوسط وبطيء) فوق منحنيات الارتداد الطبيعية القائمة، وصار للنظام صوت توثيقي داخل الشيفرة عبر تعليقات عربية تشرح كل قرار.'));
body.push(h2('4-2 الوضع الليلي المتناغم مع الهوية'));
body.push(bodyP('كانت لوحة الوضع الليلي قبل التحسين محايدة رمادية تمامًا بصفر تشبع لوني، فكانت تعطي إحساسًا عامًا لا يتذوق هوية المنصة. عولج ذلك بصبغة قزحية الهوية الخافتة على كل المحايدات الليلية: الخلفية والبطاقات والسطوح الثانوية والحدود والحقول، بشدة تشبع تتراوح بين 1 و1.2 بالمئة من وحدة الإدراك اللوني — وهي شدة تُقرأ كدفء هويّ لا كتلوين صريح. والأهم أن رموز تكيّف الهوية ليلًا صارت مشتقة رياضيًا من لون الهوية نفسه بدل قيم ثابتة، فالحبة النشطة في التنقل صيرة داكنة مصبوغة بهوية السمة الحالية وبنص فاتح مشتق منها، والبرهان العملي على ذلك أن بيانات الخادم انتقلت أثناء الفحص من سمة الزمرد إلى سمة الذهب فانسجم الوضع الليلي معها تلقائيًا دون أي تعديل إضافي. كما رُفع فص الحدود والحقول ليلًا فظهرت الشعيرات الزجاجية في الظلام، وصارت حلقة التركيز بلون الهوية.'));
body.push(h2('4-3 كشف التوهج المحبوس وعمق الطبقات'));
body.push(bodyP('أهم اكتشاف في الجولة الثانية أن التوهج الهووي الخلفي — الأرضية الضوئية التي ينكسر عليها الزجاج — كان محبوسًا خلف غلافين معتمين يحجبان طبقة الخلفية الثابتة، فكان الزجاج يُرسم فوق أرضية مسطحة بلا ضوء يكسر عليه. بإزالة الغلافين ظهر التوهج فعليًا في الوضعين، وأصبح بإمكان البطاقات أن تلتقط صبغة الهوية من الخلفية عبر تمويهها. وليلًا رُفع زخم التوهج إلى 26 بالمئة و20 بالمئة للطبقتين الرئيسيتين لأن الانكسار في الظلام يحتاج ضوءًا أوضح. وتعمت طبقات الحوارات الأربع (الحوار واللوحة الجانبية والمنزلق وتأكيد الخطورة) خلفية السطح بشفافية سوداء مع تمويه خفيف بقيمة بكسلين، فتضاعف إحساس طفو الزجاج فوق المحتوى.'));
body.push(h2('4-4 تقسيم الشاشة الجانبية وتناغم البنية'));
body.push(bodyP('رُبط تقسيم الشاشة بالهوية عبر شعرة لونية رأسية متدرجة على حافة الشريط الجانبي المواجهة للمحتوى، امتدادًا للشعرة الأفقية أسفل الترويسة، فتطابقت علامتا الهوية على محورَي التقسيم. وصُحح تباين عناوين مجموعات التنقل من شفافية حدية (70 بالمئة من لون متقدم) إلى قيمة مقروءة في الوضعين، وأصبح وهج الحبة النشطة يتبع متغير الزجاج فيشتد ليلًا ويخف نهارًا بدل قيمة ثابتة مضمنة، وأضيف إيقاع تنفس أفقي أوسع لمحتوى الشاشات الكبيرة. وفي الصعيد العام وُحدت أشرطة تمرير رفيعة متحفظة بلون متقدم رمادي، وصار تحديد النص بلون الهوية بدل الأزرق الافتراضي للمتصفح.'));
body.push(h2('4-5 المكونات والحركة والتفاعل'));
body.push(bodyP('أضيفت للأزرار الصلبة حافة انعكاسية علوية توحي بسطح زجاجي مضغوط، مع ضغطة مرنة قصيرة المدة (98 بالمئة من الحجم خلال 150 ملي ثانية) توفّر تغذية راجعة فورية، وانتقل زر الحدود إلى كثافة زجاج الرقاقة. وصارت الحقول زجاجية بهاج علوي داخلي وتركيز متوهج بلون الهوية، والشارات الثانوية صبغة زجاجية شفافة، والتنبيهات المنبثقة خلفية زجاجية عبر متغيرات النظام. وأضيفت حركة تنفس للطبقة الضوئية الخلفية بمدة ست عشرة ثانية على خاصية العتامة المركَّبة الرخيصة معالجيًا، وهي حركة تُطفأ تلقائيًا لدى من يفضل تقليل الحركة عبر قاعدة ساكنة شاملة.'));
body.push(tableTitle('الجدول 1: ملفات التغيير الرئيسية وأثرها'));
body.push(makeTable(
  ['الملف أو المسار', 'مجال التغيير', 'الأثر المباشر'],
  [
    ['src/app/globals.css', 'رموز النظام، كثافات الزجاج الأربع، صبغة الليل، بدائل الوصولية', 'مصدر الحقيقة الواحد للهوية والزجاج'],
    ['src/app/page.tsx', 'الهيكل، الشريط الجانبي والشعرة الرأسية، مفتاح المظهر', 'الوضع الداكن يعمل ذهابًا وإيابًا مع الحفظ'],
    ['button / input / badge', 'حواف انعكاسية، ضغط مرن، حقول وشارات زجاجية', 'لمسة فاخرة موحدة على مستوى كل النماذج'],
    ['dialog / sheet / drawer / alert-dialog', 'تمويه خلفي لطبقات الطفو', 'عمق بصري للحوارات والقوائم العائمة'],
    ['sonner.tsx', 'خلفية زجاجية للتنبيهات عبر متغيرات النظام', 'تناسق التنبيهات مع الوضعين'],
    ['scripts/patch-*.py', 'رقعات تحسين قابلة لإعادة التشغيل', 'استعادة وتوثيق كل تغيير خطوة بخطوة'],
  ],
  [28, 42, 30]
));
body.push(bodyP('يلخص الجدول الأول التوزيع المكاني للتغييرات؛ ويلاحظ أن كل التعديلات تمركزت في طبقة الرموز والمكونات القياسية دون المساس بشعارات المنصة أو منطق الشاشات، تحقيقًا لقيد المحافظة على الهوية والوظائف.', { spacing: { line: 312, after: 200 } }));

// 5) نتائج التحقق
body.push(h1('خامسًا: نتائج التحقق والجودة'));
body.push(bodyP('اجتازت الواجهة بوابة الجودة كاملة بعد إصلاحين ناتجين عن الفحص نفسه: قاعدة منع تعيين الحالة داخل المؤثرات في القواعد الجديدة ل React، استلزمت إعادة هيكلة حالة مفتاح المظهر من مؤثرين إلى مُهيئ كسول آمن، ثم تصحيح توسع نوعي في القيمة المرجعة. والنتائج النهائية موثقة في الجدول الثاني.'));
body.push(tableTitle('الجدول 2: نتائج بوابة الجودة الآلية'));
body.push(makeTable(
  ['الفحص', 'النتيجة', 'الدلالة'],
  [
    ['فحص الأنواع tsc --noEmit', 'صفر أخطاء', 'سلامة الأنواع في كل الشيفرة المعدلة'],
    ['فحص القواعد eslint', 'نظيف، صفر مخالفات', 'التزام قواعد React الحديثة بما فيها منع setState في المؤثرات'],
    ['اختبارات bun test', '41 ناجحًا وصفر فاشل', 'تغطية الخادم والمصادقة والصلاحيات والنطاقات'],
    ['بناء الإنتاج next build', 'خروج 0', 'جاهزية البناء دون تحذيرات مانعة'],
    ['نسخة إنتاج + /api/health', 'استجابة 200', 'تشغيل حي مؤكد على منفذ الإنتاج'],
  ],
  [30, 25, 45]
));
body.push(bodyP('أما التباين فحُسب برمجيًا لأزواج الألوان الحرجة في سمة الذهب الحالية وفق معادلة WCAG بعد التحويل الخطي لمكونات sRGB، وجاءت النتائج كما في الجدول الثالث والشكل الأول: جميعها تجتاز الحد الأدنى AA لنصوص الجسم (4.5:1)، ويزيد نسبة نص المتن على البطاقة عن ثلاثة أضعاف الحد.', { spacing: { line: 312, after: 160 } }));
body.push(tableTitle('الجدول 3: نِسَب التباين المقاسة برمجيًا'));
body.push(makeTable(
  ['زوج الألوان', 'النسبة المقاسة', 'الحد المطلوب', 'الحكم'],
  [
    ['أبيض على الذهبي (زر التوكيد #a16207)', '4.92 : 1', '4.5 : 1', 'يجتاز AA'],
    ['نص الحبة الداكنة على خلفيتها (الوضع الليلي)', '5.79 : 1', '4.5 : 1', 'يجتاز AA'],
    ['نص المتن على البطاقة الفاتحة', '18.39 : 1', '4.5 : 1', 'يجتاز AA بفارق كبير'],
  ],
  [42, 20, 18, 20]
));
body.push(new Paragraph({
  alignment: AlignmentType.CENTER, spacing: { before: 200, after: 40 },
  children: [new ImageRun({ data: chartBuf, transformation: { width: 500, height: 250 }, type: 'png' })],
}));
body.push(caption('الشكل 1: نِسَب التباين الثلاث المقاسة مقابل حد WCAG 2.2 AA — التسميات داخل الشكل إنجليزية لأداة الرسم، والقيم مطابقة للجدول 3'));
body.push(bodyP('أما الفحص البصري فغطى سبع لقطات: اللوحة الفاتحة، قائمة الحساب بالمفتاح الجديد، اللوحة الداكنة، حوار إنشاء حلقة في الداكن، جدول الحلقات على عرض الجوال، لوحة التنقل الجانبية على الجوال، والفاتح بعد كشف التوهج. لم يُرصد في أي لقطة فائض أفقي عند عرض 375 بكسل، ولا نص مقطوع، ولا بطاقة فارغة، وثبت أن مفتاح المظهر يعمل ذهابًا وإيابًا مع تغيير صنف الجذر وحفظ التفضيل محليًا.', { spacing: { line: 312, after: 200 } }));

// 6) نقاط الضعف
body.push(h1('سادسًا: نقاط الضعف الحالية'));
body.push(h2('6-1 ثغرات جوهرية قبل الإنتاج'));
body.push(bodyP('الأولى والأهم: لا يوجد سكربت ضبط المظهر قبل الترطيب في ملف التخطيط. تهيئة الوضع الداكن تعتمد على مُهيئ كسول داخل مكوّن الهيكل الذي لا يُركَّب إلا بعد جاهزية الجلسة، لذا يرى مستخدم الوضع الداكن وميضًا فاتحًا عند كل إعادة تحميل صلحة للصفحة. خاصية تخفيف تحذير الترطيب موجودة على عنصر html لكنها تخفي التحذير ولا تمنع الوميض؛ والحل القياسي سكربت سطر واحد داخل التخطيط يقرأ المفتاح المحلي قبل الرسم ويضبط صنف الداكن على الجذر. والثانية المرتبطة بها: شاشة الدخول تظل فاتحة دائمًا لأنها تُرسم قبل تركيب الهيكل ولا ترث أي من منطق المظهر، فيراها مستخدم الوضع الداكن سطحًا فاتحًا ساطعًا في أول لقاء مع المنصة — انطباع أول يخالف تجربة بقية التطبيق.'));
body.push(h2('6-2 ضعف بنيوي في شبكة الأمان'));
body.push(bodyP('ثلاث نقاط تخص عمق الحماية لا المظهر. أولها أن مكوّن التنبيهات يستورد خطاف المظهر من حزمة next-themes بينما لا يوجد مزود مظهر في التطبيق أصلًا، فالاستيراد ميت وظيفيًا وتضيف اعتمادًا غير مستخدم؛ ألوان التنبيهات تعمل صحيحًا عبر متغيرات CSS التي تتبع صنف الجذر، فالحذف آمن وموصى به. وثانيها أن حزمة الاختبارات (خمسة ملفات، 41 اختبارًا) تغطي الخادم والصلاحيات والنطاقات حصرًا، ولا يوجد اختبار واجهة واحد آلي: مفتاح المظهر والتنقل والشاشات كلها دون شبكة أمان عند أي تعديل مستقبلي. وثالثها أن التباين حُسب يدويًا على أزواج مختارة فقط، ولم يُجرَ تدقيق وصولية آلي شامل (مثل فحص axe أو تقرير Lighthouse) على الوضعين؛ ما يُترك للاكتشاف اليدوي في المكونات القابلة للتركيز ومسارات التخطي.'));
body.push(h2('6-3 تحسينات مستحسنة ومراقبات'));
body.push(bodyP('أربع نقاط على مستوى الصقل: أهداف اللمس للزر الأيقوني 40 بكسل ولأزرار صفوف الجداول 32 بكسل — فوق حد AA الإلزامي (24 بكسل) لكنها دون المستوى الأمثل 44 بكسل الموصى به في الدلائل؛ وكلفة معالج الرسوميات لأسطح التمويه (نحو عشرين سطحًا ممكنة في الشاشات الكثيفة) بديلة حاليًا فقط عند تفضيل المستخدم لتقليل الشفافية أو التباين الأعلى، دون تدهور تلقائي عند تراجع الأداء؛ وغياب أنماط الطباعة كليًا فطباعة تقارير الإدارة ستخرج بخلفيات زجاجية وتوهج؛ ومفتاح المظهر متاح في قائمة الحساب فقط فاكتشافيته محدودة لمن لا يفتح تلك القائمة. وتضاف ملاحظتان مراقبتان: قاعدة البيانات الحالية مليئة ببيانات عرض تجريبية (سمة الذهب وسجلات بأسماء عشوائية) تُلزم بقرار تنظيف قبل الإنتاج، وتوثيق نظام التصميم يعيش داخل تعليقات الشيفرة دون ملف توثيق مستقل يسهل على أي مطور لاحق الرجوع إليه.'));

// 7) خطة المعالجة
body.push(h1('سابعًا: خطة المعالجة المقترحة'));
body.push(bodyP('رُتبت المعالجات بالأولوية والجهد التقديري في الجدول الرابع، مع مراعاة أن أياها لا يتطلب تبعية خارجية جديدة باستثناء إطار اختبارات الواجهة عند اعتماده. المجموع التقديري للمجموعتين الأولى والثانية (P0 وP1) نحو ست ساعات عمل فعلي، وهي ما يفصل الواجهة الحالية عن حالة جاهزية إنتاج مريحة.'));
body.push(tableTitle('الجدول 4: خطة المعالجة بالأولوية والجهد التقديري'));
body.push(makeTable(
  ['الأولوية', 'الثغرة', 'الإجراء المقترح', 'الجهد'],
  [
    ['P0', 'وميض المظهر قبل الترطيب', 'سكربت مضمّن في التخطيط يقرأ المفتاح المحلي ويضبط صنف الداكن قبل أول رسم', 'نصف ساعة'],
    ['P0', 'شاشة الدخول فاتحة دائمًا', 'توحيد تهيئة المظهر في التخطيط لتشمل شاشة الدخول', 'ساعة'],
    ['P1', 'اعتماد ميت في التنبيهات', 'حذف استيراد next-themes والاكتفاء بمتغيرات CSS', 'ربع ساعة'],
    ['P1', 'غياب اختبارات الواجهة', 'Playwright مع فحص axe للوضعين والاتجاهين', 'نصف يوم'],
    ['P2', 'لا أنماط طباعة', 'قاعدة طباعة تطفئ الزجاج والتوهج وتبيّض الخلفيات', 'ساعة'],
    ['P2', 'كلفة تمويه بلا تدهور تلقائي', 'استعلام يدعم الفيديو/التمويه بكلفة منخفضة ثم تخفيض الكثافات', 'ساعتان'],
    ['P2', 'توثيق نظام التصميم', 'ملف توثيق يشرح الرموز والكثافات الأربع وقراراتها', 'ساعة'],
    ['P3', 'بيانات عرض تجريبية', 'مسح السجلات التجريبية وإعادة سمة الهوية قبل الإنتاج', 'نصف ساعة'],
  ],
  [12, 24, 46, 18]
));
body.push(bodyP('يوصى بتنفيذ المجموعة الأولى (P0) فورًا ومتسلسلة، لأنها تعالج أول انطباع يراه المستخدم الجديد وأكثر ثغرة يلاحظها المستخدم الدائم، ثم المتابعة بالمجموعة الثانية ضمن أول جلسة تطوير قادمة، وإدراج المجموعة الثالثة في صيانة دورية. ويُقترح أن يصبح فحص الوصولية الآلي جزءًا من بوابة الجودة الدائمة حتى لا تتراكم انحرافات التباين والتركيز مستقبلًا.', { spacing: { line: 312, after: 200 } }));

// 8) الخلاصة
body.push(h1('ثامنًا: الخلاصة'));
body.push(bodyP('خرجت الواجهة من جولتي التحسين بأساس تصميمي ناضج: نظام زجاجي موحد الرموز يحترم مبدأ الطبقتين، ووضع ليلي يتذوق الهوية ويتكيف مع أي سمة آليًا، وتباينات موثقة الحسبة تجتاز المعيار، وبوابة جودة خضراء من الأنواع حتى الإنتاج. والثغرات الباقية ليست غموضًا تصميميًا بل قائمة محددة بدليلها وإجراؤها وجهدها، يتصدرها وميض المظهر وشاشة الدخول وغياب اختبارات الواجهة. بمعالجة المجموعتين الأولى والثانية من خطة المعالجة تصبح المنصة مؤهلة لنشر داخلي واثق، وبمعالجة الملاحظات المراقبة تصبح مؤهلة لإنتاج مستقر طويل الأمد.'));

// ═══ تجميع الوثيقة: غلاف / فهرس روماني / متن عربي ═══
const pgSize = { width: 11906, height: 16838, orientation: PageOrientation.PORTRAIT };
const pgMargin = { top: 1440, bottom: 1440, left: 1701, right: 1417 };

const doc = new Document({
  creator: 'منصة إدارة التحفيظ',
  title: 'تقرير حالة الواجهة',
  styles: {
    default: {
      document: {
        run: { font: ARF, size: 24, color: '000000' },
        paragraph: { spacing: { line: 312 } },
      },
      heading1: { run: { font: ARF, size: 32, bold: true, color: P.ink }, paragraph: { spacing: { before: 360, after: 160, line: 380 } } },
      heading2: { run: { font: ARF, size: 30, bold: true, color: P.ink }, paragraph: { spacing: { before: 240, after: 120, line: 360 } } },
      heading3: { run: { font: ARF, size: 28, bold: true, color: P.ink }, paragraph: { spacing: { before: 200, after: 100, line: 340 } } },
    },
  },
  sections: [
    { // 1) الغلاف — هوامش صفرية، بلا ترقيم
      properties: { page: { size: pgSize, margin: { top: 0, bottom: 0, left: 0, right: 0 } } },
      children: buildCoverR1RTL({
        title: 'تقرير حالة الواجهة',
        subtitle: 'الإصلاحات والتحسينات المنفَّذة ونقاط الضعف الحالية',
        englishLabel: 'UI REVIEW REPORT',
        metaLines: [
          'المنصة: منصة إدارة التحفيظ — نظام إدارة مجمعات وحلقات القرآن',
          'النطاق: طبقة الواجهة — نظام الزجاج السائل والوضع الليلي',
          'نوع الوثيقة: تقرير مراجعة فنية (Review)',
          'تاريخ الإصدار: 30 نوفمبر 2026',
        ],
        footerLeft: 'منصة إدارة التحفيظ',
        footerRight: 'نسخة 1.0',
      }),
    },
    { // 2) الفهرس — ترقيم روماني مستقل
      properties: {
        type: SectionType.NEXT_PAGE,
        page: { size: pgSize, margin: pgMargin, pageNumbers: { start: 1, formatType: NumberFormat.UPPER_ROMAN } },
      },
      footers: { default: pageFooter() },
      children: [
        new Paragraph({
          bidirectional: true, alignment: AlignmentType.CENTER,
          spacing: { before: 480, after: 360 },
          children: [ar('المحتويات', { size: 32, bold: true, color: P.ink })],
        }),
        new TableOfContents('Table of Contents', { hyperlink: true, headingStyleRange: '1-2' }),
        new Paragraph({
          bidirectional: true, spacing: { before: 200 },
          children: [ar('ملاحظة: يُنشأ هذا الفهرس عبر رموز الحقول؛ لضمان دقة أرقام الصفحات بعد أي تعديل، انقر بزر الفأرة الأيمن على الفهرس واختر «تحديث الحقل».', { italics: true, size: 18, color: '888888' })],
        }),
      ],
    },
    { // 3) المتن — ترقيم عربي يبدأ من 1
      properties: {
        type: SectionType.NEXT_PAGE,
        page: { size: pgSize, margin: pgMargin, pageNumbers: { start: 1, formatType: NumberFormat.DECIMAL } },
      },
      headers: { default: docHeader() },
      footers: { default: pageFooter() },
      children: body,
    },
  ],
});

Packer.toBuffer(doc).then((buf) => {
  fs.writeFileSync('/home/z/my-project/download/تقرير-حالة-الواجهة.docx', buf);
  console.log('DOCX written');
});
