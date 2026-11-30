#!/usr/bin/env bash
# Builds the Ridge Rush Android APK (a full-screen app that runs https://globalnftlegend.net).
# Needs (Ubuntu 24.04):  sudo apt-get install openjdk-17-jdk-headless aapt dalvik-exchange zipalign apksigner android-sdk-platform-23
# Signing key: KEYSTORE=/path/to/ridgerush-release.jks KS_PASS=... (created on first run if missing; never commit it)
# Output: ../web/downloads/ridge-rush.apk
set -euo pipefail
cd "$(dirname "$0")"
ANDROID_JAR="${ANDROID_JAR:-/usr/lib/android-sdk/platforms/android-23/android.jar}"
KEYSTORE="${KEYSTORE:-$HOME/.ridgerush/ridgerush-release.jks}"
KS_ALIAS="${KS_ALIAS:-ridgerush}"
[ -f "$ANDROID_JAR" ] || { echo "Missing $ANDROID_JAR (apt-get install android-sdk-platform-23)"; exit 1; }
[ -n "${KS_PASS:-}" ] || { echo "Set KS_PASS (the keystore password)"; exit 1; }

B=build; rm -rf "$B"; mkdir -p "$B/gen" "$B/obj"
if [ ! -f "$KEYSTORE" ]; then
  mkdir -p "$(dirname "$KEYSTORE")"
  keytool -genkeypair -keystore "$KEYSTORE" -alias "$KS_ALIAS" -keyalg RSA -keysize 4096 -validity 10000 \
    -storepass "$KS_PASS" -keypass "$KS_PASS" -dname "CN=Global NFT Legend, O=Global NFT Legend" 2>/dev/null
  echo "Created signing key $KEYSTORE. Back it up: every future update must be signed with it."
fi

aapt package -f -m -J "$B/gen" -M AndroidManifest.xml -S res -I "$ANDROID_JAR" -F "$B/app.unsigned.apk"
javac -nowarn --release 8 -encoding UTF-8 -cp "$ANDROID_JAR" -d "$B/obj" $(find src "$B/gen" -name '*.java') 2>&1 | grep -v JAVA_TOOL || true
dalvik-exchange --dex --min-sdk-version=24 --output="$B/classes.dex" "$B/obj" 2>&1 | grep -v JAVA_TOOL || true
( cd "$B" && aapt add app.unsigned.apk classes.dex >/dev/null )
zipalign -f -p 4 "$B/app.unsigned.apk" "$B/app.aligned.apk"
mkdir -p ../web/downloads
apksigner sign --ks "$KEYSTORE" --ks-key-alias "$KS_ALIAS" --ks-pass "pass:$KS_PASS" --key-pass "pass:$KS_PASS" \
  --min-sdk-version 24 --out ../web/downloads/ridge-rush.apk "$B/app.aligned.apk" 2>&1 | grep -v JAVA_TOOL || true
apksigner verify --verbose ../web/downloads/ridge-rush.apk 2>&1 | grep -E "Verifies|v1|v2|v3" | grep -v JAVA_TOOL
ls -la ../web/downloads/ridge-rush.apk
