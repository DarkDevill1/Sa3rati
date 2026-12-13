import { Capacitor } from '@capacitor/core';
import type { Food, LogEntry, Settings } from './types';
import { DEFAULT_SETTINGS } from './types';
import { normalizeArabic } from './normalize';

// Data layer: SQLite on device (plan Phase 4), localStorage fallback on web
// or if the native plugin fails to initialise. Same repository interface.

export interface UserFood extends Food {}

interface Backend {
  init(): Promise<void>;
  getLog(day: string): Promise<LogEntry[]>;
  getLogRange(fromDay: string, toDay: string): Promise<LogEntry[]>;
  addLog(e: Omit<LogEntry, 'id'>): Promise<LogEntry>;
  addLogBatch(entries: Omit<LogEntry, 'id'>[]): Promise<void>;
  updateLog(e: LogEntry): Promise<void>;
  deleteLog(id: number): Promise<void>;
  getSettings(): Promise<Settings>;
  saveSettings(s: Settings): Promise<void>;
  getUserFoods(): Promise<UserFood[]>;
  saveUserFood(f: UserFood): Promise<void>;
  deleteUserFood(id: number): Promise<void>;
  getUseCounts(): Promise<Record<number, number>>;
  bumpUse(foodId: number): Promise<void>;
  bumpUseBatch(foodIds: number[]): Promise<void>;
  exportAll(): Promise<{ settings: Settings; log: LogEntry[]; userFoods: UserFood[]; useCounts: Record<number, number> }>;
  importAll(data: { settings: Settings; log: LogEntry[]; userFoods: UserFood[]; useCounts: Record<number, number> }, mode: 'merge' | 'replace'): Promise<void>;
  clearAll(): Promise<void>;
  kind: string;
}

// ---------- localStorage backend ----------
class LocalBackend implements Backend {
  kind = 'localStorage';
  private read<T>(key: string, fallback: T): T {
    try { const v = localStorage.getItem('sa3rati:' + key); return v ? JSON.parse(v) : fallback; }
    catch { return fallback; }
  }
  private write(key: string, v: unknown) { localStorage.setItem('sa3rati:' + key, JSON.stringify(v)); }
  async init() {}
  async getLog(day: string) { return this.read<LogEntry[]>('log', []).filter((e) => e.day === day).sort((a, b) => a.ts - b.ts); }
  async getLogRange(from: string, to: string) {
    return this.read<LogEntry[]>('log', []).filter((e) => e.day >= from && e.day <= to).sort((a, b) => a.ts - b.ts);
  }
  async addLog(e: Omit<LogEntry, 'id'>) {
    const log = this.read<LogEntry[]>('log', []);
    const entry = { ...e, id: Date.now() * 1000 + Math.floor(Math.random() * 1000) };
    log.push(entry); this.write('log', log); return entry;
  }
  async addLogBatch(entries: Omit<LogEntry, 'id'>[]) {
    if (!entries.length) return;
    const log = this.read<LogEntry[]>('log', []);
    entries.forEach((e, i) => log.push({ ...e, id: Date.now() * 1000 + i * 7 + Math.floor(Math.random() * 7) }));
    this.write('log', log);
  }
  async updateLog(e: LogEntry) {
    const log = this.read<LogEntry[]>('log', []).map((x) => (x.id === e.id ? e : x));
    this.write('log', log);
  }
  async deleteLog(id: number) { this.write('log', this.read<LogEntry[]>('log', []).filter((x) => x.id !== id)); }
  async getSettings() { return { ...DEFAULT_SETTINGS, ...this.read<Partial<Settings>>('settings', {}) }; }
  async saveSettings(s: Settings) { this.write('settings', s); }
  async getUserFoods() { return this.read<UserFood[]>('userFoods', []); }
  async saveUserFood(f: UserFood) {
    const foods = this.read<UserFood[]>('userFoods', []).filter((x) => x.id !== f.id);
    foods.push(f); this.write('userFoods', foods);
  }
  async deleteUserFood(id: number) { this.write('userFoods', this.read<UserFood[]>('userFoods', []).filter((x) => x.id !== id)); }
  async getUseCounts() { return this.read<Record<number, number>>('useCounts', {}); }
  async bumpUse(foodId: number) {
    const c = await this.getUseCounts(); c[foodId] = (c[foodId] ?? 0) + 1; this.write('useCounts', c);
  }
  async bumpUseBatch(foodIds: number[]) {
    if (!foodIds.length) return;
    const c = await this.getUseCounts();
    for (const id of foodIds) c[id] = (c[id] ?? 0) + 1;
    this.write('useCounts', c);
  }
  async exportAll() {
    return { settings: await this.getSettings(), log: this.read<LogEntry[]>('log', []),
             userFoods: await this.getUserFoods(), useCounts: await this.getUseCounts() };
  }
  async importAll(data: any, mode: 'merge' | 'replace') {
    if (mode === 'replace') {
      this.write('log', data.log); this.write('userFoods', data.userFoods);
      this.write('settings', data.settings); this.write('useCounts', data.useCounts ?? {});
    } else {
      const log = this.read<LogEntry[]>('log', []);
      const ids = new Set(log.map((e) => e.id));
      for (const e of data.log) if (!ids.has(e.id)) log.push(e);
      this.write('log', log);
      const foods = this.read<UserFood[]>('userFoods', []);
      const fids = new Set(foods.map((f) => f.id));
      for (const f of data.userFoods) if (!fids.has(f.id)) foods.push(f);
      this.write('userFoods', foods);
    }
  }
  async clearAll() {
    for (const k of ['log', 'settings', 'userFoods', 'useCounts']) localStorage.removeItem('sa3rati:' + k);
  }
}

// ---------- SQLite backend ----------
class SqliteBackend implements Backend {
  kind = 'sqlite';
  private db: any;
  async init() {
    const { CapacitorSQLite, SQLiteConnection } = await import('@capacitor-community/sqlite');
    const sqlite = new SQLiteConnection(CapacitorSQLite);
    const consistency = await sqlite.checkConnectionsConsistency().catch(() => ({ result: false }));
    const isConn = (await sqlite.isConnection('sa3rati_user', false).catch(() => ({ result: false }))).result;
    this.db = consistency.result && isConn
      ? await sqlite.retrieveConnection('sa3rati_user', false)
      : await sqlite.createConnection('sa3rati_user', false, 'no-encryption', 1, false);
    await this.db.open();
    // WAL: readers (day/week navigation) don't block behind write transactions.
    // Best-effort: if the plugin rejects a PRAGMA, the app still works.
    await this.db.query('PRAGMA journal_mode=WAL').catch(() => {});
    await this.db.query('PRAGMA synchronous=NORMAL').catch(() => {});
    await this.db.query('PRAGMA busy_timeout=3000').catch(() => {});
    await this.db.execute(`
      CREATE TABLE IF NOT EXISTS log_entries (
        id INTEGER PRIMARY KEY AUTOINCREMENT, day TEXT NOT NULL, ts INTEGER NOT NULL,
        food_id INTEGER, label TEXT NOT NULL, grams REAL NOT NULL, kcal REAL NOT NULL,
        protein REAL NOT NULL, kcal_100g REAL, protein_100g REAL,
        assumed INTEGER DEFAULT 0, raw_text TEXT);
      CREATE INDEX IF NOT EXISTS idx_log_day ON log_entries(day);
      CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
      CREATE TABLE IF NOT EXISTS user_foods (id INTEGER PRIMARY KEY, json TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS use_counts (food_id INTEGER PRIMARY KEY, n INTEGER NOT NULL);
      PRAGMA user_version = 1;
    `);
  }
  private async q(sql: string, params: any[] = []): Promise<any[]> {
    try {
      const res = await this.db.query(sql, params);
      return res.values ?? [];
    } catch (e) {
      // One retry: transient "database is locked" / bridge hiccups after
      // app resume otherwise left the UI on a stale screen (looked frozen).
      await new Promise((r) => setTimeout(r, 300));
      const res = await this.db.query(sql, params);
      return res.values ?? [];
    }
  }
  private async run(sql: string, params: any[] = []) {
    await this.db.run(sql, params);
  }
  async getLog(day: string) { return this.q('SELECT * FROM log_entries WHERE day=? ORDER BY ts', [day]); }
  async getLogRange(from: string, to: string) {
    return this.q('SELECT * FROM log_entries WHERE day>=? AND day<=? ORDER BY ts', [from, to]);
  }
  async addLog(e: Omit<LogEntry, 'id'>) {
    const res = await this.db.run(
      'INSERT INTO log_entries (day,ts,food_id,label,grams,kcal,protein,kcal_100g,protein_100g,assumed,raw_text) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
      [e.day, e.ts, e.food_id, e.label, e.grams, e.kcal, e.protein, e.kcal_100g, e.protein_100g, e.assumed, e.raw_text]);
    return { ...e, id: res.changes?.lastId ?? Date.now() };
  }
  async addLogBatch(entries: Omit<LogEntry, 'id'>[]) {
    if (!entries.length) return;
    // One bridge call, one transaction — previously 2 awaited writes per item
    // queued ahead of navigation reads and made day changes feel frozen.
    await this.db.executeSet(entries.map((e) => ({
      statement: 'INSERT INTO log_entries (day,ts,food_id,label,grams,kcal,protein,kcal_100g,protein_100g,assumed,raw_text) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
      values: [e.day, e.ts, e.food_id, e.label, e.grams, e.kcal, e.protein, e.kcal_100g, e.protein_100g, e.assumed, e.raw_text],
    })), true);
  }
  async updateLog(e: LogEntry) {
    await this.run('UPDATE log_entries SET day=?,label=?,grams=?,kcal=?,protein=?,assumed=? WHERE id=?',
      [e.day, e.label, e.grams, e.kcal, e.protein, e.assumed, e.id]);
  }
  async deleteLog(id: number) { await this.run('DELETE FROM log_entries WHERE id=?', [id]); }
  async getSettings() {
    const rows = await this.q("SELECT value FROM settings WHERE key='settings'");
    const saved = rows.length ? JSON.parse(rows[0].value) : {};
    return { ...DEFAULT_SETTINGS, ...saved };
  }
  async saveSettings(s: Settings) {
    await this.run("INSERT OR REPLACE INTO settings (key,value) VALUES ('settings',?)", [JSON.stringify(s)]);
  }
  async getUserFoods() {
    const rows = await this.q('SELECT json FROM user_foods');
    return rows.map((r) => JSON.parse(r.json));
  }
  async saveUserFood(f: UserFood) {
    await this.run('INSERT OR REPLACE INTO user_foods (id,json) VALUES (?,?)', [f.id, JSON.stringify(f)]);
  }
  async deleteUserFood(id: number) { await this.run('DELETE FROM user_foods WHERE id=?', [id]); }
  async getUseCounts() {
    const rows = await this.q('SELECT food_id,n FROM use_counts');
    const out: Record<number, number> = {};
    for (const r of rows) out[r.food_id] = r.n;
    return out;
  }
  async bumpUse(foodId: number) {
    await this.run('INSERT INTO use_counts (food_id,n) VALUES (?,1) ON CONFLICT(food_id) DO UPDATE SET n=n+1', [foodId]);
  }
  async bumpUseBatch(foodIds: number[]) {
    if (!foodIds.length) return;
    await this.db.executeSet(foodIds.map((id) => ({
      statement: 'INSERT INTO use_counts (food_id,n) VALUES (?,1) ON CONFLICT(food_id) DO UPDATE SET n=n+1',
      values: [id],
    })), true);
  }
  async exportAll() {
    return { settings: await this.getSettings(),
             log: await this.q('SELECT * FROM log_entries ORDER BY ts'),
             userFoods: await this.getUserFoods(), useCounts: await this.getUseCounts() };
  }
  async importAll(data: any, mode: 'merge' | 'replace') {
    if (mode === 'replace') {
      await this.db.execute('DELETE FROM log_entries; DELETE FROM user_foods; DELETE FROM use_counts;');
    }
    const existing = new Set((await this.q('SELECT id FROM log_entries')).map((r) => r.id));
    for (const e of data.log) {
      if (mode === 'merge' && existing.has(e.id)) continue;
      await this.db.run(
        'INSERT OR IGNORE INTO log_entries (id,day,ts,food_id,label,grams,kcal,protein,kcal_100g,protein_100g,assumed,raw_text) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
        [e.id, e.day, e.ts, e.food_id, e.label, e.grams, e.kcal, e.protein, e.kcal_100g, e.protein_100g, e.assumed, e.raw_text]);
    }
    for (const f of data.userFoods) await this.saveUserFood(f);
    if (mode === 'replace') await this.saveSettings(data.settings);
  }
  async clearAll() {
    await this.db.execute('DELETE FROM log_entries; DELETE FROM user_foods; DELETE FROM use_counts; DELETE FROM settings;');
  }
}

let backend: Backend | null = null;
export async function getStore(): Promise<Backend> {
  if (backend) return backend;
  if (Capacitor.isNativePlatform()) {
    try {
      const b = new SqliteBackend();
      await b.init();
      backend = b;
      return backend;
    } catch (e) {
      console.warn('SQLite init failed, falling back to localStorage', e);
    }
  }
  backend = new LocalBackend();
  await backend.init();
  return backend;
}

export function makeUserFood(name: string, kcal: number, protein: number, defaultG: number,
                             category: string, aliases: string[]): UserFood {
  return {
    id: -(Date.now() % 1000000000),
    name_ar: name, name_norm: normalizeArabic(name), category,
    kcal_100g: kcal, protein_100g: protein, default_g: defaultG,
    serving_label: null, state: 'ready', brand: null,
    source: 'user', confidence: 4, is_user: 1,
    aliases, aliases_norm: aliases.map(normalizeArabic),
  };
}

// ---- date helpers (local calendar days, Africa/Cairo via device tz) ----
export function dayKey(date: Date, rolloverHour = 0): string {
  const d = new Date(date);
  if (d.getHours() < rolloverHour) d.setDate(d.getDate() - 1);
  return toKey(d);
}
export function toKey(d: Date): string {
  const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), dd = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
}
export function addDays(key: string, n: number): string {
  const [y, m, d] = key.split('-').map(Number);
  const date = new Date(y, m - 1, d + n);
  return toKey(date);
}

// ---- in-memory log cache (v1.0.1) ----
// Day/week navigation previously awaited a SQLite bridge query on every tap
// with no UI feedback; any bridge/write contention made it look frozen.
// Cached days render synchronously; adjacent days/weeks are prefetched.
// Any log mutation must call invalidate().
export class LogCache {
  private days = new Map<string, LogEntry[]>();
  private weeks = new Map<string, LogEntry[]>();

  invalidate() {
    this.days.clear();
    this.weeks.clear();
  }

  hasDay(day: string): boolean { return this.days.has(day); }
  hasWeek(start: string): boolean { return this.weeks.has(start); }

  async day(day: string, fetch: (day: string) => Promise<LogEntry[]>): Promise<LogEntry[]> {
    const hit = this.days.get(day);
    if (hit) return hit;
    const entries = await fetch(day);
    this.days.set(day, entries);
    return entries;
  }

  async week(start: string, fetchRange: (from: string, to: string) => Promise<LogEntry[]>): Promise<LogEntry[]> {
    const hit = this.weeks.get(start);
    if (hit) return hit;
    const entries = await fetchRange(start, addDays(start, 6));
    this.weeks.set(start, entries);
    for (let i = 0; i < 7; i++) {
      const d = addDays(start, i);
      if (!this.days.has(d)) this.days.set(d, entries.filter((e) => e.day === d));
    }
    return entries;
  }
}
