#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
: "${ANDROID_JAR:?}" "${BUILD_TOOLS:?}" "${ECJ_JAR:?}" "${OFFLINE_KEYSTORE:?}" "${OFFLINE_KEY_PASSWORD:?}"
work=$(mktemp -d "$PWD/build.XXXXXXXX")
trap 'rm -rf "$work"' EXIT
mkdir -p "$work/classes" "$work/dex" "$work/assets/web/models" output
cp web/{index.html,style.css,app.mjs,engine.mjs,document.mjs,model-run.mjs,phrases.mjs,lexicon.mjs,initial.mjs} "$work/assets/web/"
cp -R web/{runtime,lexicon} "$work/assets/web/"
test -d web/models/nllb
mkdir -p "$work/assets/web/models/nllb"
cp web/models/nllb/*.json "$work/assets/web/models/nllb/"
python3 - "$ANDROID_JAR" "$work/android.jar" <<'PY'
import sys,zipfile
drop=('java/','javax/xml/','javax/crypto/','javax/net/','javax/security/','javax/sql/','org/w3c/dom/','org/xml/sax/')
with zipfile.ZipFile(sys.argv[1]) as a,zipfile.ZipFile(sys.argv[2],'w',zipfile.ZIP_DEFLATED) as b:
 for n in a.namelist():
  if n.endswith('.class') and not n.startswith(drop): b.writestr(n,a.read(n))
PY
java -jar "$ECJ_JAR" -source 1.8 -target 1.8 -proc:none -nowarn -classpath "$work/android.jar" -d "$work/classes" android/TranslatorActivity.java
find "$work/classes" -name '*.class' -print0 | xargs -0 "$BUILD_TOOLS/d8" --release --min-api 29 --lib "$ANDROID_JAR" --output "$work/dex"
"$BUILD_TOOLS/aapt2" link --manifest android/AndroidManifest.xml -I "$ANDROID_JAR" -A "$work/assets" -o "$work/base.apk"
(cd "$work/dex"; zip -q "$work/base.apk" classes.dex)
"$BUILD_TOOLS/zipalign" -f 4 "$work/base.apk" "$work/aligned.apk"
apk="$PWD/output/RetroPhone-Offline-Translator-0.1.0-Test.apk"
"$BUILD_TOOLS/apksigner" sign --ks "$OFFLINE_KEYSTORE" --ks-key-alias offline-translator --ks-pass env:OFFLINE_KEY_PASSWORD --out "$apk" "$work/aligned.apk"
"$BUILD_TOOLS/apksigner" verify --min-sdk-version 29 --verbose "$apk"
"$BUILD_TOOLS/aapt2" dump permissions "$apk"
unzip -tq "$apk"
sha256sum "$apk"
