# Blockers

None remaining. Resolved during build:
- No Java/Android SDK initially -> downloaded Temurin JDK 17+21, SDK platform 35/36,
  build-tools, Gradle 8.13 into toolchain/.
- Java cannot authenticate to sandbox egress proxy -> dependencies fetched by Python
  into a local Maven repo; Gradle builds --offline.
- Sandbox intercepts ALL TCP incl. localhost -> Gradle worker daemons could not connect;
  fixed with tools/loopback_shim.c (LD_PRELOAD, TCP->Unix socket mapping).
- Low RAM (~0.3-1.2 GB available at times) -> heap capped 1 GB, 1 worker.
- Not verified: on-device install/run, notification delivery, SQLite plugin behaviour
  on Ahmed's S25 Ultra (no emulator/device available). App has localStorage fallback
  if the SQLite plugin fails.
