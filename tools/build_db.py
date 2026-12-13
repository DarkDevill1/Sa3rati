#!/usr/bin/env python3
"""Merge data/chunks/*.json -> foods.sqlite + app/src/foods_seed.json + stats.
Normalisation MUST match app/src/normalize.ts."""
import glob, json, os, re, sqlite3, sys
from collections import Counter

ROOT = os.path.expanduser("~/workspace/sa3rati-apk")
CATEGORIES = ["خبز ومخبوزات","أرز ومكرونة وحبوب","بقوليات","لحوم حمراء","دواجن",
 "أسماك ومأكولات بحرية","بيض","ألبان وأجبان","خضروات","فاكهة","مكسرات وبذور",
 "زيوت ودهون","حلويات","مشروبات","وجبات سريعة وشارع","أطباق مصرية رئيسية",
 "شوربة وسلطات وتسبيكات","منتجات معبأة","مكملات ورياضة","أخرى"]

def normalize(s: str) -> str:
    s = str(s or "")
    s = re.sub(r"[\u064B-\u0652\u0670\u0640]", "", s)
    s = "".join(str(ord(c) - 0x0660) if "\u0660" <= c <= "\u0669" else c for c in s)
    s = "".join(str(ord(c) - 0x06F0) if "\u06F0" <= c <= "\u06F9" else c for c in s)
    for a, b in [("أ","ا"),("إ","ا"),("آ","ا"),("ٱ","ا"),("ى","ي"),("ة","ه"),("ؤ","و"),("ئ","ي"),("٫","."),("٬","")]:
        s = s.replace(a, b)
    s = s.lower()
    return re.sub(r"\s+", " ", s).strip()

def clean_aliases(aliases):
    """Trim and de-duplicate exact alias strings, preserving order.

    Spelling variants that normalise to the same key (ة/ه, أ/ا, ...) are kept
    as display/search variants, matching the v1.0.x alias-count convention;
    aliases_norm below remains the de-duplicated runtime key set.
    """
    out, seen = [], set()
    for alias in aliases or []:
        alias = str(alias or "").strip()
        marker = alias.lower()
        if alias and marker not in seen:
            seen.add(marker)
            out.append(alias)
    return out

def main():
    # Preserve food IDs from the currently shipped seed. Log entries snapshot
    # their nutrition, but use_counts are keyed by food_id; reassigning IDs on
    # a database expansion would silently attach usage history to wrong foods.
    seed_path = os.path.join(ROOT, "app/src/foods_seed.json")
    previous_ids = {}
    if os.path.exists(seed_path):
        try:
            with open(seed_path, encoding="utf-8") as f:
                for old in json.load(f):
                    if old.get("name_norm") and isinstance(old.get("id"), int):
                        previous_ids[old["name_norm"]] = old["id"]
        except Exception as e:
            print(f"warning: could not read previous seed IDs: {e}", file=sys.stderr)

    # anchors first so they win de-duplication
    files = sorted(glob.glob(os.path.join(ROOT, "data/chunks/*.json")),
                   key=lambda p: (0 if "anchors" in p else 1, p))
    foods, seen = [], {}
    dupes = 0
    for path in files:
        with open(path, encoding="utf-8") as f:
            rows = json.load(f)
        print(f"{os.path.basename(path)}: {len(rows)} rows")
        for r in rows:
            name = (r.get("name_ar") or "").strip()
            if not name:
                continue
            key = normalize(name)
            if key in seen:
                dupes += 1
                # merge aliases into the kept row
                kept = seen[key]
                kept["aliases"] = clean_aliases(kept["aliases"] + list(r.get("aliases") or []))
                continue
            row = {
                "name_ar": name,
                "name_norm": key,
                "category": r.get("category") if r.get("category") in CATEGORIES else "أخرى",
                "kcal_100g": float(r["kcal_100g"]),
                "protein_100g": float(r["protein_100g"]),
                "default_g": float(r["default_g"]),
                "serving_label": r.get("serving_label"),
                "state": r.get("state"),
                "brand": r.get("brand"),
                "source": {"openfoodfacts": "OFF", "off": "OFF", "usda": "USDA"}.get(
                    str(r.get("source") or "estimate").strip().lower(),
                    str(r.get("source") or "estimate").strip(),
                ),
                "confidence": int(r.get("confidence") or 1),
                "aliases": clean_aliases(r.get("aliases") or []),
            }
            row["aliases_norm"] = sorted({normalize(a) for a in row["aliases"] if normalize(a) and normalize(a) != key})
            seen[key] = row
            foods.append(row)
    # Duplicate rows may have contributed aliases after aliases_norm was first
    # computed; rebuild every runtime alias key from the final alias list.
    for r in foods:
        r["aliases"] = clean_aliases(r["aliases"])
        r["aliases_norm"] = sorted({
            normalize(a) for a in r["aliases"]
            if normalize(a) and normalize(a) != r["name_norm"]
        })

    foods.sort(key=lambda r: (r["category"], r["name_ar"]))
    used_ids = set()
    next_id = max(previous_ids.values(), default=0) + 1
    preserved = 0
    for r in foods:
        old_id = previous_ids.get(r["name_norm"])
        if old_id and old_id not in used_ids:
            r["id"] = old_id
            preserved += 1
        else:
            while next_id in used_ids:
                next_id += 1
            r["id"] = next_id
            next_id += 1
        used_ids.add(r["id"])
    print(f"total {len(foods)} foods, {dupes} duplicates merged, "
          f"{preserved} previous IDs preserved, {len(foods) - preserved} new IDs")

    # seed json for the web bundle
    with open(seed_path, "w", encoding="utf-8") as f:
        json.dump(foods, f, ensure_ascii=False, separators=(",", ":"))
    print(f"wrote {seed_path} ({os.path.getsize(seed_path)/1024:.0f} KB)")

    # sqlite seed shipped in APK assets
    assets = os.path.join(ROOT, "app/android/app/src/main/assets")
    os.makedirs(assets, exist_ok=True)
    db_path = os.path.join(assets, "foods.sqlite")
    if os.path.exists(db_path):
        os.remove(db_path)
    con = sqlite3.connect(db_path)
    cur = con.cursor()
    cur.executescript("""
    CREATE TABLE foods (
      id INTEGER PRIMARY KEY, name_ar TEXT NOT NULL, name_norm TEXT NOT NULL,
      category TEXT NOT NULL, kcal_100g REAL NOT NULL, protein_100g REAL NOT NULL,
      default_g REAL NOT NULL, serving_label TEXT, state TEXT, brand TEXT,
      source TEXT NOT NULL, confidence INTEGER NOT NULL, is_user INTEGER DEFAULT 0);
    CREATE TABLE aliases (
      id INTEGER PRIMARY KEY, food_id INTEGER NOT NULL REFERENCES foods(id),
      alias TEXT NOT NULL, alias_norm TEXT NOT NULL);
    CREATE INDEX idx_foods_norm ON foods(name_norm);
    CREATE INDEX idx_alias_norm ON aliases(alias_norm);
    """)
    alias_count = 0
    for r in foods:
        cur.execute("INSERT INTO foods VALUES (?,?,?,?,?,?,?,?,?,?,?,?,0)",
                    (r["id"], r["name_ar"], r["name_norm"], r["category"], r["kcal_100g"],
                     r["protein_100g"], r["default_g"], r["serving_label"], r["state"],
                     r["brand"], r["source"], r["confidence"]))
        for al, aln in zip(r["aliases"], [normalize(a) for a in r["aliases"]]):
            cur.execute("INSERT INTO aliases (food_id, alias, alias_norm) VALUES (?,?,?)",
                        (r["id"], al, aln))
            alias_count += 1
    con.commit(); con.close()
    print(f"wrote {db_path} ({os.path.getsize(db_path)/1024/1024:.2f} MB), {alias_count} aliases")

    stats = {
        "total": len(foods), "aliases": alias_count,
        "aliases_norm": sum(len(r["aliases_norm"]) for r in foods),
        "duplicates_merged": dupes,
        "previous_ids_preserved": preserved,
        "new_ids": len(foods) - preserved,
        "by_category": dict(Counter(r["category"] for r in foods)),
        "by_source": dict(Counter(r["source"] for r in foods)),
        "by_confidence": dict(Counter(str(r["confidence"]) for r in foods)),
        "sqlite_mb": round(os.path.getsize(db_path)/1024/1024, 2),
    }
    with open(os.path.join(ROOT, "data/db_stats.json"), "w", encoding="utf-8") as f:
        json.dump(stats, f, ensure_ascii=False, indent=2)
    # low-confidence review list
    with open(os.path.join(ROOT, "data/low_confidence_review.csv"), "w", encoding="utf-8") as f:
        f.write("name_ar,category,kcal_100g,protein_100g,source,confidence\n")
        for r in foods:
            if r["confidence"] <= 1:
                f.write(f'"{r["name_ar"]}","{r["category"]}",{r["kcal_100g"]},{r["protein_100g"]},{r["source"]},{r["confidence"]}\n')
    print(json.dumps(stats, ensure_ascii=False, indent=1))

if __name__ == "__main__":
    main()
