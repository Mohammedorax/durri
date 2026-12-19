#!/usr/bin/env node
/**
 * UI Audit AI — فحص تجربة الاستخدام الحي عبر المتصفح (الجزء البرمجي؛ التحليل البصري للوكيل)
 * لكل شاشة × حجم نافذة يفحص برمجيًا: تجاوز أفقي، أهداف لمس صغيرة (<40px)،
 * تحميل خط الهوية SA Hazm، كثافة السطور (line-height<1.45)، حقول بلا عنوان مرتبط،
 * وتباين عينة نصوص حية وفق WCAG (نسبة 4.5 للنص العادي / 3 للكبير).
 * الاستخدام: node scripts/ui-audit.mjs [smoke_base]
 */
import { execSync } from 'node:child_process';

const BASE = process.argv[2] || 'http://127.0.0.1:3000';
const SCREENS = ['#/dashboard', '#/students', '#/followup', '#/reports'];
const VIEWPORTS = [[1440, 900], [375, 700]];

function ab(cmd, args) {
  try {
    return execSync(`agent-browser ${cmd} ${args} 2>/dev/null`, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  } catch (e) {
    return String(e.stdout ?? '') + String(e.stderr ?? '');
  }
}
function evalJSON(expr) {
  // مخرجات eval قد تسبقها أسطر حالة («✓ Done») — نأخذ آخر سطر غير فارغ ونعبر base64 محصّنًا
  const raw = ab('eval', `"(()=>{const v=(${expr})();return btoa(unescape(encodeURIComponent(typeof v==='string'?v:JSON.stringify(v))))})()"`);
  const line = raw.split('\n').map((s) => s.trim()).filter(Boolean).pop()?.replace(/^"+|"+$/g, '') ?? '';
  try {
    // الترميز كان UTF-8 بايتات مباشرة — Buffer يفككها دون حيل escape التي تنكسر مع «%» الحرفية
    const json = Buffer.from(line, 'base64').toString('utf8');
    return JSON.parse(json);
  } catch (e) {
    return { _raw: `ERR:${e instanceof Error ? e.message.slice(0, 40) : e}|len:${line.length}|tail:${line.slice(-16)}` };
  }
}

const CHECK = `() => {
  const de = document.documentElement;
  const overflow = de.scrollWidth > innerWidth + 1;
  const hazm = document.fonts.check('16px "SA Hazm"');
  // أهداف اللمس بطبقتين صادقتين: <24 فشل WCAG 2.5.8 AA صريح، و24–39 دون أرضية المنصة 40px
  const targets = [...document.querySelectorAll('button, a[href], [role="tab"]')]
    .filter(el => el.offsetParent && !el.closest('[aria-hidden=true],[data-audit-ok]'))
    .map(el => el.getBoundingClientRect())
    .filter(r => r.width && r.height);
  const tapsHard = targets.filter(r => r.height < 24 || r.width < 24).map(r => Math.round(r.height)).slice(0, 3);
  const tapsSoft = targets.filter(r => r.height >= 24 && r.width >= 24 && (r.height < 40 || r.width < 40)).length;
  const tight = [...document.querySelectorAll('p, span')].filter(el => {
    if (!el.offsetParent || el.textContent.trim().length < 40) return false;
    const fs = parseFloat(getComputedStyle(el).fontSize);
    if (fs < 14) return false; /* المفاتيح والتسميات الصغيرة خارج قاعدة إيقاع النص المتصل */
    const lh = parseFloat(getComputedStyle(el).lineHeight);
    return lh / fs < 1.45;
  }).length;
  const unlabeled = [...document.querySelectorAll('input:not([type=hidden])')]
    .filter(el => el.offsetParent && !(el.labels?.length || el.getAttribute('aria-label') || el.getAttribute('aria-labelledby'))).length;
  // عينة تباين: نص مرئي على أرضية فعلية (تركيب ألفا كامل) وفق WCAG (4.5 عادي / 3 كبير)
  const lum = (c) => { const [r,g,b] = c; const f = v => { v/=255; return v<=.03928? v/12.92 : ((v+.055)/1.055)**2.4; }; return .2126*f(r)+.7152*f(g)+.0722*f(b); };
  // المحلل الشامل بالتنقيط: getImageData يجبر Skia على تحويل أي صيغة CSS رسمية (oklch/lab/
  // color-mix/color(srgb)) إلى sRGB + ألفا — قراءة fillStyle تُعيدها حرفيًا كما فشل قياس حي
  const cv = document.createElement('canvas'); cv.width = 1; cv.height = 1;
  const c2 = cv.getContext('2d', { willReadFrequently: true });
  const parseC = (s) => {
    if (!s || s === 'transparent') return null;
    c2.clearRect(0, 0, 1, 1);
    c2.fillStyle = '#000';
    c2.fillStyle = s;
    c2.fillRect(0, 0, 1, 1);
    const d = c2.getImageData(0, 0, 1, 1).data;
    if (d[3] === 0) return null;
    return [d[0], d[1], d[2], d[3] / 255];
  };
  const bgOf = (el) => {
    // تركيب ألفا كامل من الأسفل للأعلى؛ التدرّج الوسيط غير قابل للحساب فيُسلم العنصر بدل نسبة كاذبة
    const layers = []; let opaque = null; let n = el;
    while (n) {
      const cs = getComputedStyle(n);
      const c = parseC(cs.backgroundColor);
      if (c) {
        const [r, g, b, a] = c;
        if (a >= 1) { opaque = [r, g, b]; break; }
        if (a > 0) layers.push({ rgb: [r, g, b], a });
      }
      const isBase = n === document.body || n === document.documentElement;
      if (!isBase && cs.backgroundImage && cs.backgroundImage !== 'none') return null;
      n = n.parentElement;
    }
    let base = opaque;
    if (!base) {
      const bc = parseC(getComputedStyle(document.body).backgroundColor);
      if (!bc || bc[3] < 1) return null; // لا أرضية معتمة معروفة — نسلم بدل افتراض أسود
      base = bc.slice(0, 3);
    }
    let bg = base;
    for (const L of layers.reverse()) bg = bg.map((cc, i) => Math.round(L.rgb[i] * L.a + cc * (1 - L.a)));
    return bg;
  };
  const bad = [];
  for (const el of [...document.querySelectorAll('p, span, td, th')]) {
    if (!el.offsetParent || el.textContent.trim().length < 3 || el.children.length) continue;
    const cs = getComputedStyle(el); const bg = bgOf(el); const fg4 = parseC(cs.color);
    if (!bg || !fg4) continue; // أرضية أو لون غير قابل للحساب — يُسلم بدل نسبة مختلقة
    const fa = fg4[3];
    const fg = fa < 1 ? fg4.slice(0, 3).map((c, i) => Math.round(c * fa + bg[i] * (1 - fa))) : fg4.slice(0, 3);
    const L1 = lum(fg), L2 = lum(bg); const ratio = (Math.max(L1,L2)+.05)/(Math.min(L1,L2)+.05);
    const big = parseFloat(cs.fontSize) >= 24 || (parseFloat(cs.fontSize) >= 18.66 && Number(cs.fontWeight) >= 700);
    const need = big ? 3 : 4.5;
    if (ratio < need) bad.push({ ratio: +ratio.toFixed(2), text: el.textContent.trim().slice(0,25) });
    if (bad.length >= 4) break;
  }
  return JSON.stringify({ overflow, hazm, tapsHard, tapsSoft, tight, unlabeled, lowContrast: bad });
}`;

console.log('╔══ UI Audit AI — فحص حي ══╗');
// ضمان جلسة دخول: إن ظهرت شاشة الدخول نستخدم حساب المعاينة —
// الجلسة تُتحقق فعليًا بعد كل محاولة (نقرة واحدة هشة أنتجت تدقيق صفحة الدخول 8 مرات بتصديق!)
ab('open', `"${BASE}/"`);
execSync('sleep 2');
const stillLogin = () => {
  const r = evalJSON(`() => [...document.querySelectorAll('form')].some(f => ((f.getAttribute('aria-label') || '')).match(/دخول|login/i))`);
  if (r._raw) return true; // فشل مغلق: تعثر القياس يعامَل كشاشة دخول فيُعاد تأسيس الجلسة
  return r === true;
};
let sessionOk = !stillLogin();
for (let attempt = 1; attempt <= 3 && !sessionOk; attempt++) {
  console.log(`جلسة غير موجودة — دخول بـ demo_manager (محاولة ${attempt}/3)…`);
  execSync(`agent-browser snapshot 2>/dev/null | grep -oE 'ref=e[0-9]+\\] *"مدير مجمع النور[^"]*"' | head -1 | grep -oE 'e[0-9]+' | xargs -r agent-browser click`, { shell: '/bin/bash', stdio: 'pipe' });
  execSync('sleep 1');
  execSync(`agent-browser snapshot 2>/dev/null | grep -oE 'ref=e[0-9]+\\] *"تسجيل الدخول"' | head -1 | grep -oE 'e[0-9]+' | xargs -r agent-browser click`, { shell: '/bin/bash', stdio: 'pipe' });
  execSync('sleep 3');
  sessionOk = !stillLogin();
}
if (!sessionOk) {
  console.error('✗ تعذّر تأسيس جلسة بعد 3 محاولات — أُجهض الفحص كي لا يُدقق شاشة الدخول على أنها الشاشات الفعلية (راجع بيانات demo_manager أو الحاجب)');
  process.exit(1);
}
console.log('✓ جلسة موثقة — بدء تدقيق الشاشات الحقيقية (فاتح + داكن)');

const THEMES = ['light', 'dark'];
for (const th of THEMES) {
  // تثبيت السمة عبر localStorage ثم إعادة فتح — الاعتماد على 'system' يجعل الجولة تعتمد على آلة الفحص
  ab('eval', `"localStorage.setItem('theme','${th}')"`);
  ab('open', `"${BASE}/"`);
  execSync('sleep 2');
  for (const [w, h] of VIEWPORTS) {
    execSync(`agent-browser set viewport ${w} ${h} 2>/dev/null`);
    for (const s of SCREENS) {
      ab('eval', `"location.hash='${s}'"`);
      execSync('sleep 2.2');
      const r = evalJSON(CHECK);
      const name = `${s.replace('#/', '')}@${w}·${th === 'light' ? 'نهاري' : 'ليلي'}`;
      if (r._raw) { console.log(`${name}: غير قابل للتحليل ${r._raw.slice(0, 80)}`); continue; }
      const flags = [];
      if (r.overflow) flags.push('✗تجاوز-أفقي');
      if (!r.hazm) flags.push('✗خط-SA-Hazm-غير-محمّل');
      if (r.tapsHard.length) flags.push(`✗أهداف-لمس<24-AA:${r.tapsHard.join('/')}`);
      if (r.tapsSoft) flags.push(`⚠أهداف-لمس<40:${r.tapsSoft}`);
      if (r.tight) flags.push(`⚠سطور-مكثفة:${r.tight}`);
      if (r.unlabeled) flags.push(`✗حقول-بلا-عنوان:${r.unlabeled}`);
      if (r.lowContrast?.length) flags.push(`⚠تباين-منخفض:${r.lowContrast.map((c) => `${c.ratio}«${c.text}»`).join(' ')}`);
      console.log(`${name}: ${flags.length ? flags.join(' | ') : '✓ نظيف'}`);
    }
  }
}
execSync('agent-browser set viewport 1440 900 2>/dev/null');
console.log('\nتم — الالتقاط البصري (لقطات) لتحليل الخبير البصري منفصل');
