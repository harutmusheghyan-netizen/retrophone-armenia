package org.retrophone.research;

import android.content.Context;
import java.io.*;
import java.nio.file.*;
import java.util.*;
import java.sql.*;
import java.util.zip.*;

public final class LibraryTransferCheck {
    static void ok(boolean yes,String why){if(!yes)throw new AssertionError(why);}
    static final String A="a".repeat(64),B="b".repeat(64),C="c".repeat(64);
    static ReaderCore.Book book(String title,String body,int p)throws Exception{
        return new ReaderCore.Book(title,"PDF","https://example.org/manual.pdf",
            Collections.singletonList(new ReaderCore.Piece(p,"page","OCR",""+body,"OCR · hye")),5);
    }
    static byte[] export(LibraryStore db)throws Exception{
        ByteArrayOutputStream b=new ByteArrayOutputStream();
        db.exportCopy(b,()->false);return b.toByteArray();
    }
    static LibraryStore db(Path dir)throws Exception{
        Files.createDirectories(dir);return new LibraryStore(new Context(dir.toFile(),dir.toFile()));
    }
    public static void main(String[] a)throws Exception{
        Class.forName("org.sqlite.JDBC");
        Path dir=Files.createTempDirectory(Paths.get(a[0]),"transfer-");
        // Seed a production-shaped v1 database; the helper must run the v1→v2 migration on open.
        Path legacy=Files.createDirectories(dir.resolve("legacy"));
        try(Connection c=DriverManager.getConnection("jdbc:sqlite:"+legacy.resolve("books.db"));
            Statement s=c.createStatement()){
            s.execute("CREATE TABLE books(id TEXT PRIMARY KEY,title TEXT NOT NULL,format TEXT NOT NULL,source TEXT NOT NULL,sections INTEGER NOT NULL,pages INTEGER NOT NULL)");
            s.execute("CREATE TABLE passages(id INTEGER PRIMARY KEY,book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,number INTEGER NOT NULL,type TEXT NOT NULL,label TEXT NOT NULL,body TEXT NOT NULL,folded TEXT NOT NULL,method TEXT NOT NULL)");
            s.execute("PRAGMA user_version=1");
            s.execute("INSERT INTO books VALUES ('"+A+"','Existing local title','PDF','https://example.org/old.pdf',1,5)");
            s.execute("INSERT INTO passages VALUES (1,'"+A+"',1,'page','','existing local text',' existing local text ','')");
        }
        LibraryStore dest=db(legacy),src=db(dir.resolve("source"));
        ok(dest.search("existing",null).size()==1&&dest.marks().isEmpty(),"Migration keeps v1 data");
        src.add(A,book("Must not overwrite","other version of same id",1));
        src.add(B,book("Թեստային գիրք","Հայկական գրադարան",4));
        LibraryStore.Hit h=src.search("Հայկական գրադարան",B).get(0);
        ok(src.bookmark(h,h.body)&&!src.bookmark(h,h.body),"Bookmark dedup");
        byte[] archive=export(src);
        LibraryStore.TransferStats first=dest.restoreCopy(new ByteArrayInputStream(archive),()->false);
        ok(first.addedBooks==1&&first.skippedBooks==1&&first.marks==1,"Restore merges one new book and bookmark");
        ok(dest.books().size()==2&&dest.search("existing local text",A).get(0).title.equals("Existing local title"),"Existing metadata/text not replaced");
        LibraryStore.Hit restored=dest.search("Հայկական գրադարան",B).get(0);
        ok(restored.number==4&&restored.method.equals("OCR · hye")&&restored.source.endsWith(".pdf"),"Restored indexed text/locator/OCR/source");
        ok(dest.marks().get(0).body.equals(h.body)&&dest.marks().get(0).number==4,"Bookmark text and locator transfer");
        LibraryStore.TransferStats same=dest.restoreCopy(new ByteArrayInputStream(archive),()->false);
        ok(same.addedBooks==0&&same.skippedBooks==2&&same.marks==0&&dest.marks().size()==1,"Import same archive twice without duplicate");
        LibraryStore changed=db(dir.resolve("corrupt-src"));changed.add(C,book("Corrupted archive candidate","must not appear",3));
        byte[] bad=export(changed);
        try{dest.restoreCopy(new ByteArrayInputStream(Arrays.copyOf(bad,bad.length-7)),()->false);throw new AssertionError("Truncated archive must fail");}
        catch(IOException expected){}
        ok(dest.books().size()==2&&dest.search("must not appear",C).isEmpty(),"Failed trailer check rolls back already parsed records");
        int[] guard={0};
        try{dest.restoreCopy(new ByteArrayInputStream(bad),()->++guard[0]>=2);throw new AssertionError("Cancelled restore accepted");}
        catch(InterruptedIOException expected){}
        ok(dest.books().size()==2,"Cancelled restore transaction rolls back");
        dest.removeMark(dest.marks().get(0).id);
        ok(dest.marks().isEmpty()&&!dest.search("Հայկական գրադարան",B).isEmpty(),"Removing bookmark preserves book");
        System.out.println("PASS: real SQLite v1 migration; Armenian OCR/locator transfer; merge preserves old; second restore deduplicates; bad/cancelled archive rolls back");
    }
}
