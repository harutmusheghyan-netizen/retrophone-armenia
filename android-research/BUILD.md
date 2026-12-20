# RetroPhone Research for Android · 0.1.1 Preview
Standalone native app. No INTERNET or storage-wide permission, no live MCP integration.
Minimum SDK 29, target SDK 35. The APK includes ARM64 and ARMv7, plus offline English, Russian and Armenian Tesseract models. New PDF scan OCR is local; original DjVu is not decoded by the app. A desktop JSON export preserves the original page and OCR flag. Local OCR does not resume after process death; the computer engine remains the option for that workflow.

Build locally with JRE 21, Android SDK platform 35 and build-tools 35.0.0, Python 3 and ZIP tools. Place these pinned upstream artifacts in the dependency directory:

- `ecj.jar`: Maven Central `org.eclipse.jdt:ecj:3.38.0`
- `pdfbox.aar`: Maven Central `com.tom-roush:pdfbox-android:2.0.27.0`
- `bcprov.jar`, `bcpkix.jar`, `bcutil.jar`: Maven Central `org.bouncycastle:<component>-jdk15to18:1.87`
- `tesseract.aar`: JitPack `cz.adaptech.tesseract4android:tesseract4android:4.9.0`, standard single-thread release
- `eng.traineddata`, `rus.traineddata`, `hye.traineddata`: official Tesseract `tessdata_fast`

Set the environment variables in `build.sh`. Use your own signing key, alias `retrophone-preview`, and keep it and its password outside the source tree. Verify downloaded dependencies using `sha256sum -c DEPENDENCIES.sha256` from the dependency directory with the actual project path to that list. Make sure permissions and manifest match the scope before handing out an APK. `tests/` exercises document extraction and actual desktop OCR exports on the JVM. Its Android compatibility stubs are not packaged; Android installation and device OCR require a separate test on a real device.

0.1.1 keeps the same package and database schema. Long imports report their page progress and can be cancelled without saving a partial index. Search selects one best passage per book and page/section. Set `NATIVE_ABIS=x86_64` with a separate output basename to build an emulator-only test APK. The signed ARM release remains separate.

0.1.2 makes searching independent of background import, adds a one-touch offline sample and book title results, and keeps the search control beside the query above the keyboard. The optional AndroidManifest.preview2.xml gives a side-by-side package for a preview signed with an unrelated key. Its database is intentionally separate. To update the original application, the primary manifest must be signed with the original certificate.

0.1.3 adds opt-in HTTPS lookups in Wikimedia, Open Library and Crossref, plus a separate in-work phrase lookup for public Wikisource editions. Books, scans and local indexes are never sent by these requests. jsoup 1.24.1 (MIT) is used for inert parsing of Wikisource article HTML only; package it as jsoup.jar in the pinned dependency directory. `tests/GlobalSearchCheck.java` and `tests/WikisourceBooksCheck.java` can run on a host JVM with the same Java request/parse code; live mode requires HTTPS access.
