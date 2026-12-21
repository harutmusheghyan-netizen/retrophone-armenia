# RetroPhone offline transfer check

This Android 10+ diagnostic is a separate app, not an update for RetroPhone
Search. It has no network or storage permissions and exercises the same
LibraryStore and LibraryTransfer code as the main project. It creates two
temporary databases with synthetic records, checks bookmarks and search
positions, repeat import, and rollback of a truncated archive. It never
opens the main app’s books.db. “Выбрать резервную копию” uses the Android
file picker to read a user-selected .rprbackup file and display book titles
and counts without importing or modifying anything. It needs no persistent
access to the selected document. The main app's transfer menu also
has the check wired in this branch, ready for a future signed release.

## Build

See build.sh for required Android SDK 35, Build Tools 35, ECJ 3.38.0,
output, and a separate diagnostic signing key. Its alias is transfer-check.
Do not use the diagnostic key to sign the regular app.

## Host verification

Compile ReaderCore, SearchQuery, RelatedTerms, LibraryStore,
LibraryTransfer and TransferSelfCheck with the Java adapters and
SelfCheckTest.java in diagnostic/host-test. Use JSON-java 20240303,
sqlite-jdbc 3.46.1.0, and slf4j-api 1.7.36 in the Java classpath.
Include ArchiveInspection.java and ArchiveInspectionTest.java in the same
compile. Run org.retrophone.research.ArchiveInspectionTest to verify read-only
inspection of an exported archive, damaged input and cancellation. Run
org.retrophone.research.SelfCheckTest with a writable test directory.
The test runs the diagnostic twice and verifies that a sentinel private
database remains byte-identical and no temporary database remains.
This is not an Android UI or system file-picker test.
