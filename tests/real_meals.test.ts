import { it, expect } from 'vitest';
import { readFileSync, writeFileSync } from 'fs';
import seedFoods from '../app/src/foods_seed.json';
import { FoodIndex } from '../app/src/foods';
import { parseEntry } from '../app/src/parser';
import type { Food } from '../app/src/types';

const index = new FoodIndex(seedFoods as Food[]);

it('real meals validation -> tests/real_meals_report.md', () => {
  const raw = readFileSync(new URL('../real_meals_input.txt', import.meta.url), 'utf-8');
  const lines = raw.split('\n').filter((l) => l.trim() && !l.startsWith('#'));
  let md = '# Real-Meal Validation Report\n\nAhmed\'s actual past meals (Nov–Dec 2026) run through the parser.\nExpected totals are prior estimates; ±15% is acceptable.\n\n';
  md += '| Meal | Parsed items | kcal | protein | Expected | Verdict |\n|---|---|---|---|---|---|\n';
  let pass = 0;
  for (const line of lines) {
    const [input, expected] = line.split('||').map((s) => s.trim());
    const { items, unmatched } = parseEntry(input, index);
    const kcal = items.reduce((s, i) => s + i.kcal, 0);
    const protein = items.reduce((s, i) => s + i.protein, 0);
    const expKcal = Number((expected.match(/~(\d+)\s*kcal/) ?? [])[1] ?? NaN);
    const within = isFinite(expKcal) && Math.abs(kcal - expKcal) <= expKcal * 0.15;
    if (within && unmatched.length === 0) pass++;
    const parsed = items.map((i) => `${i.food.name_ar} ${Math.round(i.grams)}جم${i.assumed ? ' (افتراضي)' : ''}`).join(' + ')
      + (unmatched.length ? ` ⚠️ unmatched: ${unmatched.join(', ')}` : '');
    md += `| ${input} | ${parsed} | ${Math.round(kcal)} | ${protein.toFixed(1)} | ${expected} | ${within ? '✅' : '⚠️'} |\n`;
  }
  md += `\n**${pass}/${lines.length} meals within ±15% of expected with no unmatched segments.**\n`;
  writeFileSync(new URL('./real_meals_report.md', import.meta.url), md);
  console.log(md);
  expect(pass).toBeGreaterThanOrEqual(Math.floor(lines.length * 0.8));
});
