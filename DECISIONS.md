# Decisions Log

- **Capacitor 8.7.1** (not 9.2.0): `@capacitor-community/sqlite` latest is 8.1.1 with peer
  `@capacitor/core >=8.0.0`; no 9.x plugin release yet. 8.x is the known-good pairing.
- **Vanilla TypeScript + Vite** (no UI framework): smallest bundle, full RTL control,
  fewest build risks. UI built with small DOM modules.
- **Protein goal default 160 g** (not plan's suggested 100 g): matches Ahmed's actual goal
  in his current app. Calorie goal default 2000.
- **Week = Saturday→Friday** (plan default; correct for Egypt), configurable in Settings.
- **Foods seed ships as both** `foods.sqlite` (in APK assets, per plan) **and**
  `foods_seed.json` (bundled in web assets). Runtime loads foods into memory for search
  (4k items is trivial); SQLite stores user data (log, settings, user foods).
  If the native SQLite plugin fails to initialise on device, the data layer falls back to
  localStorage persistence with the same repository interface, so the app still works.
- **Day rollover hour default 0** (midnight), configurable (e.g. 4 for late-night eating).
- **Digits default: Western (123)** next to "جم" for readability; Arabic-Indic optional in Settings.
- **Weekly average excludes fully-empty days** (shown as "—"), with a toggle to include them.
- **Weekly goal comparison uses current goal** (no per-day goal snapshots in v1).
- **Reminder:** daily repeating local notification + cancel/reschedule logic on log/app-open
  (plan option 1). No custom native WorkManager module in v1.
- **Minify/shrink:** decided at release build time; off if any plugin risk appears.
- **Ahmed's current PWA zip is reference only** — not modified, not the codebase.
- **Gradle memory:** `-Xmx1536m`, max-workers 2, due to ~0.4–1.2 GB available RAM.
- Release minify/shrink OFF (plugin risk, size acceptable at 12.9 MB).
- Gradle runs on JDK 21 (Capacitor 8 modules compile at source release 21).
- Sandbox build workarounds (not needed on a normal machine): local Maven repo populated
  by tools/maven_fetch.py (Java cannot auth to egress proxy), Gradle --offline,
  LD_PRELOAD loopback shim mapping TCP->Unix sockets (sandbox intercepts all TCP,
  even localhost, which Gradle worker daemons need), in-process daemon via matching
  GRADLE_OPTS/org.gradle.jvmargs.
