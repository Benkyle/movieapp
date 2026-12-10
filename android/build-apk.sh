#!/bin/bash
# Builds BKMovies.apk. First run installs the build tools (about 1.5 GB, no admin needed):
#   - Java 17 (Eclipse Temurin)  -> ~/Library/Java/JavaVirtualMachines
#   - Android SDK command-line tools, platform 34, build-tools 34 -> ~/Library/Android/sdk
#   - Gradle 8.7 -> ~/Library/Android/gradle-8.7
# You will be asked to read and accept the Android SDK license.
set -euo pipefail
cd "$(dirname "$0")"

SDK="$HOME/Library/Android/sdk"
GRADLE="$HOME/Library/Android/gradle-8.7/bin/gradle"
JVMS="$HOME/Library/Java/JavaVirtualMachines"
DL="$HOME/Library/Android/downloads"
mkdir -p "$DL" "$JVMS" "$SDK/cmdline-tools"

case "$(uname -m)" in arm64) ARCH=aarch64 ;; *) ARCH=x64 ;; esac

JDK=$(ls -d "$JVMS"/jdk-17*/Contents/Home 2>/dev/null | head -1 || true)
if [ -z "$JDK" ]; then
  echo "==> Downloading Java 17…"
  curl -fL# -o "$DL/jdk17.tar.gz" "https://api.adoptium.net/v3/binary/latest/17/ga/mac/$ARCH/jdk/hotspot/normal/eclipse"
  tar -xzf "$DL/jdk17.tar.gz" -C "$JVMS"
  JDK=$(ls -d "$JVMS"/jdk-17*/Contents/Home | head -1)
fi
export JAVA_HOME="$JDK"
export ANDROID_HOME="$SDK"

if [ ! -x "$SDK/cmdline-tools/latest/bin/sdkmanager" ]; then
  echo "==> Downloading Android command-line tools…"
  curl -fL# -o "$DL/cmdtools.zip" "https://dl.google.com/android/repository/commandlinetools-mac-11076708_latest.zip"
  rm -rf "$SDK/cmdline-tools/latest" "$SDK/cmdline-tools/cmdline-tools"
  unzip -q "$DL/cmdtools.zip" -d "$SDK/cmdline-tools"
  mv "$SDK/cmdline-tools/cmdline-tools" "$SDK/cmdline-tools/latest"
fi

if [ ! -d "$SDK/platforms/android-34" ] || [ ! -d "$SDK/build-tools/34.0.0" ]; then
  echo "==> Android SDK license (please read and type 'y' to accept):"
  "$SDK/cmdline-tools/latest/bin/sdkmanager" --sdk_root="$SDK" --licenses
  echo "==> Installing Android platform 34 and build tools…"
  "$SDK/cmdline-tools/latest/bin/sdkmanager" --sdk_root="$SDK" "platforms;android-34" "build-tools;34.0.0" "platform-tools"
fi

if [ ! -x "$GRADLE" ]; then
  echo "==> Downloading Gradle 8.7…"
  curl -fL# -o "$DL/gradle.zip" "https://services.gradle.org/distributions/gradle-8.7-bin.zip"
  unzip -q -o "$DL/gradle.zip" -d "$HOME/Library/Android"
fi

echo "sdk.dir=$SDK" > local.properties
echo "==> Building the APK…"
"$GRADLE" --no-daemon assembleRelease
cp app/build/outputs/apk/release/app-release.apk ../BKMovies.apk 2>/dev/null || cp app/build/outputs/apk/release/*.apk ../BKMovies.apk
echo
echo "Done: $(cd .. && pwd)/BKMovies.apk"
