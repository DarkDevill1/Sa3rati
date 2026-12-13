import { Capacitor } from '@capacitor/core';
import type { Settings } from './types';

// End-of-day reminder (plan Phase 8, option 1):
// daily repeating notification as safety net; cancelled for today once food is
// logged; re-armed on app open / settings change. Reboot rescheduling is
// handled by the local-notifications plugin's boot receiver.
//
// IMPORTANT (v1.0.1 fix): notifications are scheduled with
// isExactNotification: false. The plugin defaults to exact alarms, and on
// Android 12+ schedule() then opens the system "Alarms & reminders" settings
// screen when the exact-alarm permission is missing (the default for fresh
// installs on Android 14+). That ejected the user from the app on every
// settings change / log / app open. A 21:30 reminder does not need an exact
// alarm; inexact delivery within a window is fine.
//
// Also: scheduleReminder never triggers a permission dialog implicitly. It
// only schedules when notification permission is already granted. Permission
// is requested only from explicit user actions (toggling the reminder on,
// test-notification button).
const REMINDER_ID = 1001;
const TEST_ID = 1002;

async function plugin() {
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  return LocalNotifications;
}

function withTimeout<T>(p: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([
    p.catch(() => fallback),
    new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms)),
  ]);
}

let channelReady = false;
export async function ensureChannel(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;
  if (channelReady) return true;
  try {
    const ln = await plugin();
    await ln.createChannel({
      id: 'logging_reminder',
      name: 'تذكير التسجيل',
      description: 'تذكير آخر اليوم لو مسجلتش أكل',
      importance: 4,
      visibility: 1,
    });
    channelReady = true;
    return true;
  } catch {
    return false;
  }
}

/** Importance of our channel (0 = user blocked the channel in system
 *  settings; createChannel cannot raise it back). -1 = unknown/web. */
export async function channelImportance(): Promise<number> {
  if (!Capacitor.isNativePlatform()) return -1;
  try {
    const ln = await plugin();
    const { channels } = await ln.listChannels();
    const ch = channels.find((c) => c.id === 'logging_reminder');
    return ch?.importance ?? -1;
  } catch {
    return -1;
  }
}

/** Never throws, never hangs: resolves 'unknown' on any plugin failure. */
export async function permissionState(): Promise<string> {
  if (!Capacitor.isNativePlatform()) return 'web';
  return withTimeout(
    (async () => {
      const ln = await plugin();
      const p = await ln.checkPermissions();
      return p.display;
    })(),
    2000,
    'unknown',
  );
}

export async function requestPermission(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;
  try {
    const ln = await plugin();
    const p = await ln.requestPermissions();
    return p.display === 'granted';
  } catch {
    return false;
  }
}

export function nextFire(time: string, skipToday: boolean, now = new Date()): Date {
  const [h, m] = time.split(':').map(Number);
  const fire = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m, 0);
  if (skipToday || fire <= now) fire.setDate(fire.getDate() + 1);
  return fire;
}

export const REMINDER_DAYS = 7;
export const REMINDER_IDS = Array.from({ length: REMINDER_DAYS }, (_, i) => REMINDER_ID + i);

/** Pure payload builder (unit-tested): one inexact one-shot per day for the
 *  next REMINDER_DAYS days, re-armed on app open / log / settings change.
 *  Deliberately NOT schedule:{at, repeats:true, every:'day'}: the plugin
 *  turns that into AlarmManager.setRepeating(at, interval = at - now), i.e.
 *  it would repeat every few hours instead of daily. allowWhileIdle:true
 *  maps to setAndAllowWhileIdle(RTC_WAKEUP) — still inexact (no exact-alarm
 *  permission prompt), but not batched/deferred like plain set(RTC). */
export function buildReminderNotifications(settings: Settings, loggedToday: boolean, now = new Date()) {
  const first = nextFire(settings.reminderTime, loggedToday, now);
  return REMINDER_IDS.map((id, i) => {
    const at = new Date(first);
    at.setDate(at.getDate() + i);
    return {
      id,
      title: 'سعراتي',
      body: 'لسه مسجلتش أكل النهاردة — اكتب اللي أكلته في ثواني 🍽️',
      channelId: 'logging_reminder',
      isExactNotification: false,
      schedule: { at, allowWhileIdle: true },
      extra: { route: 'add' },
    };
  });
}

/** (Re)schedule the daily reminder. If food already logged today, start tomorrow.
 *  No-op (silent) when reminder is off or notification permission not granted —
 *  never shows a permission dialog or system settings screen by itself. */
export async function scheduleReminder(settings: Settings, loggedToday: boolean) {
  if (!Capacitor.isNativePlatform()) return;
  try {
    const ln = await plugin();
    await ln.cancel({ notifications: REMINDER_IDS.map((id) => ({ id })) }).catch(() => {});
    if (!settings.reminderOn) return;
    if ((await permissionState()) !== 'granted') return;
    if (!(await ensureChannel())) return;
    await ln.schedule({ notifications: buildReminderNotifications(settings, loggedToday) });
  } catch { /* reminder is best-effort; never break the UI */ }
}

export async function cancelTodayReminder(settings: Settings) {
  // Food logged: push the repeating reminder to start tomorrow.
  await scheduleReminder(settings, true);
}

export const TEST_DELAY_MS = 3000;

/** Pure payload builder (unit-tested). allowWhileIdle is the v1.1.0 fix for
 *  "test notification does not work": without it the plugin used plain
 *  AlarmManager.set(RTC, now+3s), an inexact alarm Android/Samsung may batch
 *  and defer far beyond 3s (or past the point the user stops waiting).
 *  setAndAllowWhileIdle(RTC_WAKEUP) is still inexact — no exact-alarm
 *  permission or settings screen — but fires promptly. */
export function buildTestNotification(now = new Date()) {
  return {
    id: TEST_ID,
    title: 'سعراتي',
    body: 'ده إشعار تجريبي — التذكير شغال ✅',
    channelId: 'logging_reminder',
    isExactNotification: false,
    schedule: { at: new Date(now.getTime() + TEST_DELAY_MS), allowWhileIdle: true },
  };
}

/** Schedule the test notification. THROWS on any failure (channel, plugin
 *  rejection, not actually pending afterwards) so the UI can surface it —
 *  v1.0.1 let rejections escape unhandled and showed nothing. */
export async function sendTestNotification(): Promise<void> {
  if (!Capacitor.isNativePlatform()) throw new Error('not-native');
  const ln = await plugin();
  if (!(await ensureChannel())) throw new Error('channel-failed');
  await ln.cancel({ notifications: [{ id: TEST_ID }] }).catch(() => {});
  await ln.schedule({ notifications: [buildTestNotification()] });
  const pending = await ln.getPending().catch(() => null);
  if (pending && !pending.notifications.some((n) => n.id === TEST_ID)) {
    throw new Error('not-pending');
  }
}
