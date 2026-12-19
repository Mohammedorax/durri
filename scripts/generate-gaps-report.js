// تقرير فجوات المنصة التعليمية — توليد docx عربي RTL (بنية تقرير-حالة-الواجهة المعتمدة)
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
  ImageRun, PageBreak, Header, Footer, PageNumber, NumberFormat,
  AlignmentType, HeadingLevel, WidthType, BorderStyle, ShadingType,
  TableOfContents, SectionType, TableLayoutType, PageOrientation,
} = require('docx');
const fs = require('fs');

const P = {
  bg: '0B1C2C', accent: '529286',
  cover: { titleColor: 'FFFFFF', subtitleColor: 'B0B8C0', metaColor: '90989F', footerColor: '687078' },
  table: { headerBg: '529286', headerText: 'FFFFFF', accentLine: '529286', innerLine: 'BECFCC' },
  ink: '0B1C2C',
};
const ARF = { ascii: 'Arial', hAnsi: 'Arial', cs: 'Arial' };
const NB = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
const noBorders = { top: NB, bottom: NB, left: NB, right: NB };
const allNoBorders = { top: NB, bottom: NB, left: NB, right: NB, insideHorizontal: NB, insideVertical: NB };

function ar(text, opts = {}) { return new TextRun({ text, rightToLeft: true, font: ARF, ...opts }); }
function bodyP(text, opts = {}) {
  return new Paragraph({
    bidirectional: true, alignment: AlignmentType.JUSTIFIED,
    spacing: { line: 312, after: 120 },
    children: [ar(text, { size: 24, color: '000000' })], ...opts,
  });
}
function h1(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1, bidirectional: true, alignment: AlignmentType.CENTER,
    spacing: { before: 360, after: 160, line: 380, lineRule: 'atLeast' },
    children: [ar(text, { size: 32, bold: true, color: P.ink })],
  });
}
function h2(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2, bidirectional: true, alignment: AlignmentType.START,
    spacing: { before: 240, after: 120, line: 360, lineRule: 'atLeast' },
    children: [ar(text, { size: 30, bold: true, color: P.ink })],
  });
}
function tableTitle(text) {
  return new Paragraph({
    bidirectional: true, alignment: AlignmentType.START, keepNext: true,
    spacing: { before: 160, after: 80, line: 312 },
    children: [ar(text, { size: 21, bold: true, color: P.ink })],
  });
}
function makeTable(headers, rows, widths) {
  const cellPara = (text, bold, color, center) => new Paragraph({
    bidirectional: true, alignment: center ? AlignmentType.CENTER : AlignmentType.START,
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
  if (estimateTextWidth(title, titlePt) <= maxWidthTwips) lines.push(title);
  else {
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
  return { topSpacing, bottomSpacing };
}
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
  children.push(new Paragraph({
    bidirectional: true, alignment: AlignmentType.START,
    indent: { right: padR, left: padL }, spacing: { after: 500 },
    border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: P.accent, space: 8 } },
    children: [new TextRun({ text: config.englishLabel.split('').join('  '), size: 18, color: P.accent, font: ARF, characterSpacing: 40 })],
  }));
  for (let i = 0; i < titleLines.length; i++) {
    children.push(new Paragraph({
      bidirectional: true, alignment: AlignmentType.START,
      indent: { right: padR },
      spacing: { after: i < titleLines.length - 1 ? 100 : 300, line: Math.ceil(titlePt * 23), lineRule: 'atLeast' },
      children: [ar(titleLines[i], { size: titleSize, bold: true, color: P.cover.titleColor })],
    }));
  }
  if (config.subtitle) {
    children.push(new Paragraph({
      bidirectional: true, alignment: AlignmentType.START,
      indent: { right: padR }, spacing: { after: 800, line: 340, lineRule: 'atLeast' },
      children: [ar(config.subtitle, { size: 24, color: P.cover.subtitleColor })],
    }));
  }
  for (const line of (config.metaLines || [])) {
    children.push(new Paragraph({
      bidirectional: true, alignment: AlignmentType.START,
      indent: { right: padR + 200 }, spacing: { after: 80, line: 320, lineRule: 'atLeast' },
      border: { right: accentRight },
      children: [ar(line, { size: 24, color: P.cover.metaColor })],
    }));
  }
  children.push(new Paragraph({ spacing: { before: spacing.bottomSpacing } }));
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
        verticalAlign: 'top', children,
      })],
    })],
  })];
}
function pageFooter() {
  return new Footer({ children: [new Paragraph({
    alignment: AlignmentType.CENTER,
    children: [new TextRun({ children: [PageNumber.CURRENT], size: 18, color: '808080', font: ARF })],
  })] });
}
function docHeader() {
  return new Header({ children: [new Paragraph({
    bidirectional: true, alignment: AlignmentType.CENTER,
    children: [ar('فجوات المنصة التعليمية — منصة إدارة التحفيظ', { size: 18, color: '808080' })],
  })] });
}

// ═══ المتن ═══
const body = [];

// 1) الملخص التنفيذي
body.push(h1('أولًا: الملخص التنفيذي'));
body.push(bodyP('يجيب هذا التقرير عن سؤال محدد: ما الذي ينقص المنصة لتكون منصة تحفيظ تعليمية معتمدة مواكبة للتطورات التقنية، لا مجرد نظام إداري جيد؟ بُني الجواب على جرد فعلي للكود المصدري (أربعة وعشرون نموذج بيانات، وستة وخمسين مسار واجهة برمجية، واثنتين وعشرين شاشة) وعلى مرجعيات معيارية موثقة بحثًا: نظام حماية البيانات الشخصية السعودي، ومعيار ISO 21001:2018 لأنظمة إدارة المؤسسات التعليمية، ومعيار LTI 1.3 للتكامل مع منصات التعلم، وإرشادات WCAG 2.2 للوصولية.'));
body.push(bodyP('الخلاصة المختصرة: الأساس الإداري متين وندر وجوده — بنية مؤسسية كاملة، وتسميع بتقدير وعدد أخطاء، وحضور يومي، وخطط فردية، وبوابة أولياء أمور فعلية، وسجل تدقيق واختبارات أمنية — لكن الطبقة التي تحوّل النظام الإداري إلى مؤسسة تعليمية معتمدة شبه غائبة: لا منهج مرجعي ولا متون علمية، ولا سند وإجازات ولا شهادات قابلة للتحقق، ولا مؤشرات تعلم مقاسة، ولا قناة إشعارات للأولياء، ولا عمل دون اتصال للتسميع الميداني، ولا تكامل خارجي ولا مستندات اعتماد رسمية بصيغة PDF. كما أن المنصة لم تسند بعدُ إلى التزامات نظام حماية البيانات الشخصية النافذ، وهو أصعب ما يصح تأجيله. رُتبت الفجوات في خارطة طريق بأربع مراحل تبدأ بأساس الامتثال (أسبوعان إلى ثلاثة) وتنتهي بالذكاء الاصطناعي والتكامل الخارجي.'));

// 2) المنهجية والمصادر
body.push(h1('ثانيًا: المنهجية والمصادر'));
body.push(bodyP('اعتمد التقرير طريقتين متكاملتين. الأولى: جرد شامل للقدرات الفعلية من الشيفرة المصدرية، بقراءة نماذج قاعدة البيانات كلها ومسارات الواجهة البرمجية وشاشات التطبيق وقيم التعدادات (أنواع التسميع: حفظ ومراجعة وتلقين؛ التقدير: من ممتاز إلى يحتاج مزيدا من العمل؛ أنواع الخطط: حفظ ومراجعة فقط)، فلا تُذكر قدرة إلا بدليلها في الكود ولا تُذكر فجوة إلا بعد تأكد غيابها. والثانية: ربط كل فجوة بمرجعية معيارية أو نظامية معلومة، ليكون التقرير أداة قرار لا قائمة آراء.'));
body.push(bodyP('المراجع المعيارية الموثقة في هذا التقرير أربعة: نظام حماية البيانات الشخصية السعودي الصادر عن هيئة الخبراء بمجلس الوزراء، ودخل حيز التنفيذ في 14 سبتمبر 2023 وانتهت مهلة التوافق في 14 سبتمبر 2024 (وثّقت المواعيد في منشورات متخصصة في الامتثال، وأصبح النظام ملزمًا بالكامل بعدها)؛ ومعيار ISO 21001:2018 وهو المعيار الدولي لنظام إدارة المؤسسات التعليمية؛ ومعيار LTI 1.3 الصادر عن اتحاد 1EdTech للتكامل الآمن بين منصات التعلم وأدواتها؛ وإرشادات WCAG 2.2 للوصولية التي وثّقنا توافق الواجهة معها جزئيًا في تقرير الواجهة السابق. ويُنصح قبل أي بداية اعتماد فعلية بمطابقة هذه المراجع مع الجهة المانحة للاعتماد المستهدفة، لأن متطلبات الجهات المحلية قد تضيف فوق المعايير الدولية.'));

// 3) ما تملكه المنصة اليوم
body.push(h1('ثالثًا: ما تملكه المنصة اليوم — الجرد الموثق'));
body.push(bodyP('قبل تعداد النواقص يلزم توثيق الموجود، لأن نقاط القوة الحالية هي الفرق بين منصة تحتاج استكمالًا ومنصة تحتاج بناءً من الصفر. الجرد الفعلي للكود يظهر أساسًا إداريًا مكتمل الأركان كما يجمعه الجدول الأول، وهو يغطي دورة العمل اليومية للحلقة بالكامل من القيد إلى التقرير.'));
body.push(tableTitle('الجدول 1: القدرات الموجودة فعليًا في المنصة (بدليل الكود)'));
body.push(makeTable(
  ['المجال', 'القدرة الفعلية الموثقة'],
  [
    ['البنية المؤسسية', 'مجمعات ومساجد وحلقات ومستويات، مع أرشفة منفصلة عن الحذف ومسارات نقل الطلاب بين الحلقات'],
    ['الحلقة التعليمية اليومية', 'تسميع بثلاثة أنواع (حفظ ومراجعة وتلقين) بمدى سورة وآيات وتقدير من خمس درجات وعدد أخطاء وملاحظات؛ حضور يومي بمفتاح تفرد لحلقة وطالب وتاريخ؛ أنشطة ومسابقات بمشاركين'],
    ['الخطط الفردية', 'بنود خطة لكل طالب بنوع (حفظ أو مراجعة) ومدى آيات وتاريخ هدف وحالة تنفيذ وملاحظات'],
    ['الناس والأدوار', 'مستخدمون بأدوار متعددة ونطاقات تبديل؛ معلمون؛ طلاب؛ أولياء أمور مربوطون بأبنائهم بعلاقة صريحة'],
    ['بوابة أولياء الأمور', 'رموز دعوة وجلسات ولية مستقلة عن جلسات العاملين وشاشة بوابة ومسار تقدم ذاتي'],
    ['الحوكمة والأمن', 'سجل تدقيق شامل؛ محاولات دخول؛ اختبارات أمنية رجعية وصلاحيات ونطاقات (41 اختبارًا ناجحًا)'],
    ['التشغيل', 'تقارير بعدة أنواع؛ تصدير CSV بترميز عربي سليم؛ استيراد بوظائف مجدولة؛ حقول قابلة للتخصيص؛ إعدادات'],
    ['الواجهة', 'نظام زجاجي موحد بوضع ليلي متناغم وRTL كامل وملفات PWA أساسية، بعد جولتي تحسين موثقتين'],
  ],
  [26, 74]
));
body.push(bodyP('يلاحظ من الجرد أن المنصة تجاوزت مرحلة الأنظمة الشبابيك الورقية: لديها ذاكرة تعليمية كاملة (كل جلسة تسميع بخطأها وتقديرها مخزنة) وذاكرة حوكمة (كل تغيير في سجل التدقيق). وهذه الذاكرة بالذات هي رأس المال الذي ستبني عليه المراحل القادمة؛ فالمؤشرات التعليمية والتوصيات الذكية لا تحتاج جمع بيانات جديدًا بقدر ما تحتاج تفسير ما جمعته المنصة أصلًا.', { spacing: { line: 312, after: 200 } }));

// 4) الفجوات التعليمية والبيداغوجية
body.push(h1('رابعًا: الفجوات التعليمية والبيداغوجية'));
body.push(h2('4-1 لا منهج مرجعي ولا متون علمية'));
body.push(bodyP('بنية البيانات تدعم البند الخطة برقم سورة ومدى آيات فقط، ولا نموذج بيانات لأي مفهوم منهجي: لا مصحف مرجعي مرتبط بالحلقة أو المستوى، ولا منهج مستوى معتمد يحدد ما يجب حفظه ومراجعته في كل فصل، ولا متون علمية (كطه والنور والقرباء في التلاوة) بوصفها مصادر تسميع مستقلة عن القرآن. والنتيجة العملية أن الخطط الفردية جيدة التنفيذ إجرائيًا لكنها منزوعة من المرجعية: لا يمكن لجهة اعتماد أن تسأل «ما منهج المستوى الثاني؟» فتجد جوابًا في النظام. وهذه أول فجوة يجب ردمها لأن كل ما بعدها (الاختبارات والشهادات والمؤشرات) يُبنى فوق المنهج لا فوق الآيات المتفرقة.'));
body.push(h2('4-2 لا سند ولا إجازات ولا شهادات قابلة للتحقق'));
body.push(bodyP('لا يوجد في النظام أي سجل إجازة أو سند قراءة، ولا نموذج شهادة إطلاقًا: الطالب الذي يُتم حفظ الخمسين جزءًا أو يقرأ إجازة يخرج من المنصة بلا وثيقة واحدة تثبت ذلك، وبوابة الولي لا تعرض إنجازًا موثقًا يمكن مشاركته أو التحقق منه. في منظومة التحفيظ المعتمدة تحديدًا، السند والإجازة هما العملة الرسمية التي تميز الحلقة الأهلية عن الدرس العادي، والشهادة الإلكترونية برقم تحقق ورمز QR هي أساس الثقة بين الحلقة وولي الأمر وجهة الاعتماد. غياب هذه الطبقة يجعل المنصة تدير العملية دون أن توثّق ثمارها، وهو أكبر فرق بينها وبين منصة تعليمية معتمدة.'));
body.push(h2('4-3 التقييم موجود لكن بلا سلالم معايير ولا اختبارات دورية'));
body.push(bodyP('التسميع يُقيَّم بتقدير من خمس درجات وعدد أخطاء — وهذا أساس ممتاز نادر — لكن لا سلالم معايير تقييم موحدة (rubric) تحدد ما يعنيه «جيد» في المراجعة مقابل الحفظ، ولا اختبارات دورية أو ترقية بين المستويات بوصفها كيانًا مسجلًا، فالترقية تُدار يدويًا عبر المستويات. كما أن مؤشرات التعلم المجمعة غائبة: التقارير الحالية إدارية بالأساس (أعداد وملخصات)، ولا يوجد مؤشر إتقان مجمّع ولا معدل حفظ أسبوعي للطالب أو الحلقة ولا منحنى تقدم. ومعيار ISO 21001 يلزم المؤسسة التعليمية بقياس أثر التعلم ذاته لا نشاطه الإداري، ولذا فإضافة طبقة المؤشرات فوق بيانات التسميع الموجودة أرخص الفجوات ردمًا وأعلاها مردودًا.'));
body.push(tableTitle('الجدول 2: الفجوات التعليمية مقابل ما تطلبه المنظومة المعتمدة'));
body.push(makeTable(
  ['الفجوة', 'الواقع الحالي في الكود', 'ما تحتاجه المنظومة المعتمدة'],
  [
    ['المنهج والمصحف المرجعي', 'بند خطة برقم سورة وآيات دون مرجع منهجي', 'منهج لكل مستوى مرتبط بمصحف مرجعي معتمد'],
    ['المتون العلمية', 'لا نموذج متون؛ الخطط حفظ ومراجعة قرآنية فقط', 'متون مستقلة كمصادر تسميع وتتبع إتمام'],
    ['السند والإجازات', 'لا سجل إجازة ولا سند', 'سجل إجازات موثق بسلسلة السند والقراء'],
    ['الشهادات', 'لا نموذج شهادة إطلاقًا', 'شهادات إلكترونية برقم تحقق ورمز QR'],
    ['سلالم التقييم والاختبارات', 'تقدير لكل جلسة دون معايير موحدة أو اختبارات ترقية', 'سلالم معايير موحدة واختبارات دورية مسجلة'],
    ['مؤشرات التعلم', 'تقارير إدارية دون مؤشر إتقان أو معدل حفظ', 'مؤشرات أثر تعلم قابلة للقياس والمراجعة'],
  ],
  [24, 38, 38]
));

// 5) فجوات الاعتماد والامتثال
body.push(h1('خامسًا: فجوات الاعتماد والامتثال'));
body.push(h2('5-1 خصوصية بيانات القاصرين والموافقة الولائية'));
body.push(bodyP('المنصة تخزن بيانات شخصية لطلاب قاصرين (أسماء وبيانات أولياء وسجلات تقدم تعليمي) وبدون أي أثر في الكود لسياسة خصوصية أو موافقة ولي أمر أو إشعار معالجة أو سياسة احتفاظ. ونظام حماية البيانات الشخصية السعودي أصبح ملزمًا بالكامل منذ انتهاء مهلة التوافق في 14 سبتمبر 2024، وتحتاج معالجة بيانات القاصرين عناية أعلى: أساس معالجة واضح، وموافقات مخزنة قابلة للإثبات، وحقوق صاحب البيانات (اطلاع وتصحيح وحذف) قابلة للتنفيذ من النظام. بوابة الولي الحالية تخدم أولوية الراحة لا الامتثال، والفجوة هنا ليست وثيقة تُعلَّق بل مسارات بيانات تُبنى.'));
body.push(h2('5-2 استمرارية السجلات والمستندات الرسمية'));
body.push(bodyP('لا سياسة نسخ احتياطي أو استعادة موثقة في المشروع، ولا سياسة احتفاظ بالسجلات؛ وسجل التدقيق موجود لكن دون تصدير دوري يشكل ملف اعتماد. والتصدير الحالي CSV سليم الترميز للعربية لكنه لا يصلح مستندًا رسميًا: لا كشف إنجاز رسمي بصيغة PDF مختوم برقم تسلسلي، ولا سجل تقدم يوقعه المعلم ويستلمه الولي، بل لا أنماط طباعة أصلًا في الواجهة كما وثّق تقرير الواجهة. جهات الاعتماد تسأل عمليًا عن ثلاثة أشياء: هل سجلاتك محفوظة ضد الفقدان، وهل تُخرج منها مستندًا رسميًا، وهل يمكن مراجعتها لاحقًا — والمنصة اليوم تجيب إيجابًا على سؤال واحد من ثلاثة.'));
body.push(h2('5-3 الوصولية وقياس الجودة المؤسسي'));
body.push(bodyP('الواجهة قريبة من توافق WCAG 2.2 AA (تباينات مقاسة تجتاز، بدائل لتقليل الحركة والشفافية مكتوبة في الكود) لكن دون تدقيق وصولية آلي شامل موثق، وهو ما تطلبه عادة أشكال الاعتماد الرقمية الحديثة ويُدار بفحص آلي دائم لا بمراجعة يدوية. وعلى مستوى المؤسسة، لا استبيانات رضا للمعلمين والأولياء ولا أهداف تعلم مقاسة تُراجع دوريًا، وهي مكونات صريحة في نظام إدارة المؤسسات التعليمية ISO 21001؛ وإضافتها مسار تطوير خفيف (نموذج استبيان ومؤشرات جاهزة من بيانات التسميع) مقارنة بأثرها على ملف الاعتماد.'));

// 6) فجوات المواكبة التقنية
body.push(h1('سادسًا: فجوات المواكبة التقنية'));
body.push(bodyP('المواكبة التقنية في المنصات التعليمية الحديثة تقف على أربع قوائم: التواصل الاستباقي، والعمل في الميدان، والتكامل مع المنظومة، والذكاء التحليلي. المنصة اليوم غائبة عن الأربع جميعًا مع بقاء ملفاتها الأساسية جاهزة، ويجمعها الجدول الثالث مع الأثر العملي لكل فجوة.'));
body.push(tableTitle('الجدول 3: فجوات المواكبة التقنية وأثرها العملي'));
body.push(makeTable(
  ['الفجوة', 'الواقع الحالي', 'الأثر العملي'],
  [
    ['إشعارات الأولياء', 'بوابة ولي فاعلة بلا قناة إرسال (SMS أو واتساب أو بريد)', 'الولي يجب أن يزور البوابة بنفسه؛ لا خبر غياب ولا تقرير دوري يصل'],
    ['العمل دون اتصال', 'ملفات PWA موجودة دون استراتيجية أوفلاين للتسميع والحضور', 'التسميع في المسجد بشبكة ضعيفة يفشل ويضطر إلى الورق'],
    ['التكامل الخارجي', 'لا واجهة برمجية عامة موثقة ولا LTI 1.3 ولا ربط بأنظمة التعليم', 'عزلة عن المنظومة الرقمية وتكرار إدخال يدوي عند أي توسع'],
    ['الذكاء التحليلي', 'عدد الأخطاء والتقديرات مخزنة ولا تُستغل في تحليل ولا توصية', 'ذاكرة تعلم معطلة؛ لا كشف أنماط أخطاء ولا اقتراح خطة ذكي'],
    ['التطبيق الميداني', 'PWA أساسية فقط، دون تطبيق موجه للمعلم في الجلسة', 'تجربة التسميع من الهاتف أثقل من الورق حاليًا'],
  ],
  [22, 40, 38]
));
body.push(bodyP('تستحق فجوة الذكاء التحليلي وقفة: المنصة تخزن منذ اليوم الأول تقدير كل تسميع وعدد أخطائه ونوعه ومجاله، أي أنها تحتفظ بأغنى مجموعة بيانات متاحة عن تقدم الطالب في التحفيظ. تحويلها إلى مؤشرات إتقان وخرائط مصحف ملونة وكشف أنماط أخطاء متكررة لكل مجموعة آيات، وتوصيات خطة أسبوعية، عمل تحليل فوق بيانات موجودة لا مشروع جمع جديد، وهو ما يجعلها أعلى الفجوات مردودًا على استثمار التطوير.', { spacing: { line: 312, after: 200 } }));

// 7) خارطة الطريق
body.push(h1('سابعًا: خارطة الطريق المرحلية المقترحة'));
body.push(bodyP('رُتبت المعالجات في أربع مراحل متتابعة، كل مرحلة تفتح المرحلة بعدها ولا تتطلب إعادة عمل، والمجموع التقديري للمراحل الثلاث الأولى نحو فصل دراسي واحد من التطوير المتواصل كما يفصله الجدول الرابع.'));
body.push(tableTitle('الجدول 4: خارطة الطريق بالمراحل والمخرجات والمدة التقديرية'));
body.push(makeTable(
  ['المرحلة', 'التركيز', 'المخرجات الرئيسية', 'المدة التقديرية'],
  [
    ['0 — أساس الامتثال', 'حماية البيانات والاستمرارية', 'سياسة خصوصية وموافقة ولي مخزنة؛ نسخ احتياطي مجدول واختبار استعادة؛ إصلاحات P0 من تقرير الواجهة', 'أسبوعان إلى ثلاثة'],
    ['1 — اكتمال البيداغوجيا', 'المنهج والتوثيق', 'منهج مستويات ومتون؛ سلالم تقييم واختبارات ترقية؛ شهادات برقم تحقق وQR؛ تصدير PDF رسمي؛ مؤشرات إتقان', 'أربعة إلى ستة أسابيع'],
    ['2 — التواصل والقياس', 'الولي والجودة المؤسسية', 'قناة إشعارات للأولياء (غياب وتقرير دوري)؛ استبيانات رضا؛ لوحة مؤشرات تعلم للحلقة والمجمع', 'ثلاثة إلى أربعة أسابيع'],
    ['3 — المواكبة', 'الميدان والتكامل والذكاء', 'أوفلاين للتسميع والحضور؛ تطبيق ميداني محسّن؛ واجهة برمجية عامة موثقة ومسار LTI؛ تحليل أخطاء وتوصيات خطة ذكية', 'مستمر بعد الجاهزية'],
  ],
  [18, 22, 42, 18]
));
body.push(bodyP('التوصية التنفيذية: البدء بالمرحلة صفر فورًا ومستقلة عن أي قرار اعتماد، لأنها واجب نظامي قائم لا خيار تطويري؛ ثم ربط المرحلة الأولى بالجهة المانحة للاعتماد المستهدفة قبل تنفيذها، فمتطلبات الشهادات والتوثيق تختلف بين الجهات ويصح تصميمها على المواصفة لا على التخمين. أما المرحلتان الثانية والثالثة فتصعدان بالمنصة من «إدارة أمينة» إلى «منصة تعليمية معتمدة مواكبة» بمعنى الكلمتين معًا.', { spacing: { line: 312, after: 200 } }));

// 8) الخلاصة
body.push(h1('ثامنًا: الخلاصة'));
body.push(bodyP('المنصة ليست نواقصها قائمة بناء، بل هي نظام إداري مكتمل بنية ينتقل إليه الطبقة التعليمية والامتثالية: ذاكرة تسميع غنية دون منهج يفسّرها، وبوابة أولياء دون قناة تصلها، وسجل تدقيق دون سياسة احتفاظ، وواجهة فاخرة دون شهادة تخرج تخرج منها. أقصر طريق إلى صفتين مطلوبتين — معتمدة ومواكبة — يبدأ بامتثال البيانات والاستمرارية، ثم ببناء الطبقة التعليمية فوق بيانات موجودة أصلًا، ثم بالتواصل والتحليل والتكامل. وكل فجوة في هذا التقرير موثقة بموقعها في الكود وبمرجعيتها، فالقرار المتبقي قرار ترتيب وتوقيت لا قرار اكتشاف.'));

// ═══ التجميع ═══
const pgSize = { width: 11906, height: 16838, orientation: PageOrientation.PORTRAIT };
const pgMargin = { top: 1440, bottom: 1440, left: 1701, right: 1417 };
const doc = new Document({
  creator: 'منصة إدارة التحفيظ',
  title: 'فجوات المنصة التعليمية',
  styles: {
    default: {
      document: { run: { font: ARF, size: 24, color: '000000' }, paragraph: { spacing: { line: 312 } } },
      heading1: { run: { font: ARF, size: 32, bold: true, color: P.ink }, paragraph: { spacing: { before: 360, after: 160, line: 380 } } },
      heading2: { run: { font: ARF, size: 30, bold: true, color: P.ink }, paragraph: { spacing: { before: 240, after: 120, line: 360 } } },
      heading3: { run: { font: ARF, size: 28, bold: true, color: P.ink }, paragraph: { spacing: { before: 200, after: 100, line: 340 } } },
    },
  },
  sections: [
    {
      properties: { page: { size: pgSize, margin: { top: 0, bottom: 0, left: 0, right: 0 } } },
      children: buildCoverR1RTL({
        title: 'فجوات المنصة التعليمية',
        subtitle: 'ما ينقص المنصة كمنصة تحفيظ معتمدة مواكبة للتطورات',
        englishLabel: 'GAP ANALYSIS',
        metaLines: [
          'المنصة: منصة إدارة التحفيظ — نظام إدارة مجمعات وحلقات القرآن',
          'المنهجية: جرد فعلي للكود + مرجعيات معيارية (PDPL وISO 21001 وLTI وWCAG)',
          'نوع الوثيقة: تقرير تحليل فجوات (Gap Analysis)',
          'تاريخ الإصدار: 30 نوفمبر 2026',
        ],
        footerLeft: 'منصة إدارة التحفيظ',
        footerRight: 'نسخة 1.0',
      }),
    },
    {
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
    {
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
  fs.writeFileSync('/home/z/my-project/download/فجوات-المنصة-التعليمية.docx', buf);
  console.log('DOCX written');
});
