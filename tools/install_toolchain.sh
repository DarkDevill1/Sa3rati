#!/usr/bin/env bash
set -euo pipefail
TC="$HOME/workspace/sa3rati-apk/toolchain"
mkdir -p "$TC"
cd "$TC"

if [ ! -d "$TC/jdk" ]; then
  echo "== Downloading Temurin JDK 21 =="
  curl -sL -o jdk.tar.gz "https://api.adoptium.net/v3/binary/latest/21/ga/linux/x64/jdk/hotspot/normal/eclipse"
  mkdir -p jdk && tar -xzf jdk.tar.gz -C jdk --strip-components=1
  rm jdk.tar.gz
fi
export JAVA_HOME="$TC/jdk"
export PATH="$JAVA_HOME/bin:$PATH"
java -version

SDK="$TC/android-sdk"
if [ ! -d "$SDK/cmdline-tools" ]; then
  echo "== Downloading Android cmdline-tools =="
  curl -sL -o cmdtools.zip "https://dl.google.com/android/repository/commandlinetools-linux-11076708_latest.zip"
  mkdir -p "$SDK/cmdline-tools"
  unzip -q cmdtools.zip -d "$SDK/cmdline-tools"
  mv "$SDK/cmdline-tools/cmdline-tools" "$SDK/cmdline-tools/latest"
  rm cmdtools.zip
fi
export ANDROID_HOME="$SDK" ANDROID_SDK_ROOT="$SDK"
SDKM="$SDK/cmdline-tools/latest/bin/sdkmanager"
echo "== Accepting licenses =="
yes | "$SDKM" --licenses > /dev/null 2>&1 || true
echo "== Installing SDK packages =="
"$SDKM" "platform-tools" "platforms;android-35" "build-tools;35.0.0"
echo "== Toolchain ready =="
ls "$SDK"
"$SDK/build-tools/35.0.0/aapt" version || true
