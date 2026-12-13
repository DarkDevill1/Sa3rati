# Environment Preflight — 2026-12-13 ~04:00 EET

| Item | Result |
|---|---|
| Node | v24.22.1 ✅ |
| npm | 10.9.4 ✅ |
| git | 2.43.0 ✅ |
| Python | 3.12.3 ✅ |
| sqlite3 CLI | 3.45.1 ✅ |
| Java | ❌ not installed → installing Temurin JDK 21 into `toolchain/` |
| Android SDK | ❌ not installed → installing cmdline-tools into `toolchain/android-sdk` |
| Disk free | 149 GB ✅ |
| RAM | 8 GB total, ~0.4–1.2 GB available ⚠️ (Gradle heap capped at 1.5 GB, workers limited) |
| CPU | 4 cores |

Network reachability (all ✅): registry.npmjs.org 200, dl.google.com 302,
services.gradle.org 200, repo.maven.apache.org 200, github.com 200, api.adoptium.net 200.

**Verdict: an APK CAN be built in this environment**, after installing JDK + Android SDK
from reachable download servers. Main risk is low available RAM during Gradle builds;
mitigated with `-Xmx1536m`, `--max-workers=2`, no parallel daemons.

Versions chosen: Capacitor 8.7.1 (latest 8.x; sqlite plugin 8.1.1 requires core >=8.0.0;
Capacitor 9 exists but the community sqlite plugin has no 9.x release yet — see DECISIONS.md).
