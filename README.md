<div align="center">

🥗

# Sa3rati

**A fully offline calorie & protein tracker — type what you ate in Egyptian Arabic and it does the math.**

A personal, offline-first calorie & protein tracker for Android.
Type what you ate in Egyptian Arabic free text — it parses, matches, and logs it. No account, no cloud, no ads.

![version](https://img.shields.io/badge/version-1.1.0-0b5e47)
![platform](https://img.shields.io/badge/platform-Android-3ddc84?logo=android&logoColor=white)
![offline](https://img.shields.io/badge/offline-100%25-0b5e47)
![foods](https://img.shields.io/badge/foods-17%2C100-f59e0b)
![tests](https://img.shields.io/badge/tests-120%20passing-6d5df6)

</div>

## 📸 Screenshots

<table>
  <tr>
    <td align="center"><img src="screenshots/today-light.png" width="220" alt="Today screen — light" /><br /><b>Today (light)</b></td>
    <td align="center"><img src="screenshots/today-dark.png" width="220" alt="Today screen — dark" /><br /><b>Today (dark)</b></td>
    <td align="center"><img src="screenshots/add-entry-preview.png" width="220" alt="Live preview while typing" /><br /><b>Live preview</b></td>
  </tr>
  <tr>
    <td align="center"><img src="screenshots/weekly-report.png" width="220" alt="Weekly report" /><br /><b>Weekly report</b></td>
    <td align="center"><img src="screenshots/settings.png" width="220" alt="Settings" /><br /><b>Settings</b></td>
    <td align="center" valign="middle">Type it like you say it — one sentence in Egyptian Arabic:<br /><br /><b>3 charcoal-grilled chicken thighs<br />+ 5 small shish tawook pieces<br />+ 300 g rice</b><br /><br />⬅️ 1703 kcal · 165.6 g protein</td>
  </tr>
</table>

## ✨ Features

- **Egyptian Arabic free-text input** — a parser that understands every gram spelling, Arabic-Indic numerals, fractions (half / quarter / third), dual forms ("two eggs", "two thighs", "two loaves" as single words), and Egyptian units (loaf, small/medium/large plate, spoon, tub, scoop, cup). If you don't write a weight, it estimates one, tells you what it assumed, and lets you edit before saving.
- **Huge offline database** — **17,100 foods** with Arabic names and **72,372 colloquial aliases** (spelling variants, brand nicknames, regional names). Instant search (~1 ms) with full Arabic normalization (letter variants, diacritics, definite article).
- **One continuous daily log** — no meal categories. Editing grams recalculates calories and protein instantly, delete with undo, edit past days.
- **Editable goals** — defaults 2000 kcal / 160 g protein, two progress rings and "how much you have left".
- **Weekly report (Saturday → Friday)** — average calories and protein, days logged, days within goal, bar chart and day-by-day table.
- **End-of-day reminder** — a local notification (default 21:30) if nothing was logged, cancelled as soon as you log, survives reboots.
- **Backup** — JSON export/import (merge or replace) with validation and a safety copy before replacing.
- **Custom foods** — add any missing food with your own values; it ranks first in search and survives updates.
- **Arabic RTL interface** — bundled Cairo font, light/dark/auto themes, Arabic or Western numerals.

## 🔒 Privacy

The app is **100% offline**: it has no internet permission at all (no `INTERNET` permission in the APK), no accounts, no analytics, no tracking. Your data (log, settings, custom foods) lives only on your phone in SQLite and never leaves it unless you export a backup yourself. Try airplane mode — everything works.

## 🗄️ The database — honestly

Every food row carries a `source` and a `confidence` level (1–4); no estimate is presented as a verified fact:

| Source | Foods | Meaning |
|---|---:|---|
| USDA | 6,109 | Reference values from USDA FoodData Central (SR Legacy), translated to Arabic |
| `estimate` | 4,449 | Reasoned estimates — packaged products, fast food, street food without a verified label |
| `recipe` | 3,917 | Computed from typical Egyptian/Arab recipe ingredients |
| Open Food Facts | 1,452 | Packaged products sold in Egypt (label data, quality-filtered) |
| `reference` | 1,165 | Standard nutrition tables |
| `label` | 8 | Verified label values |

Egyptian dishes and their variants (with ghee/oil, homemade/light) are recipe estimates within ±10–15%, and branded products are mostly rounded generic estimates unless marked `OFF`/`label`. Full details and the real data ceiling are in [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md); low-confidence rows are listed in `data/low_confidence_review.csv` for review and correction.

## 🛠️ Tech stack

| Layer | Choice |
|---|---|
| App | [Capacitor 8](https://capacitorjs.com) + TypeScript + Vite (no UI framework) |
| Storage | On-device SQLite (log/settings/custom foods) + localStorage fallback |
| Food database | SQLite + JSON seed bundled in the APK, in-memory inverted-index search |
| Notifications | `@capacitor/local-notifications` (local reminder, no server) |
| Tests | Vitest — **120 tests** (parser, weekly report, backup, reminder, database, 10k-string fuzz) |

## 🚀 Building from source

Requirements: Node 20+, Python 3; for the APK: JDK 17/21 + Android SDK.

```bash
# 1) Database (merge + validate)
python3 tools/build_db.py
python3 tools/validate_db.py

# 2) Tests
cd app && npm install
npx vitest run ../tests --root ..

# 3) Web UI (development/preview)
npm run dev

# 4) Signed APK (needs your own keystore — see below)
bash build_apk.sh
```

**Signing:** create your own keystore and put `app/android/keystore.properties` with `storeFile`, `storePassword`, `keyAlias`, and `keyPassword`. That file and the keystore are **never committed to git** (they are in `.gitignore`) — keep a backup somewhere safe, because without them you cannot update the app in place.

## 📱 Installing on your phone

This is a personal app, not published on the Play Store, so it installs directly from an APK file. Step-by-step guide: [INSTALL_EN.md](docs/INSTALL_EN.md)

> Note: uninstalling the app deletes its data — export a backup from Settings first.

## 📁 Project structure

```
app/            Capacitor app (src/ TypeScript, android/ native project)
data/chunks/    Food database chunks (JSON) — source of truth
tools/          build_db.py · validate_db.py · build tools
tests/          Parser / weekly / backup / database tests
docs/           Install guide, data sources, screenshots
DECISIONS.md    Technical decision log
build_apk.sh    One-command release APK build
```

## 📚 Data sources & licenses

- **USDA FoodData Central** — public domain.
- **Open Food Facts** — product data © Open Food Facts contributors, licensed under the [ODbL](https://opendatacommons.org/licenses/odbl/) — [openfoodfacts.org](https://openfoodfacts.org). Rows marked `OFF` are derived from that data.
- **Cairo** font — [SIL Open Font License](https://openfontlicense.org).

## Status

**v1.1.0** — a personal app in daily use on its owner's phone. Not a commercial product, not published on any store.
