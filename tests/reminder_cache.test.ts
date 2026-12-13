import { describe, it, expect, vi } from 'vitest';
import { buildReminderNotifications, buildTestNotification, nextFire, REMINDER_DAYS } from '../app/src/reminder';
import { LogCache } from '../app/src/store';
import { DEFAULT_SETTINGS, type LogEntry } from '../app/src/types';

describe('reminder payload (v1.0.1 exact-alarm fix)', () => {
  it('schedules inexact so Android never opens the Alarms & reminders screen', () => {
    const ns = buildReminderNotifications(DEFAULT_SETTINGS, false, new Date(2026, 11, 13, 12, 0));
    expect(ns).toHaveLength(REMINDER_DAYS);
    for (const n of ns) {
      expect(n.isExactNotification).toBe(false);
      expect(n.schedule.allowWhileIdle).toBe(true);
      expect(n.channelId).toBe('logging_reminder');
    }
    // unique ids, exactly 24h apart (plugin at+repeats would repeat every
    // (at-now) instead of daily — regression guard)
    expect(new Set(ns.map((n) => n.id)).size).toBe(REMINDER_DAYS);
    for (let i = 1; i < ns.length; i++) {
      expect(ns[i].schedule.at.getTime() - ns[i - 1].schedule.at.getTime()).toBe(24 * 3600 * 1000);
    }
  });

  it('fires today when reminder time is still ahead and nothing logged', () => {
    const n = buildReminderNotifications(DEFAULT_SETTINGS, false, new Date(2026, 11, 13, 12, 0))[0];
    expect(n.schedule.at.getDate()).toBe(13);
    expect(n.schedule.at.getHours()).toBe(21);
    expect(n.schedule.at.getMinutes()).toBe(30);
  });

  it('starts tomorrow when food already logged today', () => {
    const n = buildReminderNotifications(DEFAULT_SETTINGS, true, new Date(2026, 11, 13, 12, 0))[0];
    expect(n.schedule.at.getDate()).toBe(14);
  });

  it('nextFire rolls to tomorrow after the reminder time has passed', () => {
    const fire = nextFire('21:30', false, new Date(2026, 11, 13, 22, 0));
    expect(fire.getDate()).toBe(14);
    expect(fire.getHours()).toBe(21);
  });

  it('nextFire honours a custom reminder time', () => {
    const fire = nextFire('07:15', false, new Date(2026, 11, 13, 6, 0));
    expect(fire.getDate()).toBe(13);
    expect(fire.getHours()).toBe(7);
    expect(fire.getMinutes()).toBe(15);
  });
});

const entry = (day: string): LogEntry => ({
  id: 1, day, ts: 0, food_id: 1, label: 'x', grams: 100, kcal: 100, protein: 10,
  kcal_100g: 100, protein_100g: 10, assumed: 0, raw_text: null,
});

describe('test notification payload (v1.1.0 fix)', () => {
  it('is near-immediate, inexact, allowWhileIdle, on the reminder channel', () => {
    const now = new Date(2026, 11, 13, 17, 9, 0);
    const n = buildTestNotification(now);
    expect(n.schedule.at.getTime() - now.getTime()).toBe(3000);
    expect(n.schedule.at.getTime()).toBeGreaterThan(now.getTime());
    expect(n.isExactNotification).toBe(false);
    expect(n.schedule.allowWhileIdle).toBe(true);
    expect(n.channelId).toBe('logging_reminder');
  });
});

describe('LogCache (day/week navigation)', () => {
  it('fetches a day once, then serves from cache', async () => {
    const cache = new LogCache();
    const fetch = vi.fn(async (d: string) => [entry(d)]);
    await cache.day('2026-12-13', fetch);
    const again = await cache.day('2026-12-13', fetch);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(again[0].day).toBe('2026-12-13');
    expect(cache.hasDay('2026-12-13')).toBe(true);
  });

  it('invalidate forces refetch', async () => {
    const cache = new LogCache();
    const fetch = vi.fn(async (d: string) => [entry(d)]);
    await cache.day('2026-12-13', fetch);
    cache.invalidate();
    expect(cache.hasDay('2026-12-13')).toBe(false);
    await cache.day('2026-12-13', fetch);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('week fetch fills the day cache for its 7 days', async () => {
    const cache = new LogCache();
    const fetchRange = vi.fn(async (from: string, to: string) => {
      expect(from).toBe('2026-12-12'); // Saturday
      expect(to).toBe('2026-12-18');   // Friday
      return [entry('2026-12-12'), entry('2026-12-14')];
    });
    const week = await cache.week('2026-12-12', fetchRange);
    expect(week).toHaveLength(2);
    expect(cache.hasWeek('2026-12-12')).toBe(true);
    // day lookups inside the week need no extra fetch
    const fetchDay = vi.fn(async (d: string) => [entry(d)]);
    expect(await cache.day('2026-12-14', fetchDay)).toHaveLength(1);
    expect(await cache.day('2026-12-15', fetchDay)).toHaveLength(0); // empty day cached
    expect(fetchDay).not.toHaveBeenCalled();
    // second week call served from cache
    await cache.week('2026-12-12', fetchRange);
    expect(fetchRange).toHaveBeenCalledTimes(1);
  });
});
