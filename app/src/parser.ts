import { normalizeArabic, stripAl, tokensOf } from './normalize';
import type { FoodIndex } from './foods';
import type { Food } from './types';

export interface ParsedItem {
  food: Food;
  grams: number;
  kcal: number;
  protein: number;
  assumed: boolean;
  assumptionNote: string | null;
  alternatives: Food[];
  rawSegment: string;
}

export interface ParseResult {
  items: ParsedItem[];
  unmatched: string[];
}

const COUNT_WORDS: Record<string, number> = {
  'واحد': 1, 'واحده': 1, 'اتنين': 2, 'اثنين': 2, 'تنين': 2, 'اتنينن': 2,
  'تلاته': 3, 'ثلاثه': 3, 'تلات': 3, 'ثلاث': 3, 'اربعه': 4, 'اربع': 4,
  'خمسه': 5, 'خمس': 5, 'سته': 6, 'ست': 6, 'سبعه': 7, 'سبع': 7,
  'تمانيه': 8, 'ثمانيه': 8, 'تسعه': 9, 'تسع': 9, 'عشره': 10, 'عشر': 10,
  'حداشر': 11, 'اتناشر': 12, 'دسته': 12,
};
const FRACTIONS: Record<string, number> = {
  'نص': 0.5, 'نصف': 0.5, 'ربع': 0.25, 'تلت': 1 / 3, 'ثلث': 1 / 3,
  'تلات ارباع': 0.75, 'ثلاث ارباع': 0.75, 'ونص': 0.5, 'وربع': 0.25,
};
// unit word -> grams (generic). null = use food default_g
const UNIT_GRAMS: Record<string, number | null> = {
  'معلقه كبيره': 15, 'ملعقه كبيره': 15, 'معلقه اكل': 15, 'ملعقه اكل': 15,
  'معلقه صغيره': 5, 'ملعقه صغيره': 5, 'معلقه شاي': 5, 'ملعقه شاي': 5,
  'معلقه': 15, 'ملعقه': 15,
  'كوبايه': 200, 'كوب': 200, 'كاس': 200, 'كاسه': 200,
  'طبق صغير': 150, 'طبق وسط': 250, 'طبق كبير': 350, 'طبق': 250,
  'صحن صغير': 150, 'صحن وسط': 250, 'صحن كبير': 350, 'صحن': 250,
  'سلطانيه': 200, 'بوله': 200,
  'سكوب': 30, 'حفنه': 30, 'ايد': 30,
  'حبه': null, 'قطعه': null, 'قطع': null, 'شريحه': null, 'علبه': null, 'كيس': null,
  'باكو': null, 'رغيف': null, 'فينو': null, 'لقمه': 20,
  'باقه': 50, 'ربطه': 50, 'قرص': null, 'صابع': null, 'صباع': null,
};
const DUALS: Record<string, { count: number; stem: string }> = {
  'بيضتين': { count: 2, stem: 'بيض' }, 'وركين': { count: 2, stem: 'ورك' },
  'رغيفين': { count: 2, stem: 'رغيف' }, 'تفاحتين': { count: 2, stem: 'تفاح' },
  'موزتين': { count: 2, stem: 'موز' }, 'كوبايتين': { count: 2, stem: 'كوبايه' },
  'قطعتين': { count: 2, stem: 'قطعه' }, 'حبتين': { count: 2, stem: 'حبه' },
  'سندوتشين': { count: 2, stem: 'سندوتش' }, 'طبقين': { count: 2, stem: 'طبق' },
  'معلقتين': { count: 2, stem: 'معلقه' }, 'شريحتين': { count: 2, stem: 'شريحه' },
  'علبتين': { count: 2, stem: 'علبه' }, 'كيسين': { count: 2, stem: 'كيس' },
  'جناحين': { count: 2, stem: 'جناح' }, 'صدرين': { count: 2, stem: 'صدر' },
  'فخدين': { count: 2, stem: 'فخد' }, 'فرختين': { count: 2, stem: 'فرخه' },
  'عيشين': { count: 2, stem: 'عيش' }, 'كوبين': { count: 2, stem: 'كوب' },
};
const GRAM_UNITS = ['جرامات', 'جرام', 'غرام', 'جم', 'gm', 'gr', 'grams', 'gram', 'g'];
const KG_UNITS = ['كيلوجرام', 'كيلو', 'كجم', 'kg'];
const ML_UNITS = ['مليلتر', 'مللي', 'مل', 'ml', 'لتر', 'liter', 'l'];

function densityFor(foodNameNorm: string): number {
  if (/(لبن|حليب)/.test(foodNameNorm)) return 1.03;
  if (/(زيت|سمنه|زبده)/.test(foodNameNorm)) return 0.92;
  return 1.0;
}

export function splitSegments(text: string): string[] {
  let t = normalizeArabic(text.replace(/[\n\r]+/g, ' | '));
  t = t.replace(/[،,+]/g, ' | ');
  // standalone و or و before a digit
  t = t.replace(/\s+و\s+/g, ' | ');
  t = t.replace(/\s+و(?=\d)/g, ' | ');
  // مع between phrases
  t = t.replace(/\s+مع\s+/g, ' | ');
  return t.split('|').map((s) => s.trim()).filter(Boolean);
}

interface Quantity {
  grams: number | null;      // explicit grams if resolved
  count: number | null;      // count of units/servings
  unitGrams: number | null;  // generic unit weight
  unitLabel: string | null;
  assumed: boolean;
  note: string | null;
  restTokens: string[];
}

function extractQuantity(segment: string): Quantity {
  let s = ' ' + segment + ' ';
  const q: Quantity = { grams: null, count: null, unitGrams: null, unitLabel: null, assumed: false, note: null, restTokens: [] };

  // fraction of kilo: نص كيلو / ربع كيلو / كيلو ونص
  const kiloFrac = s.match(/\s(نص|نصف|ربع|تلت|ثلث)\s+(كيلو|كجم|kg)\s/);
  if (kiloFrac) {
    q.grams = FRACTIONS[kiloFrac[1]] * 1000;
    s = s.replace(kiloFrac[0], ' ');
  }
  const kiloHalf = s.match(/\s(كيلو|كجم)\s+ونص\s/);
  if (kiloHalf && q.grams === null) {
    q.grams = 1500;
    s = s.replace(kiloHalf[0], ' ');
  }

  // explicit number + unit (attached or detached, either order)
  if (q.grams === null) {
    const numUnit = new RegExp(
      `(\\d+(?:\\.\\d+)?)\\s*(${[...KG_UNITS, ...GRAM_UNITS, ...ML_UNITS].join('|')})(?=\\s|$)`);
    const m = s.match(numUnit);
    if (m) {
      const n = parseFloat(m[1]);
      const unit = m[2];
      if (KG_UNITS.includes(unit)) q.grams = n * 1000;
      else if (unit === 'لتر' || unit === 'liter' || unit === 'l') q.grams = n * 1000;
      else if (ML_UNITS.includes(unit)) q.grams = n; // density applied later
      else q.grams = n;
      if (ML_UNITS.includes(unit)) q.unitLabel = 'ml';
      s = s.replace(m[0], ' ');
    }
  }
  if (q.grams === null) {
    const unitNum = new RegExp(
      `(?:^|\\s)(${[...GRAM_UNITS, ...KG_UNITS].join('|')})\\s*(\\d+(?:\\.\\d+)?)`);
    const m = s.match(unitNum);
    if (m) {
      const n = parseFloat(m[2]);
      q.grams = KG_UNITS.includes(m[1]) ? n * 1000 : n;
      s = s.replace(m[0], ' ');
    }
  }
  // fraction like 1/2 or ½
  s = s.replace(/½/g, ' 0.5 ').replace(/¼/g, ' 0.25 ').replace(/¾/g, ' 0.75 ');
  const fracNum = s.match(/(\d+)\s*\/\s*(\d+)/);
  if (fracNum && q.count === null) {
    q.count = parseInt(fracNum[1]) / parseInt(fracNum[2]);
    s = s.replace(fracNum[0], ' ');
  }

  let tokens = tokensOf(s.trim());

  // dual forms
  for (let i = 0; i < tokens.length; i++) {
    const d = DUALS[tokens[i]];
    if (d) {
      q.count = (q.count ?? 1) === 1 && q.count !== null ? q.count : d.count;
      if (q.count === null) q.count = d.count;
      else if (q.count === 1) q.count = d.count;
      tokens[i] = d.stem;
    }
  }

  // unit phrases (two-word first)
  const joined = ' ' + tokens.join(' ') + ' ';
  for (const unit of Object.keys(UNIT_GRAMS).sort((a, b) => b.length - a.length)) {
    if (joined.includes(' ' + unit + ' ')) {
      q.unitGrams = UNIT_GRAMS[unit];
      q.unitLabel = unit;
      tokens = tokensOf(joined.replace(' ' + unit + ' ', ' ').trim());
      break;
    }
  }

  // count words and fraction words and bare numbers
  const rest: string[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t === 'ونص' || t === 'وربع') {
      q.count = (q.count ?? 1) + FRACTIONS[t];
      continue;
    }
    if (FRACTIONS[t] !== undefined && q.grams === null) {
      // نص فرخة / ربع فرخة / نص رغيف
      q.count = (q.count ?? 1) * FRACTIONS[t] === FRACTIONS[t] ? FRACTIONS[t] : (q.count ?? 1) + FRACTIONS[t];
      if (q.count === null) q.count = FRACTIONS[t];
      continue;
    }
    if (COUNT_WORDS[t] !== undefined && q.count === null) {
      q.count = COUNT_WORDS[t];
      continue;
    }
    if (/^\d+(?:\.\d+)?$/.test(t)) {
      const n = parseFloat(t);
      if (q.grams === null && q.count === null) {
        // bare number: count if small, grams if large
        if (n <= 30) q.count = n;
        else q.grams = n;
        continue;
      }
      if (q.count === null) { q.count = n; continue; }
    }
    rest.push(t);
  }
  const STOP = new Set(['فحم','تقريبا','بس','كان','يعني','حوالي','شويه','خالص','جدا','اوي','قوي','كده']);
  q.restTokens = rest.filter((t, i) => !STOP.has(t) && t !== rest[i - 1]);
  if (q.grams !== null) q.restTokens = q.restTokens.filter((t) => t !== 'طبق' && t !== 'صحن');
  return q;
}

const SIZE_WORDS = ['صغير', 'صغيره', 'وسط', 'كبير', 'كبيره', 'عائلي', 'جامبو'];

export function parseSegment(segment: string, index: FoodIndex, useCounts: Record<number, number> = {}): ParsedItem | null {
  const q = extractQuantity(segment);
  let foodQuery = q.restTokens.join(' ').trim();
  if (!foodQuery) return null;

  const lean = /مش دسم|بدون جلد|من غير جلد|لايت|قليل الدسم/.test(segment);
  const greasy = /دسم|بالسمنه|بالزبده/.test(segment) && !lean;
  const subsidized = /مدعم/.test(segment);

  let results = index.search(foodQuery, 8, useCounts);
  if (results.length === 0) {
    // try dropping size/modifier words
    const stripped = q.restTokens.filter((t) => !SIZE_WORDS.includes(t) && t !== 'مدعم' && t !== 'دسم' && t !== 'دسمه').join(' ');
    if (stripped && stripped !== foodQuery) results = index.search(stripped, 8, useCounts);
  }
  if (results.length === 0) return null;

  // re-rank by lean/greasy preference
  const rerank = (f: Food) => {
    let s = 0;
    const n = f.name_norm;
    if (lean && /(بدون جلد|قليل الدسم|لايت|مشوي)/.test(n)) s += 50;
    if (lean && /(بالجلد|مقلي|بالسمنه)/.test(n)) s -= 50;
    if (greasy && /(بالسمنه|بالزبده|دسم)/.test(n)) s += 50;
    return s;
  };
  results = [...results].sort((a, b) => rerank(b) - rerank(a));
  const food = results[0];

  let grams: number;
  let assumed = false;
  let note: string | null = null;

  if (q.grams !== null) {
    grams = q.grams;
    if (q.unitLabel === 'ml') grams = Math.round(q.grams * densityFor(food.name_norm));
  } else if (subsidized && /عيش|رغيف|خبز/.test(food.name_norm)) {
    grams = 60 * (q.count ?? 1);
    assumed = q.count === null;
    note = `افترضت الرغيف المدعم 60 جم`;
  } else if ((q.unitLabel === 'قطعه' || q.unitLabel === 'قطع') && q.count !== null && q.count > 1) {
    const piece = /شيش/.test(food.name_norm) ? 30 : /كفته/.test(food.name_norm) ? 25
      : /ناجتس/.test(food.name_norm) ? 20 : /ستربس/.test(food.name_norm) ? 40 : null;
    if (piece) {
      grams = piece * q.count;
      assumed = true;
      note = `افترضت القطعة ${piece} جم`;
    } else {
      grams = food.default_g * q.count;
      assumed = true;
      note = `افترضت الحصة ${food.default_g} جم × ${q.count}`;
    }
  } else if (q.unitGrams !== null) {
    grams = q.unitGrams * (q.count ?? 1);
    assumed = true;
    note = `افترضت ${q.unitLabel} = ${q.unitGrams} جم`;
  } else if (q.count !== null) {
    grams = food.default_g * q.count;
    assumed = true;
    note = `افترضت الحصة ${food.default_g} جم × ${q.count}`;
  } else {
    grams = food.default_g;
    assumed = true;
    note = `افترضت ${food.default_g} جم (حصة افتراضية)، تقدر تعدّل`;
  }
  grams = Math.round(grams * 10) / 10;

  return {
    food,
    grams,
    kcal: (food.kcal_100g * grams) / 100,
    protein: (food.protein_100g * grams) / 100,
    assumed,
    assumptionNote: assumed ? note : null,
    alternatives: results.slice(1, 6),
    rawSegment: segment,
  };
}

export function parseEntry(text: string, index: FoodIndex, useCounts: Record<number, number> = {}): ParseResult {
  const segments = splitSegments(text);
  const items: ParsedItem[] = [];
  const unmatched: string[] = [];
  for (const seg of segments) {
    const item = parseSegment(seg, index, useCounts);
    if (item) items.push(item);
    else if (seg.trim()) unmatched.push(seg.trim());
  }
  return { items, unmatched };
}
