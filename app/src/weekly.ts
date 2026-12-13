import type { LogEntry } from './types';
import { addDays, toKey } from './store';

export interface DayTotal { day: string; kcal: number; protein: number; count: number; }
export interface WeekSummary {
  start: string; days: DayTotal[];
  avgKcal: number; avgProtein: number; totalKcal: number; totalProtein: number;
  loggedDays: number; daysInGoal: number;
  best: DayTotal | null; worst: DayTotal | null;
}

/** Start of week containing `key`, weekStart 0=Sun..6=Sat (default 6 Saturday). */
export function weekStartOf(key: string, weekStart = 6): string {
  const [y, m, d] = key.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  const diff = (date.getDay() - weekStart + 7) % 7;
  return addDays(key, -diff);
}

export function summarizeWeek(entries: LogEntry[], startKey: string,
                              kcalGoal: number, includeEmptyDays = false): WeekSummary {
  const days: DayTotal[] = [];
  for (let i = 0; i < 7; i++) {
    const day = addDays(startKey, i);
    const dayEntries = entries.filter((e) => e.day === day);
    days.push({
      day,
      kcal: dayEntries.reduce((s, e) => s + e.kcal, 0),
      protein: dayEntries.reduce((s, e) => s + e.protein, 0),
      count: dayEntries.length,
    });
  }
  const logged = days.filter((d) => d.count > 0);
  const denom = includeEmptyDays ? 7 : Math.max(1, logged.length);
  const totalKcal = days.reduce((s, d) => s + d.kcal, 0);
  const totalProtein = days.reduce((s, d) => s + d.protein, 0);
  const sorted = [...logged].sort((a, b) => a.kcal - b.kcal);
  return {
    start: startKey, days,
    avgKcal: totalKcal / denom, avgProtein: totalProtein / denom,
    totalKcal, totalProtein,
    loggedDays: logged.length,
    daysInGoal: logged.filter((d) => d.kcal <= kcalGoal).length,
    best: sorted[0] ?? null, worst: sorted[sorted.length - 1] ?? null,
  };
}

export const DAY_NAMES_AR = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
export function dayNameAr(key: string): string {
  const [y, m, d] = key.split('-').map(Number);
  return DAY_NAMES_AR[new Date(y, m - 1, d).getDay()];
}
export { toKey };
