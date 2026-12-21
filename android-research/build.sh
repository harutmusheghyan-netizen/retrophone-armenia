#!/usr/bin/env bash
set -euo pipefail
root=$(cd "$(dirname "$0")" && pwd)
cd "$root"
: "${ANDROID_JAR:?Set ANDROID_JAR to Android SDK platform 35 android.jar}"
: "${ANDROID_BUILD_TOOLS:?Set ANDROID_BUILD_TOOLS to build-tools 35.0.0 directory}"
: "${DEPENDENCIES:?Set DEPENDENCIES to the pinned dependency folder}"
: "${RETROPHONE_KEYSTORE:?Set the path to your own preview signing keystore}"
: "${RETROPHONE_KEY_PASSWORD:?Export the signing keystore password separately}"
: "${GUTENBERG_CATALOG:?Set path to the official Project Gutenberg CSV snapshot}"
: "${ARMENIAN_MANUSCRIPTS_CSV:?Set path to the source Armenian manuscript catalog CSV}"
export RETROPHONE_KEY_PASSWORD
out="${OUT_DIR:-$root/build}"
manifest="${ANDROID_MANIFEST:-$root/AndroidManifest.xml}"
version=$(sed -n 's/.*android:versionName="\([^"]*\)".*/\1/p' "$manifest")
artifact="${APK_BASENAME:-RetroPhone-Research-$version-preview.apk}"
mkdir -p "$out"
stage=$(mktemp -d "$out/work.XXXXXX")
trap 'rm -rf "$stage"' EXIT
bt=$ANDROID_BUILD_TOOLS
deps=$DEPENDENCIES
mkdir -p "$stage/classes" "$stage/dex" "$stage/assets/tessdata" "$stage/native"
unzip -qo "$deps/pdfbox.aar" 'classes.jar' 'assets/*' -d "$stage"
if test -d "$root/assets"; then cp -a "$root/assets/." "$stage/assets/"; fi
python3 "$root/scripts/gutenberg_catalog.py" "$GUTENBERG_CATALOG" "$stage/assets/gutenberg-titles.tsv.gz"
python3 "$root/scripts/armenian_manuscripts.py" "$ARMENIAN_MANUSCRIPTS_CSV" "$stage/assets/armenian-manuscripts.tsv"
# The two source dictionaries are supplied as pinned build inputs, not downloaded by the app.
if [[ -n "${WIKTIONARY_HY_TSV:-}${WIKTIONARY_RU_TSV:-}" ]]; then
  : "${WIKTIONARY_HY_TSV:?}" "${WIKTIONARY_RU_TSV:?}"
  printf '%s  %s\n' e80e32cbf0de2af6ba2b122fe42d64fc3f7cb122cef8817ebf5dffa9d191bd78 "$WIKTIONARY_HY_TSV" \
    222c72389ffd253a3d84df46e9f1fa84f7b0a00e8ac0d1eba4ed49b5d1debe0a "$WIKTIONARY_RU_TSV" | sha256sum -c
  python3 "$root/scripts/lexicon.py" "$WIKTIONARY_HY_TSV" "$stage/assets/lexicon-hy.tsv.gz" hy
  python3 "$root/scripts/lexicon.py" "$WIKTIONARY_RU_TSV" "$stage/assets/lexicon-ru.tsv.gz" ru
fi
if grep -Eq 'versionName="0.1.(19|20)"' "$manifest"; then
  test -s "$stage/assets/lexicon-hy.tsv.gz" && test -s "$stage/assets/lexicon-ru.tsv.gz" || {
    echo "Provide WIKTIONARY_HY_TSV and WIKTIONARY_RU_TSV for 0.1.19" >&2; exit 1;
  }
fi
unzip -p "$deps/tesseract.aar" classes.jar > "$stage/tess-api.jar"
for lang in eng rus hye; do cp "$deps/$lang.traineddata" "$stage/assets/tessdata/"; done
for abi in ${NATIVE_ABIS:-arm64-v8a armeabi-v7a}; do
 case "$abi" in arm64-v8a|armeabi-v7a|x86_64|x86) ;; *) exit 1;; esac
 mkdir -p "$stage/native/lib/$abi"
 for lib in jpeg leptonica pngx tesseract; do unzip -p "$deps/tesseract.aar" "jni/$abi/lib$lib.so" > "$stage/native/lib/$abi/lib$lib.so"; done
done
# ECJ uses the host JRT for Java language supertypes (including lambda metafactories).
# Remove overlapping Java packages from SDK stubs for compilation only; D8 receives the original SDK.
python3 - "$ANDROID_JAR" "$stage/android-compile.jar" <<'SDK'
import sys,zipfile
prefix=('java/','javax/xml/','javax/crypto/','javax/net/','javax/security/','javax/sql/','org/w3c/dom/','org/xml/sax/')
with zipfile.ZipFile(sys.argv[1]) as a, zipfile.ZipFile(sys.argv[2],'w',zipfile.ZIP_DEFLATED) as b:
 for n in a.namelist():
  if n.endswith('.class') and not n.startswith(prefix): b.writestr(n,a.read(n))
SDK
extra_java=()
if grep -q 'org.retrophone.translate.offline.TranslatorActivity' "$manifest"; then
  : "${OFFLINE_TRANSLATOR_ROOT:?Path to the prepared offline-translator directory}"
  o="$OFFLINE_TRANSLATOR_ROOT"
  extra_java+=("$o/android/TranslatorActivity.java")
  mkdir -p "$stage/assets/web/models/nllb" "$stage/assets/web/lexicon"
  cp "$o/web/"{index.html,style.css,app.mjs,engine.mjs,document.mjs,model-run.mjs,phrases.mjs,lexicon.mjs,initial.mjs} "$stage/assets/web/"
  cp -R "$o/web/runtime" "$stage/assets/web/"
  cp "$o/web/models/nllb/"*.json "$stage/assets/web/models/nllb/"
  cp "$o/web/lexicon/"*.tsv.gz "$stage/assets/web/lexicon/"
  cp "$o/web/lexicon/NOTICE.txt" "$stage/assets/web/lexicon/"
fi
java -jar "$deps/ecj.jar" -source 1.8 -target 1.8 -proc:none -nowarn \
  -classpath "$stage/android-compile.jar:$stage/classes.jar:$stage/tess-api.jar:$deps/jsoup.jar" -d "$stage/classes" \
  $(find src -name '*.java' -type f | LC_ALL=C sort) "${extra_java[@]}"
jar_files=()
for x in bcprov bcpkix bcutil; do
  python3 - "$deps/$x.jar" "$stage/$x.jar" <<'PY'
import sys,zipfile
with zipfile.ZipFile(sys.argv[1]) as a, zipfile.ZipFile(sys.argv[2],'w',zipfile.ZIP_DEFLATED) as b:
 for n in a.namelist():
  if n.endswith('.class') and not n.startswith('META-INF/versions/') and n!='module-info.class':
   b.writestr(n,a.read(n))
PY
  jar_files+=("$stage/$x.jar")
done
classes=()
while IFS= read -r -d '' c; do classes+=("$c"); done < <(find "$stage/classes" -type f -name '*.class' -print0)
"$bt/d8" --release --min-api 29 --lib "$ANDROID_JAR" --output "$stage/dex" \
  "${classes[@]}" "$stage/classes.jar" "$stage/tess-api.jar" "$deps/jsoup.jar" "${jar_files[@]}"
"$bt/aapt2" compile --dir res -o "$stage/res.zip"
"$bt/aapt2" link --manifest "$manifest" -I "$ANDROID_JAR" --auto-add-overlay \
  -A "$stage/assets" -o "$stage/base.apk" "$stage/res.zip"
( cd "$stage/dex"; zip -q -u "$stage/base.apk" classes*.dex )
( cd "$stage/native"; zip -q -9 -r "$stage/base.apk" lib )
"$bt/zipalign" -f -P 16 4 "$stage/base.apk" "$stage/aligned.apk"
"$bt/apksigner" sign --ks "$RETROPHONE_KEYSTORE" --ks-key-alias retrophone-preview \
  --ks-pass env:RETROPHONE_KEY_PASSWORD --key-pass env:RETROPHONE_KEY_PASSWORD \
  --out "$out/$artifact" "$stage/aligned.apk"
"$bt/apksigner" verify --min-sdk-version 29 --verbose --print-certs "$out/$artifact"
"$bt/zipalign" -c -P 16 4 "$out/$artifact"
sha256sum "$out/$artifact"
