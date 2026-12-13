import './style.css';
import seedFoods from './foods_seed.json';
import { FoodIndex } from './foods';
import { parseEntry, type ParsedItem } from './parser';
import { getStore, dayKey, addDays, makeUserFood, LogCache } from './store';
import { summarizeWeek, weekStartOf, dayNameAr } from './weekly';
import { buildBackup, parseBackup, shareBackup } from './backup';
import * as reminder from './reminder';
import type { Food, LogEntry, Settings } from './types';
import { CATEGORIES } from './types';
import { Capacitor } from '@capacitor/core';

const app = document.getElementById('app')!;
let store: Awaited<ReturnType<typeof getStore>>;
let settings: Settings;
let index: FoodIndex;
let useCounts: Record<number, number> = {};
let currentDay: string;
let view: 'today' | 'week' | 'settings' = 'today';
let weekOffset = 0;
let toastTimer: any = null;
const logCache = new LogCache();
let renderSeq = 0;

const fmt = (n: number) => {
  const s = String(Math.round(n));
  return settings?.digits === 'arabic' ? s.replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d]) : s;
};
const fmt1 = (n: number) => {
  const s = (Math.round(n * 10) / 10).toString();
  return settings?.digits === 'arabic' ? s.replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d]) : s;
};
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

function applyTheme() {
  const dark = settings.theme === 'dark' ||
    (settings.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
}

function toast(msg: string, actionLabel?: string, action?: () => void) {
  document.querySelector('.toast')?.remove();
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = `<span>${esc(msg)}</span>` + (actionLabel ? `<button>${esc(actionLabel)}</button>` : '');
  if (actionLabel && action) el.querySelector('button')!.onclick = () => { action(); el.remove(); };
  document.body.appendChild(el);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.remove(), 4500);
}

function ringSvg(pct: number, color: string, center: string) {
  const r = 52, c = 2 * Math.PI * r;
  const filled = Math.min(1, Math.max(0, pct)) * c;
  return `<svg width="128" height="128" viewBox="0 0 128 128" role="img">
    <circle cx="64" cy="64" r="${r}" fill="none" stroke="var(--surface2)" stroke-width="13"/>
    <circle cx="64" cy="64" r="${r}" fill="none" stroke="${color}" stroke-width="13"
      stroke-linecap="round" stroke-dasharray="${filled} ${c}"
      transform="rotate(-90 64 64)" style="transition:stroke-dasharray .5s"/>
    <text x="64" y="72" text-anchor="middle" font-size="24" font-weight="800" fill="var(--text)" font-family="Cairo">${center}</text>
  </svg>`;
}

async function refreshIndex() {
  const userFoods = await store.getUserFoods();
  index = new FoodIndex([...(seedFoods as Food[]), ...userFoods]);
  useCounts = await store.getUseCounts();
}

// Serialized rendering (v1.0.1): only the latest render may touch the DOM,
// a slow/failed query can no longer leave a silently stale (frozen-looking)
// screen, and a loading dim appears if a render takes >250 ms.
async function render() {
  const seq = ++renderSeq;
  applyTheme();
  const loadingTimer = setTimeout(() => { if (seq === renderSeq) app.classList.add('loading'); }, 250);
  const watchdog = setTimeout(() => { if (seq === renderSeq) app.classList.remove('loading'); }, 4000);
  try {
    if (view === 'today') await renderToday(seq);
    else if (view === 'week') await renderWeek(seq);
    else await renderSettings(seq);
  } catch (e) {
    console.error('render failed', e);
    if (seq === renderSeq) toast('حصلت مشكلة في تحميل الصفحة، جرّب تاني');
  } finally {
    clearTimeout(loadingTimer);
    clearTimeout(watchdog);
    if (seq === renderSeq) {
      app.classList.remove('loading');
      renderNav();
    }
  }
}

const fetchDay = (day: string) => logCache.day(day, (d) => store.getLog(d));
const fetchWeek = (start: string) => logCache.week(start, (f, t) => store.getLogRange(f, t));
function prefetchDay(day: string) { if (!logCache.hasDay(day)) fetchDay(day).catch(() => {}); }
function prefetchWeek(start: string) { if (!logCache.hasWeek(start)) fetchWeek(start).catch(() => {}); }

function renderNav() {
  document.querySelector('nav.bottom')?.remove();
  const nav = document.createElement('nav');
  nav.className = 'bottom';
  nav.innerHTML = `
    <button data-v="today" class="${view === 'today' ? 'active' : ''}"><span class="ic">🍽️</span>اليوم</button>
    <button data-v="week" class="${view === 'week' ? 'active' : ''}"><span class="ic">📊</span>الأسبوع</button>
    <button data-v="settings" class="${view === 'settings' ? 'active' : ''}"><span class="ic">⚙️</span>الإعدادات</button>`;
  nav.querySelectorAll('button').forEach((b) => {
    (b as HTMLButtonElement).onclick = () => { view = (b as HTMLElement).dataset.v as any; render(); };
  });
  document.body.appendChild(nav);
}

function dayLabel(key: string): string {
  const today = dayKey(new Date(), settings.dayRolloverHour);
  if (key === today) return 'النهاردة';
  if (key === addDays(today, -1)) return 'امبارح';
  if (key === addDays(today, 1)) return 'بكرة';
  const [, m, d] = key.split('-');
  return `${dayNameAr(key)} ${fmt(+d)}/${fmt(+m)}`;
}

async function renderToday(seq: number) {
  const day = currentDay;
  const entries = await fetchDay(day);
  if (seq !== renderSeq) return; // superseded by a newer render
  prefetchDay(addDays(day, -1));
  prefetchDay(addDays(day, 1));
  const kcal = entries.reduce((s, e) => s + e.kcal, 0);
  const protein = entries.reduce((s, e) => s + e.protein, 0);
  const remaining = settings.kcalGoal - kcal;

  app.innerHTML = `
    <header class="top">
      <h1>سعراتي</h1>
      <div class="daynav">
        <button id="nextDay" aria-label="اليوم اللي بعده">›</button>
        <div class="daylabel">${dayLabel(currentDay)}</div>
        <button id="prevDay" aria-label="اليوم اللي قبله">‹</button>
      </div>
    </header>
    <div class="card">
      <div class="rings">
        <div class="ringwrap">${ringSvg(kcal / settings.kcalGoal, 'var(--kcal)', fmt(kcal))}
          <div class="lbl">سعرة</div><div class="sub">من ${fmt(settings.kcalGoal)}</div></div>
        <div class="ringwrap">${ringSvg(protein / settings.proteinGoal, 'var(--protein)', fmt(protein))}
          <div class="lbl">بروتين (جم)</div><div class="sub">من ${fmt(settings.proteinGoal)}</div></div>
      </div>
      <div class="remaining">${remaining >= 0
        ? `باقي لك <b>${fmt(remaining)}</b> سعرة و <b>${fmt(Math.max(0, settings.proteinGoal - protein))}</b> جم بروتين`
        : `عدّيت هدفك بـ <b>${fmt(-remaining)}</b> سعرة`}</div>
    </div>
    <div class="card" id="entriesCard">
      ${entries.length === 0
        ? '<div class="empty">لسه مسجلتش أكل في اليوم ده 🍽️<br>اكتب اللي أكلته تحت، زي: «صدر فراخ 200 جم ورز 250 جم»</div>'
        : entries.map((e) => `
          <div class="entry" data-id="${e.id}">
            <div class="info"><div class="name">${esc(e.label)} ${e.assumed ? '<span class="tag">وزن افتراضي</span>' : ''}</div>
            <div class="meta">${fmt(e.grams)} جم</div></div>
            <div class="nums">${fmt(e.kcal)} سعرة<small>${fmt1(e.protein)} جم بروتين</small></div>
          </div>`).join('')}
    </div>
    <div class="addbox">
      <div id="preview"></div>
      <div class="addrow">
        <input type="text" id="addInput" placeholder="اكتب اللي أكلته…" autocomplete="off" enterkeyhint="done">
        <button class="btn" id="addBtn">ضيف</button>
      </div>
      <div class="chips" id="quickChips"></div>
      <button class="btn secondary" id="searchBtn" style="width:100%">🔎 بحث في الأصناف (${fmt(index.size)} صنف)</button>
    </div>`;

  const goDay = (delta: number) => {
    currentDay = addDays(currentDay, delta);
    // Instant feedback: update the label now, data follows from cache/DB.
    const lbl = app.querySelector('.daylabel');
    if (lbl) lbl.textContent = dayLabel(currentDay);
    render();
  };
  (document.getElementById('prevDay') as HTMLButtonElement).onclick = () => goDay(-1);
  (document.getElementById('nextDay') as HTMLButtonElement).onclick = () => goDay(1);
  app.querySelectorAll('.entry').forEach((el) => {
    (el as HTMLElement).onclick = () => {
      const entry = entries.find((e) => e.id === Number((el as HTMLElement).dataset.id));
      if (entry) editEntrySheet(entry);
    };
  });

  const top = Object.entries(useCounts).sort((a, b) => b[1] - a[1]).slice(0, 6)
    .map(([id]) => index.byFoodId(Number(id))).filter(Boolean) as Food[];
  const chipsEl = document.getElementById('quickChips')!;
  chipsEl.innerHTML = top.map((f) => `<button class="chip" data-id="${f.id}">${esc(f.name_ar)}</button>`).join('');
  chipsEl.querySelectorAll('.chip').forEach((c) => {
    (c as HTMLElement).onclick = () => {
      const f = index.byFoodId(Number((c as HTMLElement).dataset.id))!;
      confirmItems([{ food: f, grams: f.default_g, kcal: f.kcal_100g * f.default_g / 100,
                      protein: f.protein_100g * f.default_g / 100, assumed: true,
                      assumptionNote: `افترضت ${f.default_g} جم`, alternatives: [], rawSegment: f.name_ar }]);
    };
  });

  const input = document.getElementById('addInput') as HTMLInputElement;
  const preview = document.getElementById('preview')!;
  let debounce: any = null;
  let currentItems: ParsedItem[] = [];
  const updatePreview = () => {
    const text = input.value.trim();
    if (!text) { preview.innerHTML = ''; currentItems = []; return; }
    const { items, unmatched } = parseEntry(text, index, useCounts);
    currentItems = items;
    const totalK = items.reduce((s, i) => s + i.kcal, 0);
    const totalP = items.reduce((s, i) => s + i.protein, 0);
    preview.innerHTML = `<div class="card" style="margin-bottom:8px">
      ${items.map((it, i) => `
        <div class="preview-item">
          <div class="info"><div style="font-weight:700">${esc(it.food.name_ar)}</div>
          <div class="meta" style="color:var(--muted);font-size:13px">${fmt(it.kcal)} سعرة · ${fmt1(it.protein)} جم بروتين</div>
          ${it.assumptionNote ? `<div class="note">${esc(it.assumptionNote)}</div>` : ''}</div>
          <input type="number" inputmode="decimal" value="${it.grams}" data-i="${i}" class="${it.assumed ? 'assumed' : ''}" aria-label="الجرامات">
          <span>جم</span>
          ${it.alternatives.length ? `<button class="iconbtn" data-alt="${i}" aria-label="غيّر الصنف">⇄</button>` : ''}
        </div>`).join('')}
      ${unmatched.map((u) => `<div class="unmatched">مش لاقي: «${esc(u)}» <button class="chip" data-custom="${esc(u)}">ضيفه كصنف جديد</button></div>`).join('')}
      ${items.length ? `<div class="ptotal" style="text-align:center;font-weight:800;padding-top:8px">المجموع: ${fmt(totalK)} سعرة · ${fmt1(totalP)} جم بروتين</div>` : ''}
    </div>`;
    preview.querySelectorAll('input[type="number"]').forEach((inp) => {
      (inp as HTMLInputElement).oninput = () => {
        const i = Number((inp as HTMLElement).dataset.i);
        const g = parseFloat((inp as HTMLInputElement).value) || 0;
        currentItems[i].grams = g;
        currentItems[i].kcal = currentItems[i].food.kcal_100g * g / 100;
        currentItems[i].protein = currentItems[i].food.protein_100g * g / 100;
        currentItems[i].assumed = false;
        const t = preview.querySelector('.ptotal');
        if (t) t.textContent = `المجموع: ${fmt(currentItems.reduce((s, x) => s + x.kcal, 0))} سعرة · ${fmt1(currentItems.reduce((s, x) => s + x.protein, 0))} جم بروتين`;
        const meta = preview.querySelectorAll('.preview-item .meta')[i];
        if (meta) meta.textContent = `${fmt(currentItems[i].kcal)} سعرة · ${fmt1(currentItems[i].protein)} جم بروتين`;
      };
    });
    preview.querySelectorAll('[data-alt]').forEach((b) => {
      (b as HTMLElement).onclick = () => {
        const i = Number((b as HTMLElement).dataset.alt);
        pickAlternative(currentItems[i], (f) => {
          currentItems[i].food = f;
          currentItems[i].kcal = f.kcal_100g * currentItems[i].grams / 100;
          currentItems[i].protein = f.protein_100g * currentItems[i].grams / 100;
          updatePreview();
        });
      };
    });
    preview.querySelectorAll('[data-custom]').forEach((b) => {
      (b as HTMLElement).onclick = () => customFoodSheet((b as HTMLElement).dataset.custom!);
    });
  };
  input.oninput = () => { clearTimeout(debounce); debounce = setTimeout(updatePreview, 350); };
  const doAdd = async () => {
    if (!currentItems.length) { updatePreview(); if (!currentItems.length) { toast('اكتب أكلة الأول أو اختار من البحث'); return; } }
    await confirmItems(currentItems);
    input.value = ''; preview.innerHTML = ''; currentItems = [];
  };
  (document.getElementById('addBtn') as HTMLButtonElement).onclick = doAdd;
  input.onkeydown = (e) => { if (e.key === 'Enter') doAdd(); };
  (document.getElementById('searchBtn') as HTMLButtonElement).onclick = () => searchSheet();
}

async function confirmItems(items: ParsedItem[]) {
  const now = Date.now();
  await store.addLogBatch(items.map((it) => ({
    day: currentDay, ts: now, food_id: it.food.id, label: it.food.name_ar,
    grams: it.grams, kcal: it.kcal, protein: it.protein,
    kcal_100g: it.food.kcal_100g, protein_100g: it.food.protein_100g,
    assumed: it.assumed ? 1 : 0, raw_text: it.rawSegment,
  })));
  await store.bumpUseBatch(items.map((it) => it.food.id));
  for (const it of items) useCounts[it.food.id] = (useCounts[it.food.id] ?? 0) + 1;
  logCache.invalidate();
  toast(items.length > 1 ? `اتسجل ${items.length} أصناف ✅` : 'اتسجل الصنف ✅');
  if (currentDay === dayKey(new Date(), settings.dayRolloverHour)) {
    reminder.cancelTodayReminder(settings).catch(() => {});
  }
  render();
}

function sheet(html: string): HTMLElement {
  document.querySelector('.sheet-backdrop')?.remove();
  const bd = document.createElement('div');
  bd.className = 'sheet-backdrop';
  bd.innerHTML = `<div class="sheet">${html}</div>`;
  bd.onclick = (e) => { if (e.target === bd) bd.remove(); };
  document.body.appendChild(bd);
  return bd.querySelector('.sheet')!;
}
const closeSheet = () => document.querySelector('.sheet-backdrop')?.remove();

function editEntrySheet(entry: LogEntry) {
  const el = sheet(`
    <h2>${esc(entry.label)}</h2>
    <div class="form">
      <label>الجرامات <input type="number" inputmode="decimal" id="eGrams" value="${entry.grams}"></label>
      <div id="eNums" style="font-weight:800;text-align:center"></div>
    </div>
    <div class="row-btns">
      <button class="btn" id="eSave">حفظ</button>
      <button class="btn danger" id="eDelete">حذف</button>
      <button class="btn secondary" id="eCancel">إلغاء</button>
    </div>`);
  const gramsInput = el.querySelector('#eGrams') as HTMLInputElement;
  const nums = el.querySelector('#eNums') as HTMLElement;
  const update = () => {
    const g = parseFloat(gramsInput.value) || 0;
    nums.textContent = `${fmt(entry.kcal_100g * g / 100)} سعرة · ${fmt1(entry.protein_100g * g / 100)} جم بروتين`;
  };
  gramsInput.oninput = update; update();
  (el.querySelector('#eSave') as HTMLButtonElement).onclick = async () => {
    const g = parseFloat(gramsInput.value) || 0;
    if (g <= 0) { toast('الجرامات لازم تكون أكبر من صفر'); return; }
    await store.updateLog({ ...entry, grams: g, kcal: entry.kcal_100g * g / 100,
                            protein: entry.protein_100g * g / 100, assumed: 0 });
    logCache.invalidate();
    closeSheet(); render();
  };
  (el.querySelector('#eDelete') as HTMLButtonElement).onclick = async () => {
    await store.deleteLog(entry.id);
    logCache.invalidate();
    closeSheet();
    toast('اتحذف', 'تراجع', async () => {
      await store.addLog({ day: entry.day, ts: entry.ts, food_id: entry.food_id, label: entry.label,
        grams: entry.grams, kcal: entry.kcal, protein: entry.protein, kcal_100g: entry.kcal_100g,
        protein_100g: entry.protein_100g, assumed: entry.assumed, raw_text: entry.raw_text });
      logCache.invalidate();
      render();
    });
    render();
  };
  (el.querySelector('#eCancel') as HTMLButtonElement).onclick = closeSheet;
}

function pickAlternative(item: ParsedItem, onPick: (f: Food) => void) {
  const el = sheet(`<h2>اختار الصنف الصح</h2>
    ${[item.food, ...item.alternatives].map((f) => `
      <div class="search-result" data-id="${f.id}">
        <div style="flex:1"><div style="font-weight:700">${esc(f.name_ar)}</div>
        <div style="color:var(--muted);font-size:13px">${esc(f.category)}</div></div>
        <div style="font-weight:700">${fmt(f.kcal_100g)} سعرة/100جم</div>
      </div>`).join('')}`);
  el.querySelectorAll('.search-result').forEach((r) => {
    (r as HTMLElement).onclick = () => {
      const f = index.byFoodId(Number((r as HTMLElement).dataset.id))!;
      closeSheet(); onPick(f);
    };
  });
}

function searchSheet() {
  const el = sheet(`
    <h2>بحث في الأصناف</h2>
    <div class="form"><input type="text" id="sInput" placeholder="ابحث بالاسم… زي: تومية، بلوبيف، عيش بلدي"></div>
    <div class="chips">${CATEGORIES.map((c) => `<button class="chip" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}</div>
    <div id="sResults"></div>`);
  const input = el.querySelector('#sInput') as HTMLInputElement;
  const results = el.querySelector('#sResults') as HTMLElement;
  const showFoods = (foods: Food[]) => {
    results.innerHTML = foods.length ? foods.map((f) => `
      <div class="search-result" data-id="${f.id}">
        <div style="flex:1"><div style="font-weight:700">${esc(f.name_ar)}</div>
        <div style="color:var(--muted);font-size:13px">${esc(f.category)} · الحصة ${fmt(f.default_g)} جم</div></div>
        <div style="font-weight:700;text-align:left">${fmt(f.kcal_100g)} سعرة<small style="display:block;color:var(--protein)">${fmt1(f.protein_100g)} بروتين</small></div>
      </div>`).join('') : '<div class="empty">مفيش نتائج</div>';
    results.querySelectorAll('.search-result').forEach((r) => {
      (r as HTMLElement).onclick = () => {
        const f = index.byFoodId(Number((r as HTMLElement).dataset.id))!;
        closeSheet();
        confirmItems([{ food: f, grams: f.default_g, kcal: f.kcal_100g * f.default_g / 100,
                        protein: f.protein_100g * f.default_g / 100, assumed: true,
                        assumptionNote: `افترضت ${f.default_g} جم`, alternatives: [], rawSegment: f.name_ar }]);
      };
    });
  };
  let debounce: any = null;
  input.oninput = () => {
    clearTimeout(debounce);
    debounce = setTimeout(() => showFoods(index.search(input.value, 30, useCounts)), 200);
  };
  el.querySelectorAll('[data-cat]').forEach((c) => {
    (c as HTMLElement).onclick = () => {
      const cat = (c as HTMLElement).dataset.cat!;
      showFoods(index.all().filter((f) => f.category === cat).slice(0, 60));
    };
  });
  setTimeout(() => input.focus(), 100);
}

function customFoodSheet(prefillName = '') {
  const el = sheet(`
    <h2>صنف جديد</h2>
    <div class="form">
      <label>الاسم <input type="text" id="cName" value="${esc(prefillName)}"></label>
      <label>سعرات لكل 100 جم <input type="number" inputmode="decimal" id="cKcal"></label>
      <label>بروتين لكل 100 جم <input type="number" inputmode="decimal" id="cProtein"></label>
      <label>وزن الحصة الافتراضي (جم) <input type="number" inputmode="decimal" id="cDefault" value="100"></label>
      <label>التصنيف <select id="cCat">${CATEGORIES.map((c) => `<option>${esc(c)}</option>`).join('')}</select></label>
      <label>أسماء بديلة (افصل بفاصلة) <input type="text" id="cAliases"></label>
    </div>
    <div class="row-btns">
      <button class="btn" id="cSave">حفظ الصنف</button>
      <button class="btn secondary" id="cCancel">إلغاء</button>
    </div>`);
  (el.querySelector('#cSave') as HTMLButtonElement).onclick = async () => {
    const name = (el.querySelector('#cName') as HTMLInputElement).value.trim();
    const kcal = parseFloat((el.querySelector('#cKcal') as HTMLInputElement).value);
    const protein = parseFloat((el.querySelector('#cProtein') as HTMLInputElement).value) || 0;
    const def = parseFloat((el.querySelector('#cDefault') as HTMLInputElement).value) || 100;
    const cat = (el.querySelector('#cCat') as HTMLSelectElement).value;
    const aliases = (el.querySelector('#cAliases') as HTMLInputElement).value.split(/[،,]/).map((s) => s.trim()).filter(Boolean);
    if (!name || !(kcal >= 0)) { toast('اكتب الاسم والسعرات على الأقل'); return; }
    await store.saveUserFood(makeUserFood(name, kcal, protein, def, cat, aliases));
    await refreshIndex();
    closeSheet();
    toast('اتحفظ الصنف ✅');
    render();
  };
  (el.querySelector('#cCancel') as HTMLButtonElement).onclick = closeSheet;
}

async function renderWeek(seq: number) {
  const today = dayKey(new Date(), settings.dayRolloverHour);
  const start = addDays(weekStartOf(today, settings.weekStart), weekOffset * 7);
  const entries = await fetchWeek(start);
  if (seq !== renderSeq) return; // superseded by a newer render
  prefetchWeek(addDays(start, -7));
  prefetchWeek(addDays(start, 7));
  const s = summarizeWeek(entries, start, settings.kcalGoal, settings.includeEmptyDays);
  const maxKcal = Math.max(settings.kcalGoal, ...s.days.map((d) => d.kcal), 1);
  const bars = s.days.map((d) => {
    const h = Math.round((d.kcal / maxKcal) * 110);
    const goalY = 120 - Math.round((settings.kcalGoal / maxKcal) * 110);
    return `<g>
      <rect x="0" y="${120 - h}" width="34" height="${h}" rx="6" fill="${d.kcal > settings.kcalGoal ? 'var(--danger)' : 'var(--accent)'}" opacity="${d.count ? 1 : 0.25}"/>
      <line x1="-4" x2="38" y1="${goalY}" y2="${goalY}" stroke="var(--kcal)" stroke-width="2" stroke-dasharray="4 3"/>
      <text x="17" y="138" text-anchor="middle" font-size="11" fill="var(--muted)" font-family="Cairo">${dayNameAr(d.day).slice(0, 4)}</text>
    </g>`;
  });
  app.innerHTML = `
    <header class="top"><h1>الأسبوع</h1>
      <div class="daynav">
        <button id="nextWeek" aria-label="الأسبوع اللي بعده">›</button>
        <div class="daylabel">${fmt(+start.split('-')[2])}/${fmt(+start.split('-')[1])} – ${fmt(+addDays(start, 6).split('-')[2])}/${fmt(+addDays(start, 6).split('-')[1])}</div>
        <button id="prevWeek" aria-label="الأسبوع اللي قبله">‹</button>
      </div>
    </header>
    <div class="card">
      <div class="stats-grid">
        <div class="stat"><div class="v">${fmt(s.avgKcal)}</div><div class="k">متوسط سعرات/يوم</div></div>
        <div class="stat"><div class="v">${fmt(s.avgProtein)}</div><div class="k">متوسط بروتين/يوم</div></div>
        <div class="stat"><div class="v">${fmt(s.loggedDays)}/7</div><div class="k">أيام متسجلة</div></div>
        <div class="stat"><div class="v">${fmt(s.daysInGoal)}</div><div class="k">أيام جوه الهدف</div></div>
      </div>
      <svg viewBox="0 0 322 145" style="width:100%;margin-top:14px" dir="ltr">
        ${bars.map((b, i) => `<g transform="translate(${8 + i * 45},0)">${b}</g>`).join('')}
      </svg>
      <div style="color:var(--muted);font-size:13px;text-align:center">المتوسط محسوب على الأيام المتسجلة بس${settings.includeEmptyDays ? ' (شامل الأيام الفاضية)' : ''} · الخط المتقطع = هدفك ${fmt(settings.kcalGoal)}</div>
    </div>
    <div class="card">
      <table class="week">
        <tr><th>اليوم</th><th>سعرات</th><th>بروتين</th><th></th></tr>
        ${s.days.map((d) => `<tr>
          <td class="day">${dayNameAr(d.day)} ${fmt(+d.day.split('-')[2])}/${fmt(+d.day.split('-')[1])}</td>
          <td>${d.count ? fmt(d.kcal) : '—'}</td>
          <td>${d.count ? fmt(d.protein) : '—'}</td>
          <td>${d.count ? (d.kcal <= settings.kcalGoal ? '<span class="under">✓</span>' : '<span class="over">فوق</span>') : ''}</td>
        </tr>`).join('')}
        <tr><td class="day">المجموع</td><td><b>${fmt(s.totalKcal)}</b></td><td><b>${fmt(s.totalProtein)}</b></td><td></td></tr>
      </table>
    </div>`;
  const goWeek = (delta: number) => {
    weekOffset += delta;
    const s = addDays(weekStartOf(dayKey(new Date(), settings.dayRolloverHour), settings.weekStart), weekOffset * 7);
    const lbl = app.querySelector('.daylabel');
    if (lbl) lbl.textContent = `${fmt(+s.split('-')[2])}/${fmt(+s.split('-')[1])} – ${fmt(+addDays(s, 6).split('-')[2])}/${fmt(+addDays(s, 6).split('-')[1])}`;
    render();
  };
  (document.getElementById('prevWeek') as HTMLButtonElement).onclick = () => goWeek(-1);
  (document.getElementById('nextWeek') as HTMLButtonElement).onclick = () => goWeek(1);
}

async function renderSettings(seq: number) {
  // Render immediately; permission state fills in async. Previously this
  // awaited the notifications plugin before any HTML existed, so a slow or
  // failing plugin call left the settings screen dead with no feedback.
  app.innerHTML = `
    <header class="top"><h1>الإعدادات</h1></header>
    <div class="card">
      <div class="setting-row"><label>هدف السعرات اليومي</label>
        <input type="number" id="sKcalGoal" value="${settings.kcalGoal}" inputmode="numeric"></div>
      <div class="setting-row"><label>هدف البروتين اليومي (جم)</label>
        <input type="number" id="sProteinGoal" value="${settings.proteinGoal}" inputmode="numeric"></div>
      <div class="setting-row"><label>المظهر</label>
        <select id="sTheme">
          <option value="system" ${settings.theme === 'system' ? 'selected' : ''}>تلقائي</option>
          <option value="light" ${settings.theme === 'light' ? 'selected' : ''}>فاتح</option>
          <option value="dark" ${settings.theme === 'dark' ? 'selected' : ''}>داكن</option>
        </select></div>
      <div class="setting-row"><label>شكل الأرقام</label>
        <select id="sDigits">
          <option value="western" ${settings.digits === 'western' ? 'selected' : ''}>123</option>
          <option value="arabic" ${settings.digits === 'arabic' ? 'selected' : ''}>١٢٣</option>
        </select></div>
      <div class="setting-row"><label>بداية الأسبوع</label>
        <select id="sWeekStart">
          <option value="6" ${settings.weekStart === 6 ? 'selected' : ''}>السبت</option>
          <option value="0" ${settings.weekStart === 0 ? 'selected' : ''}>الأحد</option>
          <option value="1" ${settings.weekStart === 1 ? 'selected' : ''}>الاثنين</option>
        </select></div>
      <div class="setting-row"><label>بداية اليوم الجديد<br><span class="hint">لو بتاكل بعد نص الليل، خليها 4 الفجر</span></label>
        <select id="sRollover">
          ${[0, 2, 4].map((h) => `<option value="${h}" ${settings.dayRolloverHour === h ? 'selected' : ''}>${h === 0 ? 'نص الليل' : h + ' الفجر'}</option>`).join('')}
        </select></div>
      <div class="setting-row"><label>حساب الأيام الفاضية في متوسط الأسبوع</label>
        <span class="switch"><input type="checkbox" id="sIncludeEmpty" ${settings.includeEmptyDays ? 'checked' : ''}><span class="track"></span></span></div>
    </div>
    <h2 class="section">تذكير آخر اليوم</h2>
    <div class="card">
      <div class="setting-row"><label>التذكير شغال<br><span class="hint" id="permHint">…</span></label>
        <span class="switch"><input type="checkbox" id="sReminderOn" ${settings.reminderOn ? 'checked' : ''}><span class="track"></span></span></div>
      <div class="setting-row"><label>وقت التذكير</label>
        <input type="time" id="sReminderTime" value="${settings.reminderTime}"></div>
      <div class="row-btns"><button class="btn secondary" id="sTestNotif">ابعت إشعار تجريبي</button></div>
    </div>
    <h2 class="section">البيانات</h2>
    <div class="card">
      <div class="row-btns" style="margin-top:0">
        <button class="btn" id="sExport">تصدير نسخة احتياطية</button>
        <button class="btn secondary" id="sImport">استيراد</button>
      </div>
      <input type="file" id="sImportFile" accept="application/json,.json" style="display:none">
      <div class="row-btns">
        <button class="btn secondary" id="sCustomFood">➕ إضافة صنف جديد</button>
        <button class="btn danger" id="sClear">مسح كل البيانات</button>
      </div>
    </div>
    <div class="card" style="color:var(--muted);font-size:14px;line-height:1.9">
      <b style="color:var(--text)">عن التطبيق</b><br>
      سعراتي v1.1.0 · قاعدة البيانات: ${fmt(index.size)} صنف · بيشتغل أوفلاين بالكامل، بياناتك على موبايلك بس.
    </div>`;

  const updatePermHint = () => {
    reminder.permissionState().then((perm) => {
      if (seq !== renderSeq) return;
      const hint = document.getElementById('permHint');
      if (hint) hint.textContent =
        perm === 'granted' ? 'الإشعارات مسموحة ✅'
        : perm === 'denied' ? 'الإشعارات محظورة من إعدادات الموبايل ⚠️'
        : 'هيطلب إذن الإشعارات لما تشغّل التذكير';
    }).catch(() => {});
  };
  updatePermHint();

  // v1.0.1: reminder permission/scheduling is touched ONLY when a reminder
  // setting actually changes. Previously every settings change requested
  // notification permission and rescheduled, which (exact-alarm default)
  // opened the system "Alarms & reminders" screen and made settings unusable.
  let prevReminderOn = settings.reminderOn;
  let prevReminderTime = settings.reminderTime;
  let saveToastTimer: any = null;
  const save = async () => {
    const kcalVal = parseInt((document.getElementById('sKcalGoal') as HTMLInputElement).value);
    if (kcalVal > 0) settings.kcalGoal = kcalVal;
    const proteinVal = parseInt((document.getElementById('sProteinGoal') as HTMLInputElement).value);
    if (proteinVal > 0) settings.proteinGoal = proteinVal;
    settings.theme = (document.getElementById('sTheme') as HTMLSelectElement).value as Settings['theme'];
    settings.digits = (document.getElementById('sDigits') as HTMLSelectElement).value as Settings['digits'];
    settings.weekStart = parseInt((document.getElementById('sWeekStart') as HTMLSelectElement).value);
    settings.dayRolloverHour = parseInt((document.getElementById('sRollover') as HTMLSelectElement).value);
    settings.includeEmptyDays = (document.getElementById('sIncludeEmpty') as HTMLInputElement).checked;
    settings.reminderOn = (document.getElementById('sReminderOn') as HTMLInputElement).checked;
    settings.reminderTime = (document.getElementById('sReminderTime') as HTMLInputElement).value || '21:30';
    const reminderChanged = settings.reminderOn !== prevReminderOn || settings.reminderTime !== prevReminderTime;
    const turnedOn = settings.reminderOn && !prevReminderOn;
    prevReminderOn = settings.reminderOn;
    prevReminderTime = settings.reminderTime;
    try {
      await store.saveSettings(settings);
    } catch (e) {
      console.error('saveSettings failed', e);
      toast('معرفتش أحفظ الإعدادات، جرّب تاني');
      return;
    }
    applyTheme();
    clearTimeout(saveToastTimer);
    saveToastTimer = setTimeout(() => toast('اتحفظت ✅'), 700);
    if (reminderChanged) {
      if (turnedOn) {
        const ok = await reminder.requestPermission().catch(() => false);
        if (!ok && Capacitor.isNativePlatform()) toast('اسمح بالإشعارات عشان التذكير يشتغل');
      }
      const todayEntries = await fetchDay(dayKey(new Date(), settings.dayRolloverHour)).catch(() => []);
      reminder.scheduleReminder(settings, todayEntries.length > 0).catch(() => {});
      updatePermHint();
    }
  };
  app.querySelectorAll('input, select').forEach((el) => {
    if ((el as HTMLElement).id === 'sImportFile') return;
    (el as HTMLElement).addEventListener('change', save);
  });
  // Goal fields also save while typing (debounced) so leaving the screen
  // without blurring the field can't lose the change.
  let inputDebounce: any = null;
  for (const id of ['sKcalGoal', 'sProteinGoal']) {
    document.getElementById(id)?.addEventListener('input', () => {
      clearTimeout(inputDebounce);
      inputDebounce = setTimeout(save, 600);
    });
  }
  (document.getElementById('sTestNotif') as HTMLButtonElement).onclick = async () => {
    // v1.1.0: explicit permission flow + surfaced errors. Previously a plugin
    // rejection escaped unhandled (no toast, no notification) and a denied
    // permission only got a vague message.
    if (!Capacitor.isNativePlatform()) { toast('الإشعارات شغالة في تطبيق الموبايل بس'); return; }
    try {
      let perm = await reminder.permissionState();
      if (perm !== 'granted') {
        const ok = await reminder.requestPermission().catch(() => false);
        perm = ok ? 'granted' : await reminder.permissionState();
      }
      updatePermHint();
      if (perm !== 'granted') {
        toast('الإشعارات محظورة ⚠️ فعّلها من: إعدادات الموبايل ← التطبيقات ← سعراتي ← الإشعارات');
        return;
      }
      if ((await reminder.channelImportance()) === 0) {
        toast('قناة «تذكير التسجيل» مقفولة ⚠️ فعّلها من: إعدادات الموبايل ← التطبيقات ← سعراتي ← الإشعارات');
        return;
      }
      await reminder.sendTestNotification();
      toast('الإشعار التجريبي هيوصل بعد 3 ثواني 🔔');
    } catch (e) {
      console.error('test notification failed', e);
      toast('معرفتش أبعت الإشعار التجريبي ⚠️ جرّب تاني، ولو استمرت راجع إعدادات إشعارات سعراتي');
    }
  };
  (document.getElementById('sExport') as HTMLButtonElement).onclick = async () => {
    const data = await store.exportAll();
    await shareBackup(buildBackup(data));
  };
  const fileInput = document.getElementById('sImportFile') as HTMLInputElement;
  (document.getElementById('sImport') as HTMLButtonElement).onclick = () => fileInput.click();
  fileInput.onchange = async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    try {
      const backup = parseBackup(await file.text());
      const el = sheet(`
        <h2>استيراد نسخة احتياطية</h2>
        <p>النسخة فيها <b>${fmt(backup.log_entries.length)}</b> إدخال و <b>${fmt(backup.user_foods.length)}</b> صنف مخصص.</p>
        <div class="row-btns">
          <button class="btn" id="impMerge">دمج مع الحالي</button>
          <button class="btn danger" id="impReplace">استبدال الكل</button>
        </div>
        <div class="row-btns"><button class="btn secondary" id="impCancel">إلغاء</button></div>`);
      const doImport = async (mode: 'merge' | 'replace') => {
        if (mode === 'replace') {
          const snapshot = buildBackup(await store.exportAll());
          await shareBackup(snapshot).catch(() => {});
        }
        await store.importAll({ settings: backup.settings, log: backup.log_entries,
                                userFoods: backup.user_foods, useCounts: backup.use_counts ?? {} }, mode);
        settings = await store.getSettings();
        logCache.invalidate();
        await refreshIndex();
        closeSheet();
        toast('تم الاستيراد ✅');
        render();
      };
      (el.querySelector('#impMerge') as HTMLButtonElement).onclick = () => doImport('merge');
      (el.querySelector('#impReplace') as HTMLButtonElement).onclick = () => doImport('replace');
      (el.querySelector('#impCancel') as HTMLButtonElement).onclick = closeSheet;
    } catch (e: any) {
      toast(e?.message ?? 'الملف مش صالح');
    }
    fileInput.value = '';
  };
  (document.getElementById('sCustomFood') as HTMLButtonElement).onclick = () => customFoodSheet();
  (document.getElementById('sClear') as HTMLButtonElement).onclick = () => {
    const el = sheet(`
      <h2>مسح كل البيانات؟</h2>
      <p>هيتمسح سجل الأكل والأصناف المخصصة والإعدادات. لو معاك نسخة احتياطية تقدر ترجعها.</p>
      <div class="row-btns">
        <button class="btn danger" id="clearYes">أيوه، امسح الكل</button>
        <button class="btn secondary" id="clearNo">لأ، خليها</button>
      </div>`);
    (el.querySelector('#clearYes') as HTMLButtonElement).onclick = async () => {
      await store.clearAll();
      settings = await store.getSettings();
      logCache.invalidate();
      await refreshIndex();
      closeSheet();
      toast('اتمسحت البيانات');
      view = 'today';
      render();
    };
    (el.querySelector('#clearNo') as HTMLButtonElement).onclick = closeSheet;
  };
}

async function init() {
  store = await getStore();
  settings = await store.getSettings();
  await refreshIndex();
  currentDay = dayKey(new Date(), settings.dayRolloverHour);
  applyTheme();
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applyTheme());
  await render();
  // reminder: re-arm on open (no-op if permission not granted; never prompts)
  const todayEntries = await fetchDay(currentDay).catch(() => []);
  reminder.scheduleReminder(settings, todayEntries.length > 0).catch(() => {});
  if (Capacitor.isNativePlatform()) {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    LocalNotifications.addListener('localNotificationActionPerformed', () => {
      view = 'today';
      currentDay = dayKey(new Date(), settings.dayRolloverHour);
      render().then(() => document.getElementById('addInput')?.focus());
    });
    const { App } = await import('@capacitor/app');
    App.addListener('backButton', () => {
      if (document.querySelector('.sheet-backdrop')) closeSheet();
      else if (view !== 'today') { view = 'today'; render(); }
      else App.exitApp();
    });
  }
}

init().catch((e) => {
  app.innerHTML = `<div class="empty">حصلت مشكلة في تشغيل التطبيق 😕<br>${esc(String(e))}</div>`;
});
