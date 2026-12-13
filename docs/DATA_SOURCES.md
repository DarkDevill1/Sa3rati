# Food Database — Sources & Honesty Notes

**17,100 foods, 72,372 aliases** (v1.1.0, 2026-12-13), shipped offline in the APK
(`assets/foods.sqlite`, ~14.7 MB, plus the same data as a bundled seed). Every row
carries `source` and `confidence` (1–4); nothing is presented as more certain than
it is. v1.0.1 had 4,067 foods / 13,325 aliases; all 4,067 original food IDs are
preserved so usage history stays attached after updating.

## Source breakdown (v1.1.0)

| source | rows | meaning |
|---|---|---|
| `USDA` | 6,109 | USDA FoodData Central SR Legacy reference values (891 pre-existing + newly translated/imported + merged) |
| `estimate` | 4,449 | Reasoned estimate — generic packaged/fast-food/street items, branded variants without a verified label |
| `recipe` | 3,917 | Computed from typical recipe composition (Egyptian/Arab dishes) |
| `OFF` | 1,452 | Open Food Facts Egypt packaged products (crowd-sourced label data, filtered — see below) |
| `reference` | 1,165 | Standard nutrition-reference values (common tables) |
| `label` | 8 | Brand label values verified earlier (e.g. Indomie, Oreo, Nutella, Coca-Cola, Red Bull) |

Confidence: 3 = 7,081 rows, 2 = 6,199, 1 = 3,817, 4 = 3.
Low-confidence rows are listed in `data/low_confidence_review.csv` for review/correction.

Category counts: منتجات معبأة 2,167 · حلويات 1,857 · وجبات سريعة وشارع 1,512 ·
لحوم حمراء 1,462 · مشروبات 1,146 · ألبان وأجبان 986 · دواجن 985 · خضروات 923 ·
أسماك ومأكولات بحرية 851 · أرز ومكرونة وحبوب 826 · أطباق مصرية رئيسية 755 ·
شوربة وسلطات وتسبيكات 682 · خبز ومخبوزات 581 · بقوليات 537 · فاكهة 511 ·
مكملات ورياضة 503 · مكسرات وبذور 323 · زيوت ودهون 275 · بيض 121 · أخرى 97.

## How the v1.1.0 expansion was built

- **Generated Egyptian/Arab + packaged + fast-food chunks (6,789 rows):** Egyptian
  dishes and variants (بالسمنة/بالزيت, مقلي/مشوي/في الفرن), حلواني sweets, drinks,
  Egypt fast-food/restaurant items, and branded packaged products sold in Egypt
  (Juhayna, Domty, Lamar, Almarai, Chipsy/Tiger, Edita lines, Indomie flavours,
  Americana/Koki, canned tuna/foul, juices/sodas/energy drinks, whey/protein bars).
  Where a brand's label value could not be verified, the row is a rounded generic
  estimate with `source=estimate, confidence=1` — never fake-precise label numbers.
- **USDA SR Legacy (4,832 rows kept of 6,880 candidates):** the full SR Legacy set
  (7,793 foods, all with kcal+protein) minus baby foods, American Indian/Alaska
  Native foods, pork, and alcohol. English descriptions were translated to Arabic
  names with Egyptian-colloquial aliases; bureaucratic qualifiers (USDA grade,
  retail/composite wording) were dropped and micro-variants merged, so e.g. 954
  beef rows became 377 distinct Arabic foods. Nutrition values are copied exactly
  from USDA. USDA FoodData Central is public domain.
- **Open Food Facts Egypt (1,470 rows kept, 1,452 net new):** bulk export
  `en.openfoodfacts.org.products.csv.gz` (2026-12-12). Ceiling numbers: 4,961,472
  products total; 4,886 tagged as sold in Egypt; 3,987 named; 2,249 with both
  kcal and protein per 100 g; 2,201 plausible + named. Rows were then dropped for
  implausible-for-type values (per-serving numbers entered as per-100 g),
  macro-inconsistency, generic junk names, and duplicates; names were translated
  to Arabic with brand transliteration. `confidence` is 2–3 by completeness
  (crowd-sourced labels are never marked verified).
  **Attribution: product data © Open Food Facts contributors, licensed under the
  Open Database License (ODbL) — https://openfoodfacts.org — this database is a
  derivative of that data for the OFF-sourced rows.**
- Merged and de-duplicated by normalized Arabic name (112 duplicates merged,
  aliases combined). Anchor foods matching Ahmed's own working values are kept
  first (fuul 110/7.5, grilled chicken breast 165/31, baladi bread 264/8.4,
  بلوبيف 250/27.1, تومية 625/0.5, thigh with skin 225/25, pasta with sauce
  180/5.5, حجازية 400/5, Indomie 75 g ≈ 350).
- Validation (`tools/validate_db.py`): **0 errors**, 15 warnings (rich
  stuffed/rice dishes whose density exceeds the generic cooked-rice threshold,
  plus a parboiled-rice heuristic — plausible, kept). Checks: kcal/protein
  plausibility, protein×4 ≤ kcal×1.05, default grams range, duplicate
  exact/normalized names, unique positive IDs, fixed categories/sources,
  confidence range, alias normalization consistency, golden anchor values.

## Why not 90,000?

Ahmed asked for 90,000 items so he never hits a missing food. The honest ceiling
of quality data is far lower: Egypt's documented packaged products are ~4.9k in
Open Food Facts (2.2k usable), and the complete USDA general-foods reference set
is ~7.8k. Reaching 90k would mean importing tens of thousands of foreign
(mostly US/EU) branded products with English names that are not sold in Egypt —
that would bury Egyptian foods in search results and degrade the parser. Ahmed
chose "largest count with real quality" instead; 17,100 is that number for now.
The practical fix for a missing food remains: add it once as a custom food in
the app (negative ID, survives updates), or ask for it to be added in an update.

## Caveats (read before trusting a number)

- Egyptian dish variants (بيتي / خفيفة / بالسمنة …) are multiplier-based estimates
  off a base recipe, not lab measurements. Treat as ±10–15%.
- Branded packaged/fast-food values are mostly rounded generic estimates
  (`confidence=1`) unless marked `OFF`/`label`; brand names aid search, they are
  not label claims.
- OFF values are crowd-sourced from package labels and can contain entry errors
  despite filtering; `confidence=2` rows especially.
- Cooked meat variants were derived from raw reference values with
  water-loss/fat-drip factors.
- Drinks are per 100 g ≈ 100 ml.
- If a value looks wrong, add a custom food in the app with your value — it
  overrides search — or fix the chunk JSON and rebuild (`tools/build_db.py`).
