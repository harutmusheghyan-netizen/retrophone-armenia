#!/usr/bin/env bash
set -euo pipefail
: "${ANDROID_JAR:?}" "${BUILD_TOOLS:?}" "${ECJ_JAR:?}" "${OUTPUT:?}" "${CHECK_KEYSTORE:?}" "${CHECK_KEY_PASSWORD:?}"
root=$(cd "$(dirname "$0")/.." && pwd)
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
mkdir -p "$dir/classes" "$dir/dex"
python3 - "$ANDROID_JAR" "$dir/android-compile.jar" <<'PY'
import sys,zipfile
prefix=('java/','javax/xml/','javax/crypto/','javax/net/','javax/security/','javax/sql/','org/w3c/dom/','org/xml/sax/')
with zipfile.ZipFile(sys.argv[1]) as a,zipfile.ZipFile(sys.argv[2],'w',zipfile.ZIP_DEFLATED) as b:
 for n in a.namelist():
  if n.endswith('.class') and not n.startswith(prefix): b.writestr(n,a.read(n))
PY
cd "$root"
java -jar "$ECJ_JAR" -source 1.8 -target 1.8 -proc:none -nowarn -classpath "$dir/android-compile.jar" -d "$dir/classes" \
  src/org/retrophone/research/{ReaderCore,SearchQuery,RelatedTerms,LibraryStore,LibraryTransfer,PageTranslation,TransferSelfCheck}.java \
  diagnostic/{TransferDiagnosticActivity,ArchiveInspection}.java
find "$dir/classes" -name '*.class' -print0 | xargs -0 "$BUILD_TOOLS/d8" --release --min-api 29 --lib "$ANDROID_JAR" --output "$dir/dex"
"$BUILD_TOOLS/aapt2" link --manifest diagnostic/AndroidManifest.xml -I "$ANDROID_JAR" -o "$dir/base.apk"
(cd "$dir/dex"; zip -q "$dir/base.apk" classes*.dex)
"$BUILD_TOOLS/zipalign" -f 4 "$dir/base.apk" "$dir/aligned.apk"
"$BUILD_TOOLS/apksigner" sign --ks "$CHECK_KEYSTORE" --ks-key-alias transfer-check \
    --ks-pass env:CHECK_KEY_PASSWORD --out "$OUTPUT" "$dir/aligned.apk"
"$BUILD_TOOLS/apksigner" verify --min-sdk-version 29 --verbose "$OUTPUT"
