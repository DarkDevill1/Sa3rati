import { describe, it, expect } from 'vitest';
import seedFoods from '../app/src/foods_seed.json';
import { FoodIndex } from '../app/src/foods';
import { parseEntry } from '../app/src/parser';
import type { Food } from '../app/src/types';

const index = new FoodIndex(seedFoods as Food[]);
const parse = (s: string) => parseEntry(s, index);
const one = (s: string) => {
  const r = parse(s);
  expect(r.items.length, `expected 1 item for "${s}", unmatched=${r.unmatched}`).toBe(1);
  return r.items[0];
};

describe('gram formats', () => {
  const cases: [string, number][] = [
    ['فول مدمس 230جم', 230], ['فول مدمس 230 جم', 230], ['فول مدمس ٢٣٠ جرام', 230],
    ['فول مدمس 230 جرام', 230], ['فول مدمس 230 غرام', 230], ['فول مدمس 230 جرامات', 230],
    ['عيش بلدي 100 g', 100], ['عيش بلدي 100g', 100], ['عيش بلدي 100 gm', 100],
    ['عيش بلدي 100 gr', 100], ['عيش بلدي 100 gram', 100], ['عيش بلدي 100 grams', 100],
    ['جم 230 فول مدمس', 230], ['230 جم فول مدمس', 230], ['رز ٢٠٠ جرام', 200],
    ['رز ۲۰۰ جرام', 200], ['رز 1 كيلو', 1000], ['رز نص كيلو', 500],
    ['رز ربع كيلو', 250], ['رز كيلو ونص', 1500], ['رز 0.5 كجم', 500],
    ['لبن 250 مللي', 258], ['لبن 250 مل', 258], ['لبن 250 ml', 258],
    ['زيت زيتون 15 مل', 14], ['فول مدمس 230.5 جم', 230.5],
  ];
  for (const [input, grams] of cases) {
    it(input, () => {
      const item = one(input);
      expect(Math.abs(item.grams - grams)).toBeLessThan(2);
      expect(item.assumed).toBe(false);
    });
  }
});

describe('counts, duals, fractions', () => {
  it('بيضتين', () => { const i = one('بيضتين'); expect(i.grams).toBe(100); expect(i.assumed).toBe(true); });
  it('وركين فراخ', () => { const i = one('وركين فراخ مشوي'); expect(i.grams).toBeGreaterThanOrEqual(240); });
  it('رغيفين عيش بلدي', () => { const i = one('رغيفين عيش بلدي'); expect(i.grams).toBe(180); });
  it('3 بيض', () => { const i = one('3 بيض مسلوق'); expect(i.grams).toBe(150); });
  it('٣ بيض', () => { const i = one('٣ بيض مسلوق'); expect(i.grams).toBe(150); });
  it('تلات بيضات مسلوقة', () => { const i = parse('تلاته بيض مسلوق'); expect(i.items[0].grams).toBe(150); });
  it('نص فرخة', () => { const i = one('نص فرخة مشوية'); expect(i.grams).toBe(400); });
  it('ربع فرخة', () => { const i = one('ربع فرخة مشوية'); expect(i.grams).toBe(200); });
  it('فرخة كاملة', () => { const i = one('فرخة كاملة مشوية'); expect(i.grams).toBe(800); });
  it('رغيف ونص عيش بلدي', () => { const i = one('رغيف ونص عيش بلدي'); expect(i.grams).toBe(135); });
  it('تفاحتين', () => { const i = one('تفاحتين'); expect(i.grams).toBeGreaterThan(200); });
  it('موزتين', () => { const i = one('موزتين'); expect(i.grams).toBeGreaterThan(150); });
  it('خمس قطع شيش طاووق', () => { const r = parse('٥ قطع شيش طاووق'); expect(r.items.length).toBe(1); });
  it('واحد سندوتش فول بالبيض', () => { const i = one('واحد سندوتش فول بالبيض'); expect(i.grams).toBe(260); });
});

describe('egyptian units', () => {
  it('طبق صغير مكرونة', () => { const i = one('طبق صغير مكرونة بالصلصة'); expect(i.grams).toBe(150); });
  it('طبق وسط كشري', () => { const i = one('طبق وسط كشري'); expect(i.grams).toBe(250); });
  it('كشري وسط (default serving)', () => { const i = one('كشري وسط'); expect(i.grams).toBe(450); });
  it('طبق كبير رز', () => { const i = one('طبق كبير رز أبيض مسلوق'); expect(i.grams).toBe(350); });
  it('تومية 3 معلقة', () => { const i = one('تومية 3 معلقة'); expect(i.grams).toBe(45); });
  it('معلقتين تومية', () => { const i = one('معلقتين تومية'); expect(i.grams).toBe(30); });
  it('معلقة صغيرة سكر', () => { const i = one('معلقة صغيرة سكر'); expect(i.grams).toBe(5); });
  it('كوباية لبن', () => { const i = one('كوباية لبن كامل الدسم'); expect(i.grams).toBe(200); });
  it('كوبايتين لبن', () => { const i = one('كوبايتين لبن كامل الدسم'); expect(i.grams).toBe(400); });
  it('سكوب بروتين', () => { const i = one('سكوب بروتين'); expect(i.grams).toBe(30); });
  it('علبة زبادي يوناني', () => { const i = one('علبة زبادي يوناني'); expect(i.grams).toBe(170); });
  it('رغيف عيش بلدي مدعم', () => { const i = one('رغيف عيش بلدي مدعم'); expect(i.grams).toBe(60); });
});

describe('multi-item lines', () => {
  it('و separator', () => {
    const r = parse('200 جم رز أبيض مسلوق و 150 جم صدر فراخ مشوي');
    expect(r.items.length).toBe(2);
  });
  it('comma separator', () => {
    const r = parse('فول مدمس 200 جم، عيش بلدي 90 جم');
    expect(r.items.length).toBe(2);
  });
  it('plus separator', () => {
    const r = parse('صدر فراخ مشوي 200 جم + رز أبيض مسلوق 250 جم');
    expect(r.items.length).toBe(2);
    expect(Math.round(r.items.reduce((s, i) => s + i.kcal, 0))).toBe(655);
  });
  it('newline separator', () => {
    const r = parse('بيض مقلي 100 جم\nفول مدمس 150 جم\nعيش بلدي 60 جم');
    expect(r.items.length).toBe(3);
  });
  it('three items with و', () => {
    const r = parse('فول مدمس 200 جم و بيضة مسلوقة و عيش بلدي 45 جم');
    expect(r.items.length).toBe(3);
    const kcal = r.items.reduce((s, i) => s + i.kcal, 0);
    expect(Math.abs(kcal - 457)).toBeLessThan(70);
  });
});

describe('aliases and spelling variants', () => {
  const cases: [string, string][] = [
    ['ثومية 30 جم', 'تومية'], ['توميه 30 جم', 'تومية'], ['بلوبيف 50 جم', 'بلوبيف'],
    ['كورند بيف 50 جم', 'بلوبيف'], ['عيش فلاحي 90 جم', 'عيش بلدي'],
    ['صدور فراخ 200 جم', 'صدر فراخ مشوي'], ['اندومي فراخ 75 جم', 'إندومي بالفراخ'],
    ['حجازيه 100 جم', 'حجازية'], ['كشرى 450 جم', 'كشري'],
    ['ارز بسمتي 300 جم', 'رز بسمتي مسلوق'], ['لبن 250 مللي', 'لبن كامل الدسم'],
  ];
  for (const [input, expectedName] of cases) {
    it(input, () => { expect(one(input).food.name_ar).toBe(expectedName); });
  }
});

describe('assumptions and unmatched', () => {
  it('assumed flag when no weight', () => {
    const i = one('كشري');
    expect(i.assumed).toBe(true);
    expect(i.assumptionNote).toBeTruthy();
  });
  it('no assumed flag with explicit grams', () => {
    expect(one('كشري 300 جم').assumed).toBe(false);
  });
  it('nonsense is unmatched, no crash', () => {
    const r = parse('xyzqqq بلابلابلا');
    expect(r.items.length).toBe(0);
    expect(r.unmatched.length).toBeGreaterThan(0);
  });
  it('empty input', () => {
    const r = parse('');
    expect(r.items.length).toBe(0);
  });
  it('mixed matched + unmatched', () => {
    const r = parse('رز أبيض مسلوق 200 جم و حاجة غريبة جدا');
    expect(r.items.length).toBe(1);
  });
});

describe('search sanity', () => {
  const queries = ['فول', 'طعمية', 'فلافل', 'ملوخية', 'محشي', 'شاورما', 'كبدة', 'سمك مشوي',
    'مكرونة بشاميل', 'بسبوسة', 'كنافة', 'جبنة قريش', 'تمر', 'موز', 'شاي', 'قهوة',
    'شيبسي', 'مولتو', 'زبادي', 'عدس', 'بطاطس', 'فراخ', 'لحمة', 'بيض', 'عيش', 'رز'];
  for (const q of queries) {
    it(`search: ${q}`, () => {
      expect(index.search(q, 5).length).toBeGreaterThan(0);
    });
  }
  it('search benchmark <50ms avg', () => {
    const qs = [...queries, 'تومية', 'بلوبيف', 'كشري', 'حواوشي', 'فتة', 'مسقعة'];
    const t0 = performance.now();
    for (let i = 0; i < 200; i++) index.search(qs[i % qs.length], 20);
    const avg = (performance.now() - t0) / 200;
    expect(avg).toBeLessThan(50);
  });
});

describe('fuzz', () => {
  it('10000 random strings do not crash', () => {
    const chars = 'ابجدهوزحطيكلمنسعفصقرشت0123456789 جمكيلووربعنصطبقمعلقةو،+';
    let seed = 42;
    const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    for (let i = 0; i < 10000; i++) {
      const len = Math.floor(rnd() * 40);
      let s = '';
      for (let j = 0; j < len; j++) s += chars[Math.floor(rnd() * chars.length)];
      parseEntry(s, index);
    }
  });
});
