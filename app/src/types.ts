export interface Food {
  id: number;
  name_ar: string;
  name_norm: string;
  category: string;
  kcal_100g: number;
  protein_100g: number;
  default_g: number;
  serving_label: string | null;
  state: string | null;
  brand: string | null;
  source: string;
  confidence: number;
  is_user?: number;
  aliases: string[];
  aliases_norm: string[];
}

export interface LogEntry {
  id: number;
  day: string; // YYYY-MM-DD local
  ts: number;
  food_id: number | null;
  label: string;
  grams: number;
  kcal: number;
  protein: number;
  kcal_100g: number;
  protein_100g: number;
  assumed: number;
  raw_text: string | null;
}

export interface Settings {
  kcalGoal: number;
  proteinGoal: number;
  theme: 'system' | 'light' | 'dark';
  digits: 'western' | 'arabic';
  reminderOn: boolean;
  reminderTime: string; // HH:MM
  dayRolloverHour: number;
  weekStart: number; // 0=Sun..6=Sat ; default 6 (Saturday)
  includeEmptyDays: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  kcalGoal: 2000,
  proteinGoal: 160,
  theme: 'system',
  digits: 'western',
  reminderOn: true,
  reminderTime: '21:30',
  dayRolloverHour: 0,
  weekStart: 6,
  includeEmptyDays: false,
};

export const CATEGORIES = [
  'خبز ومخبوزات', 'أرز ومكرونة وحبوب', 'بقوليات', 'لحوم حمراء', 'دواجن',
  'أسماك ومأكولات بحرية', 'بيض', 'ألبان وأجبان', 'خضروات', 'فاكهة',
  'مكسرات وبذور', 'زيوت ودهون', 'حلويات', 'مشروبات', 'وجبات سريعة وشارع',
  'أطباق مصرية رئيسية', 'شوربة وسلطات وتسبيكات', 'منتجات معبأة', 'مكملات ورياضة', 'أخرى',
];
