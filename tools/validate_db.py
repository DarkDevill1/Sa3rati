#!/usr/bin/env python3
"""Validate foods_seed.json. Exit non-zero on any error (plan 4.6)."""
import json, os, re, sys
ROOT = os.path.expanduser("~/workspace/sa3rati-apk")
foods = json.load(open(os.path.join(ROOT, "app/src/foods_seed.json"), encoding="utf-8"))
errors, warnings = [], []
names, norm_names, ids = set(), set(), set()
CATEGORIES = {"خبز ومخبوزات","أرز ومكرونة وحبوب","بقوليات","لحوم حمراء","دواجن",
 "أسماك ومأكولات بحرية","بيض","ألبان وأجبان","خضروات","فاكهة","مكسرات وبذور",
 "زيوت ودهون","حلويات","مشروبات","وجبات سريعة وشارع","أطباق مصرية رئيسية",
 "شوربة وسلطات وتسبيكات","منتجات معبأة","مكملات ورياضة","أخرى"}
SOURCES = {"USDA", "reference", "recipe", "estimate", "label", "OFF"}

def normalize(s: str) -> str:
    s = str(s or "")
    s = re.sub(r"[\u064B-\u0652\u0670\u0640]", "", s)
    s = "".join(str(ord(c) - 0x0660) if "\u0660" <= c <= "\u0669" else c for c in s)
    s = "".join(str(ord(c) - 0x06F0) if "\u06F0" <= c <= "\u06F9" else c for c in s)
    for a, b in [("أ","ا"),("إ","ا"),("آ","ا"),("ٱ","ا"),("ى","ي"),("ة","ه"),("ؤ","و"),("ئ","ي"),("٫","."),("٬","")]:
        s = s.replace(a, b)
    return re.sub(r"\s+", " ", s.lower()).strip()

for r in foods:
    n = r["name_ar"]
    if n in names:
        errors.append(f"duplicate name: {n}")
    names.add(n)
    if r["name_norm"] in norm_names:
        errors.append(f"duplicate normalized name: {n} ({r['name_norm']})")
    norm_names.add(r["name_norm"])
    if r["name_norm"] != normalize(n):
        errors.append(f"{n}: name_norm mismatch {r['name_norm']} != {normalize(n)}")
    if not isinstance(r.get("id"), int) or r["id"] <= 0:
        errors.append(f"{n}: invalid id {r.get('id')}")
    elif r["id"] in ids:
        errors.append(f"{n}: duplicate id {r['id']}")
    ids.add(r.get("id"))
    if not (0 <= r["kcal_100g"] <= 900):
        errors.append(f"{n}: kcal {r['kcal_100g']} out of 0-900")
    if not (0 <= r["protein_100g"] <= 100):
        errors.append(f"{n}: protein {r['protein_100g']} out of 0-100")
    if r["protein_100g"] * 4 > r["kcal_100g"] * 1.05 and r["kcal_100g"] > 0:
        errors.append(f"{n}: protein kcal {r['protein_100g']*4:.0f} > kcal {r['kcal_100g']}")
    if not (0 < r["default_g"] <= 2000):
        errors.append(f"{n}: default_g {r['default_g']}")
    if r["category"] not in CATEGORIES:
        errors.append(f"{n}: invalid category {r['category']}")
    if r["source"] not in SOURCES:
        errors.append(f"{n}: invalid source {r['source']}")
    if r["confidence"] not in (1, 2, 3, 4):
        errors.append(f"{n}: invalid confidence {r['confidence']}")
    aliases = r.get("aliases") or []
    if not aliases or any(not str(a).strip() for a in aliases):
        errors.append(f"{n}: missing/blank aliases")
    expected_alias_norm = sorted({normalize(a) for a in aliases if normalize(a) and normalize(a) != r["name_norm"]})
    if r.get("aliases_norm") != expected_alias_norm:
        errors.append(f"{n}: aliases_norm mismatch")
    nn = r["name_norm"]
    if ("مسلوق" in nn or "مطبوخ" in nn) and ("رز" in nn or "ارز" in nn) and r["kcal_100g"] > 220:
        warnings.append(f"{n}: cooked rice {r['kcal_100g']} kcal/100g looks high")
    if ("ني" in nn.split() or "خام" in nn) and ("رز" in nn or "ارز" in nn) and r["kcal_100g"] < 300:
        warnings.append(f"{n}: raw rice {r['kcal_100g']} kcal/100g looks low")

# golden spot-checks (plan 4.7 + Ahmed anchors), tolerance ±12%
GOLDEN = {
    "رز أبيض مسلوق": (130, 2.7), "صدر فراخ مشوي": (165, 31), "بيض مسلوق": (155, 13),
    "عيش بلدي": (264, 8.4), "فول مدمس": (110, 7.5), "تومية": (625, 0.5),
    "بلوبيف": (250, 27.1), "مكرونة بالصلصة": (180, 5.5), "حجازية": (400, 5),
    "لبن كامل الدسم": (61, 3.2),
}
by_name = {r["name_ar"]: r for r in foods}
for name, (kcal, prot) in GOLDEN.items():
    r = by_name.get(name)
    if not r:
        errors.append(f"golden missing: {name}")
        continue
    if abs(r["kcal_100g"] - kcal) > kcal * 0.12:
        errors.append(f"golden {name}: kcal {r['kcal_100g']} vs {kcal}")
    if abs(r["protein_100g"] - prot) > max(1.5, prot * 0.15):
        errors.append(f"golden {name}: protein {r['protein_100g']} vs {prot}")

print(f"{len(foods)} foods, {sum(len(r['aliases']) for r in foods)} aliases, "
      f"{len(errors)} errors, {len(warnings)} warnings")
for e in errors[:40]:
    print("ERROR:", e)
for w in warnings[:20]:
    print("WARN:", w)
sys.exit(1 if errors else 0)
