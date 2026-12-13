#!/usr/bin/env bash
# Rebuild the Sa3rati release APK on a normal machine (JDK 17/21 + Android SDK).
# Signing: create app/android/keystore.properties pointing at your own keystore
# (storeFile / storePassword / keyAlias / keyPassword). Never commit it.
set -euo pipefail
cd "$(dirname "$0")"
python3 tools/build_db.py
python3 tools/validate_db.py
cd app
npm install
npm run build
npx cap sync android
cd android
./gradlew assembleRelease || gradle assembleRelease
mkdir -p ../../deliverables
cp app/build/outputs/apk/release/app-release.apk ../../deliverables/Sa3rati-v1.1.0.apk
echo "Done: deliverables/Sa3rati-v1.1.0.apk"
