// قراءة وكتابة CSV (يدعم الاقتباس والفواصل داخل الحقول وBOM)
export function parseCsv(text: string): string[][] {
  // إزالة BOM ثم تطبيع نهايات الأسطر دائماً — ملفات Excel (BOM+CRLF) كانت تدخل \r داخل آخر حقل
  const clean = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else field += ch;
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field); field = '';
    } else if (ch === '\n') {
      row.push(field); rows.push(row); row = []; field = '';
    } else {
      field += ch;
    }
  }
  if (field !== '' || row.length > 0) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

export function toCsv(rows: (string | number | null | undefined)[][]): string {
  const escape = (v: string | number | null | undefined) => {
    let s = v === null || v === undefined ? '' : String(v);
    // تحييد حقن الصيغ (OWASP): نص يبدأ بـ = + - @ أو محرف تحكم يُسبق بعلامة اقتباس مفردة — للنصوص فقط حفاظاً على الأرقام
    if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return rows.map((r) => r.map(escape).join(',')).join('\n');
}

/** يوحّد أسماء الأعمدة: إزالة مسافات زائدة وBOM */
export function normalizeHeaders(headers: string[]): string[] {
  return headers.map((h) => h.trim().replace(/^\uFEFF/, '').toLowerCase());
}
