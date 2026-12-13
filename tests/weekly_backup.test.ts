import { describe, it, expect } from 'vitest';
import { summarizeWeek, weekStartOf } from '../app/src/weekly';
import { buildBackup, parseBackup } from '../app/src/backup';
import { addDays } from '../app/src/store';
import { DEFAULT_SETTINGS, type LogEntry } from '../app/src/types';

const entry = (day: string, kcal: number, protein: number): LogEntry => ({
  id: Math.random(), day, ts: 0, food_id: 1, label: 'x', grams: 100,
  kcal, protein, kcal_100g: kcal, protein_100g: protein, assumed: 0, raw_text: null,
});

describe('weekly aggregation', () => {
  it('week starts Saturday', () => {
    // 2026-12-12 is a Saturday; 2026-12-13 Sunday belongs to same week
    expect(weekStartOf('2026-12-12', 6)).toBe('2026-12-12');
    expect(weekStartOf('2026-12-13', 6)).toBe('2026-12-12');
    expect(weekStartOf('2026-12-18', 6)).toBe('2026-12-12'); // Friday
    expect(weekStartOf('2026-12-19', 6)).toBe('2026-12-19'); // next Saturday
  });
  it('averages exclude empty days by default', () => {
    const entries = [entry('2026-12-12', 2000, 150), entry('2026-12-13', 1800, 140)];
    const s = summarizeWeek(entries, '2026-12-12', 2000, false);
    expect(s.avgKcal).toBe(1900);
    expect(s.loggedDays).toBe(2);
    expect(s.daysInGoal).toBe(2);
    expect(s.totalKcal).toBe(3800);
  });
  it('includeEmptyDays divides by 7', () => {
    const entries = [entry('2026-12-12', 2100, 140)];
    const s = summarizeWeek(entries, '2026-12-12', 2000, true);
    expect(s.avgKcal).toBe(300);
  });
  it('addDays crosses month/year', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
});

describe('backup round-trip', () => {
  it('export -> parse -> identical', () => {
    const data = {
      settings: { ...DEFAULT_SETTINGS },
      log: [entry('2026-12-12', 500, 40)],
      userFoods: [],
      useCounts: { 5: 3 },
    };
    const backup = buildBackup(data);
    const parsed = parseBackup(JSON.stringify(backup));
    expect(parsed.log_entries.length).toBe(1);
    expect(parsed.settings.kcalGoal).toBe(2000);
    expect(parsed.settings.proteinGoal).toBe(160);
  });
  it('rejects corrupt files', () => {
    expect(() => parseBackup('not json')).toThrow();
    expect(() => parseBackup('{"schema_version":99}')).toThrow();
    expect(() => parseBackup('{"schema_version":1}')).toThrow();
  });
});
