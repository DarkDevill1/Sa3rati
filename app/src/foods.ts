import { normalizeArabic, stripAl, tokensOf } from './normalize';
import type { Food } from './types';

interface Indexed {
  food: Food;
  keys: string[];      // normalised name + aliases
  keysNoAl: string[];  // same with leading ال stripped
  tokenSet: Set<string>;
}

export class FoodIndex {
  private items: Indexed[] = [];
  private byId = new Map<number, Food>();
  private tokenToItems = new Map<string, number[]>();
  private tokenVocab: string[] = [];

  constructor(foods: Food[]) {
    this.setFoods(foods);
  }

  setFoods(foods: Food[]) {
    this.tokenToItems.clear();
    this.items = foods.map((food, idx) => {
      const keys = new Set<string>([food.name_norm, ...food.aliases_norm]);
      const keysNoAl = new Set<string>();
      const tokenSet = new Set<string>();
      for (const k of keys) {
        keysNoAl.add(stripAl(k));
        for (const t of tokensOf(k)) tokenSet.add(t);
        for (const t of tokensOf(stripAl(k))) tokenSet.add(t);
      }
      for (const t of tokenSet) {
        const arr = this.tokenToItems.get(t);
        if (arr) arr.push(idx); else this.tokenToItems.set(t, [idx]);
      }
      return { food, keys: [...keys], keysNoAl: [...keysNoAl], tokenSet };
    });
    // Sorted vocabulary lets prefix candidate lookup use binary search instead
    // of scanning every token on every keystroke as the database grows.
    this.tokenVocab = [...this.tokenToItems.keys()].sort();
    this.byId = new Map(foods.map((f) => [f.id, f]));
  }

  get size() { return this.items.length; }
  byFoodId(id: number): Food | undefined { return this.byId.get(id); }
  all(): Food[] { return this.items.map((i) => i.food); }

  search(query: string, limit = 20, useCounts: Record<number, number> = {}): Food[] {
    const q = normalizeArabic(query);
    if (!q) return [];
    const qNoAl = stripAl(q);
    const qTokens = tokensOf(qNoAl);

    // candidate generation via inverted token index (+ prefix scan of token vocab)
    const candidates = new Set<number>();
    const addToken = (tok: string) => {
      const idxs = this.tokenToItems.get(tok);
      if (idxs) for (const i of idxs) candidates.add(i);
    };
    for (const t of qTokens) {
      addToken(t);
      if (t.length >= 2) {
        // Tokens that are a prefix of the query token (e.g. query فراخمشوي).
        for (let len = 2; len < t.length; len++) addToken(t.slice(0, len));
        // Tokens beginning with the query token, via binary-searched range.
        let lo = 0, hi = this.tokenVocab.length;
        while (lo < hi) {
          const mid = (lo + hi) >> 1;
          if (this.tokenVocab[mid] < t) lo = mid + 1; else hi = mid;
        }
        for (let i = lo; i < this.tokenVocab.length && this.tokenVocab[i].startsWith(t); i++) {
          addToken(this.tokenVocab[i]);
        }
      }
    }
    // substring fallback if nothing found (e.g. partial word inside a token)
    const pool = candidates.size > 0 ? [...candidates] : this.items.map((_, i) => i);

    const scored: { food: Food; score: number }[] = [];
    for (const idx of pool) {
      const item = this.items[idx];
      let best = -1;
      for (let i = 0; i < item.keys.length; i++) {
        const key = item.keys[i];
        if (key === q) { best = 1000; break; }
        if (key.startsWith(q)) best = Math.max(best, 800 - Math.min(100, key.length - q.length));
        else if (key.includes(q)) best = Math.max(best, 500 - Math.min(100, key.length - q.length));
      }
      if (best < 1000) {
        for (const key of item.keysNoAl) {
          if (key === qNoAl) { best = 1000; break; }
          if (key.startsWith(qNoAl)) best = Math.max(best, 800 - Math.min(100, key.length - qNoAl.length));
          else if (key.includes(qNoAl)) best = Math.max(best, 500 - Math.min(100, key.length - qNoAl.length));
        }
      }
      if (best < 0 && qTokens.length > 0) {
        let present = 0;
        for (const t of qTokens) {
          if (item.tokenSet.has(t)) present++;
          else {
            for (const ft of item.tokenSet) {
              if (ft.startsWith(t) || t.startsWith(ft)) { present += 0.7; break; }
            }
          }
        }
        if (present >= qTokens.length) best = 650;
        else if (present >= qTokens.length - 0.5 && qTokens.length > 1) best = 420;
      }
      if (best < 0) continue;
      const useBoost = Math.min(60, (useCounts[item.food.id] ?? 0) * 6);
      const lenPenalty = Math.min(40, item.food.name_norm.length);
      scored.push({ food: item.food, score: best + useBoost - lenPenalty + item.food.confidence * 2 });
    }
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, limit).map((s) => s.food);
  }
}
