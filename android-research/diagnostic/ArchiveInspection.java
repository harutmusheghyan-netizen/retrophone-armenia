package org.retrophone.research;

import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.function.BooleanSupplier;

/** Read-only inspection using the same archive parser as restore. */
final class ArchiveInspection {
    final List<String> titles = new ArrayList<>();
    int passages, bookmarks;
    static ArchiveInspection scan(InputStream input, BooleanSupplier cancelled) throws Exception {
        ReaderCore.checkCancelled(cancelled);
        ArchiveInspection result = new ArchiveInspection();
        LibraryTransfer.read(input, row -> {
            switch (row.getString("kind")) {
                case "book": result.titles.add(row.getString("title")); break;
                case "passage": result.passages++; break;
                case "bookmark": result.bookmarks++; break;
                default: throw new IllegalStateException("Unexpected archive record");
            }
        }, cancelled);
        ReaderCore.checkCancelled(cancelled);
        return result;
    }
    String describe() {
        return "Копия читается. Книг: " + titles.size() + ", фрагментов: " + passages
                + ", закладок: " + bookmarks + "."
                + (titles.isEmpty() ? "" : "\n\n• " + String.join("\n• ", titles))
                + "\n\nНичего не импортировано. Оригиналы PDF и EPUB в копию не входят.";
    }
}
