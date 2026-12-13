# Progress

- [x] Phase 1 — Environment preflight: APK buildable after JDK+SDK install. See ENVIRONMENT.md.
- [x] Phase 2 — Scaffold (Vite+TS+Capacitor 8.7.1). Hello APK pending dependency download (see below).
- [x] Phase 3 — Food database: 4,067 items, 13,325 aliases, validation 0 errors, sqlite 2.33 MB.
- [x] Phase 4 — Data layer (SQLite + localStorage fallback, repos, day rollover).
- [x] Phase 5 — Parser + tests: 108 tests pass; real meals 21/21 within ±15%; fuzz 10k no crash.
- [x] Phase 6 — UI/UX RTL light/dark (today/week/settings, sheets, search, quick chips).
- [x] Phase 7 — Weekly report (Sat–Fri, averages, table, bar chart).
- [x] Phase 8 — Reminder notification (daily, cancel-on-log, channel, permission paths).
- [x] Phase 9 — Backup export/import (merge/replace, validation, round-trip tested).
- [x] Phase 10 — Release APK built + signed (v2) + verified: 12.9 MB, com.sa3rati.app v1.0.0, minSdk 24 targetSdk 36, foods.sqlite in assets, zipalign OK, no INTERNET permission.
- [x] Phase 11 — QA: DB validation 0 errors; 108 tests pass; offline grep clean; static APK verification. On-device QA not possible (no device/emulator).
- [x] Phase 12 — Docs + deliverables in deliverables/.

## Log
- 04:00 EET — Preflight done. Capacitor 8.7.1 chosen (sqlite plugin compatibility).
- Toolchain: Temurin JDK 17+21, Android SDK platform 35/36 + build-tools, Gradle 8.13 —
  all downloaded via curl (Java cannot authenticate to sandbox egress proxy:
  CONNECT preemptive auth unsupported by Apache HttpClient / HttpURLConnection).
- KEY FINDING: forked Gradle daemons are killed in this sandbox; matching GRADLE_OPTS
  to org.gradle.jvmargs makes Gradle run in-process and work.
- KEY FINDING: direct TCP from Java is intercepted; Gradle dependencies are fetched
  by tools/maven_fetch.py (Python, proxy-aware) into a local maven repo, plus an
  HTTP Maven-Central mirror via init script. No HTTPS repos in Gradle.
- DB: 4 chunks via subagents (egyptian 1137, general1 1045, general2 1000, packaged 905)
  + 34 anchor foods; dedup -> 4,067 items. Validation zero errors.
- Parser real-meal validation: 21/21 within ±15% (tests/real_meals_report.md).
- 2026-12-13 ~16:43 EET — Ahmed installed v1.0.0 via ADB (Advanced Protection blocked
  sideload; ADB is an allowed source). Reported: (1) settings not working,
  (2) day/week navigation sometimes hangs.
- v1.0.1 fix (versionCode 2, same keystore, cert SHA-256 92658684…e7e8 verified):
  * Root cause (1): local-notifications plugin defaults to exact alarms;
    schedule() opened the system "Alarms & reminders" screen when exact-alarm
    permission was missing, and settings save called requestPermission +
    scheduleReminder on EVERY change. Fix: isExactNotification:false,
    scheduleReminder never prompts (skips if permission not granted),
    permission requested only when toggling reminder on, settings renders
    without awaiting the plugin, saved-toast feedback.
  * Root cause (2): every day/week tap awaited a SQLite bridge query with no
    feedback; renders unserialized; logging did 2 awaited write transactions
    per item queueing ahead of reads; any query rejection left a stale screen.
    Compute ruled out by profiling (index build 76ms, search <3ms, week 0.02ms).
    Fix: in-memory LogCache + adjacent prefetch, render serialization with
    stale-render guard + loading dim + error toast, optimistic day/week label,
    batched writes (executeSet transaction), WAL + busy_timeout, read retry.
  * Tests: 116/116 green (108 existing + 8 new reminder/cache tests).
  * APK: deliverables/Sa3rati-v1.0.1.apk, 12,869,320 bytes, apksigner v2
    verified, zipalign OK, SHA-256 4bdf0e80…2b7c. Update in place: adb install -r.
- 2026-12-13 ~17:01–17:40 EET — v1.1.0 database expansion (Ahmed: "اكبر الداتا بيز
  واوسعها جامد جدا", then "تشمل كل المنتجات الاكل كمان و الاكل عموما", asked for
  90,000, chose "اكبر عدد بجودة حقيقية" — largest count with real quality; photo
  feature explicitly declined twice, app stays text-only/offline):
  * 4,067 -> 17,100 foods, 13,325 -> 72,372 aliases (64,002 normalized).
  * New chunks: 6 generated Egyptian/packaged/fast-food/general (6,789 rows),
    USDA SR Legacy translated to Arabic (4,832 rows kept of 6,880 candidates;
    baby/Alaska-Native/pork/alcohol excluded, grade/trim micro-variants merged),
    Open Food Facts Egypt (1,470 rows kept). 112 duplicates merged.
  * OFF ceiling (bulk export 2026-12-12, 4,961,472 products): Egypt-tagged
    4,886; named 3,987; kcal+protein per 100g 2,249; plausible+named 2,201;
    after junk/implausible/dup filtering 1,470 imported (1,452 net new).
    A literal 90k would require importing foreign (mostly US/EU) branded
    products with English names — rejected on quality grounds.
  * Validation 0 errors (15 warnings, rich rice dishes + parboiled-rice
    heuristic). Tests 120/120 (parser, fuzz 10k, real meals 21/21 ±15%,
    weekly/backup, reminder, new DB-expansion/upgrade tests).
    Bench (VM): index build 399ms, search avg 1.0ms, parse avg 2.6ms.
  * Upgrade safety: all 4,067 v1.0.1 food IDs preserved (build_db.py now
    carries IDs forward by normalized name; regression fixture
    data/food_id_map_v1_0_1.json). User DB init is CREATE TABLE IF NOT
    EXISTS; deletes only on user-initiated clear/import-replace. Same
    package + keystore, versionCode 2 -> 3, so adb install -r / in-place
    update keeps log/settings/custom foods/use-counts.
  * Test-notification bug fix (Ahmed: "ابعت اشعار تجريبي مش شغال"): test
    notification used plain inexact AlarmManager.set(RTC, +3s) without
    allowWhileIdle — Android/Samsung batches/defers such alarms; plugin
    rejections also escaped unhandled with no toast. Fix: allowWhileIdle
    (setAndAllowWhileIdle, still inexact, no exact-alarm prompt), explicit
    permission flow with denied/channel-blocked guidance toasts, errors
    surfaced, pending verified after schedule. Also fixed daily reminder:
    plugin turns schedule{at,repeats} into setRepeating(at, at-now) — would
    repeat every few hours; now 7 daily one-shots re-armed on open/log.
  * APK: deliverables/Sa3rati-v1.1.0.apk, 16,456,944 bytes (~16.5 MB),
    apksigner v2 verified, cert SHA-256 92658684…e7e8 (same), zipalign OK,
    foods.sqlite in assets, no INTERNET permission,
    SHA-256 60d1b25e…235 (deliverables/SHA256.txt).
