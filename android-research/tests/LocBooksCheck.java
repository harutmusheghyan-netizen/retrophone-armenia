package org.retrophone.research;

import java.io.*;
import java.nio.file.*;

public final class LocBooksCheck {
    static void ok(boolean p,String why){if(!p)throw new AssertionError(why);}
    static void file(LocBooks.Item item,Path path)throws Exception{
        ok(item.downloadable()&&Files.size(path)==item.bytes,"Exact verified size "+item.id);
        ok(ReaderCore.digest(path.toFile()).equals(item.sha256),"Exact verified content "+item.id);
        try(InputStream in=Files.newInputStream(path)){ok(PdfIntake.header(in),"Actual PDF bytes");}
    }
    public static void main(String[] args)throws Exception{
        Path dir=Paths.get(args[0]);
        LocBooks.Item fridays=LocBooks.search("Ուրբաթագիրք").get(0);
        ok(fridays.id.equals("2021666884")&&fridays.ocr,"Armenian title plus OCR");
        ok(LocBooks.search("the book of fridays").get(0)==fridays,"English title");
        ok(LocBooks.search("Պարզատումար").get(0).mirror.contains("commons.wikimedia.org"),"Explicit mirror provenance");
        ok(LocBooks.search("2015297432").stream().noneMatch(LocBooks.Item::downloadable),"Catalog-only manuscript");
        ok(LocBooks.search("unrelated zzz").isEmpty(),"No unrelated record");
        ok(LocBooks.checkpointLimit(fridays.catalog())>ReaderCore.MAX_FILE,"Reviewed PDF may exceed ordinary limit");
        ok(LocBooks.checkpointLimit("https://example.org/item/2021666884/")==ReaderCore.MAX_FILE,"No expanded allowance for other files");
        file(fridays,dir.resolve("fridays.pdf"));
        file(LocBooks.search("Պարզատումար").get(0),dir.resolve("calendar.pdf"));
        LocBooks.Item studies=LocBooks.search("94045459").get(0);
        file(studies,dir.resolve("study.pdf"));
        try{
            LocBooks.download(LocBooks.search("2015297432").get(0),dir.resolve("should-not-exist").toFile(),()->false);
            throw new AssertionError("Catalog-only record must not download");
        }catch(IOException ok){ok(!Files.exists(dir.resolve("should-not-exist")),"No unauthorized file request");}
        System.out.println("PASS: curated metadata in two scripts, catalog only, three public files pinned by ID/size/content, separate limits");
        if(args.length>1){
            Path delivered=dir.resolve("fridays-live.pdf");
            LocBooks.download(fridays,delivered.toFile(),()->false);
            file(fridays,delivered);
            System.out.println("LIVE: "+fridays.catalog()+" "+fridays.delivery()+" "+fridays.bytes+" bytes");
        }
    }
}
