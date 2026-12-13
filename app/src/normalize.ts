// Arabic normalisation — MUST stay identical to tools/build_db.py normalize().
// Plan section 4.5.
const TASHKEEL = /[\u064B-\u0652\u0670\u0640]/g;
const ARABIC_INDIC = /[\u0660-\u0669]/g; // ٠١٢٣٤٥٦٧٨٩
const PERSIAN = /[\u06F0-\u06F9]/g; // ۰۱۲۳۴۵۶۷۸۹

export function normalizeArabic(input: string): string {
  let s = String(input ?? '');
  s = s.replace(TASHKEEL, '');
  s = s.replace(ARABIC_INDIC, (d) => String(d.charCodeAt(0) - 0x0660));
  s = s.replace(PERSIAN, (d) => String(d.charCodeAt(0) - 0x06f0));
  s = s
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/٫/g, '.')
    .replace(/٬/g, '');
  s = s.toLowerCase();
  s = s.replace(/\s+/g, ' ').trim();
  return s;
}

/** Secondary key: strip leading "ال" from each token (الفراخ -> فراخ). */
export function stripAl(normalized: string): string {
  return normalized
    .split(' ')
    .map((t) => (t.length > 3 && t.startsWith('ال') ? t.slice(2) : t))
    .join(' ');
}

export function tokensOf(normalized: string): string[] {
  return normalized.split(' ').filter(Boolean);
}
