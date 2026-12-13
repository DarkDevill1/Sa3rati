import { describe, it, expect } from 'vitest';
import seedFoods from '../app/src/foods_seed.json';
import previousIds from '../data/food_id_map_v1_0_1.json';
import type { Food } from '../app/src/types';

const foods = seedFoods as Food[];
const oldIds = previousIds as Record<string, number>;

describe('v1.1 database expansion / upgrade safety', () => {
  it('ships the expanded offline database', () => {
    expect(foods.length).toBeGreaterThanOrEqual(15000);
    expect(foods.length).toBeLessThanOrEqual(30000);
    expect(foods.reduce((sum, f) => sum + f.aliases.length, 0)).toBeGreaterThanOrEqual(40000);
  });

  it('preserves every v1.0.1 food id (use-count history stays attached)', () => {
    const byNorm = new Map(foods.map((f) => [f.name_norm, f.id]));
    const changed = Object.entries(oldIds).filter(([norm, id]) => byNorm.get(norm) !== id);
    expect(changed).toEqual([]);
  });

  it('has unique positive seed ids (user foods use negative ids)', () => {
    const ids = foods.map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(Math.min(...ids)).toBeGreaterThan(0);
  });
});
