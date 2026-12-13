import { Capacitor } from '@capacitor/core';
import type { Settings } from './types';

export const BACKUP_SCHEMA = 1;

export interface BackupFile {
  schema_version: number;
  exported_at: string;
  app_version: string;
  settings: Settings;
  log_entries: any[];
  user_foods: any[];
  use_counts: Record<number, number>;
}

export function buildBackup(data: { settings: Settings; log: any[]; userFoods: any[]; useCounts: Record<number, number> }): BackupFile {
  return {
    schema_version: BACKUP_SCHEMA,
    exported_at: new Date().toISOString(),
    app_version: '1.1.0',
    settings: data.settings,
    log_entries: data.log,
    user_foods: data.userFoods,
    use_counts: data.useCounts,
  };
}

export function parseBackup(text: string): BackupFile {
  let obj: any;
  try { obj = JSON.parse(text); } catch { throw new Error('الملف مش JSON صالح'); }
  if (!obj || typeof obj !== 'object') throw new Error('الملف مش نسخة احتياطية صالحة');
  if (obj.schema_version !== BACKUP_SCHEMA) throw new Error(`إصدار النسخة الاحتياطية غير مدعوم (${obj.schema_version})`);
  if (!Array.isArray(obj.log_entries) || !Array.isArray(obj.user_foods) || !obj.settings) {
    throw new Error('النسخة الاحتياطية ناقصة بيانات');
  }
  for (const e of obj.log_entries) {
    if (typeof e.day !== 'string' || typeof e.grams !== 'number' || typeof e.kcal !== 'number') {
      throw new Error('في إدخالات تالفة في النسخة الاحتياطية');
    }
  }
  return obj as BackupFile;
}

export async function shareBackup(backup: BackupFile): Promise<void> {
  const date = backup.exported_at.slice(0, 10);
  const filename = `sa3rati-backup-${date}.json`;
  const text = JSON.stringify(backup, null, 2);
  if (Capacitor.isNativePlatform()) {
    const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem');
    const { Share } = await import('@capacitor/share');
    const res = await Filesystem.writeFile({
      path: filename, data: text, directory: Directory.Cache, encoding: Encoding.UTF8,
    });
    await Share.share({ title: 'نسخة سعراتي الاحتياطية', url: res.uri, dialogTitle: 'حفظ النسخة الاحتياطية' });
  } else {
    const blob = new Blob([text], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    URL.revokeObjectURL(a.href);
  }
}
