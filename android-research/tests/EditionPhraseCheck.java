package org.retrophone.research;

import android.content.Context;
import java.io.*;
import java.nio.file.*;
import java.util.*;

public final class EditionPhraseCheck {
    private static void ok(boolean value,String detail){if(!value)throw new AssertionError(detail);}
    public static void main(String[] args)throws Exception{
        Class.forName("org.sqlite.JDBC");
        Path work=Files.createTempDirectory(Paths.get(args[0]),"edition-");
        Context ctx=new Context(work.toFile(),new File(args[1]));
        LibraryStore library=new LibraryStore(ctx);
        String decoy=String.join("",Collections.nCopies(64,"a"));
        String armenian=String.join("",Collections.nCopies(64,"b"));
        library.add(decoy,new ReaderCore.Book("Не то издание","PDF","",
                Collections.singletonList(new ReaderCore.Piece(3,"page","","Curiouser and curiouser","")),6));
        library.add(armenian,new ReaderCore.Book("Թեստային գիրք","PDF","",
                Arrays.asList(new ReaderCore.Piece(21,"page","","Վերջին փորձնական էջը, բացվեց։","OCR · hye"),
                    new ReaderCore.Piece(22,"page","","Վերջին նոր փորձնական էջը։","OCR · hye"),
                    new ReaderCore.Piece(24,"page","","փորձնական Վերջին էջը։","OCR · hye")),24));
        List<LibraryStore.Hit> hy=library.phrase("ՎԵՐՋԻՆ փորձնական էջը",armenian);
        ok(hy.size()==1&&hy.get(0).number==21&&hy.get(0).method.equals("OCR · hye"),"Exact Armenian word order, OCR and page preserved");
        ok(library.phrase("Curiouser and curiouser",armenian).isEmpty(),"Another edition has that phrase, not this one");
        ok(library.phrase("Curiouser and curiouser",null).isEmpty(),"No accidental unscoped search");
        ok(library.phrase("\u2014",armenian).isEmpty(),"No punctuation-only match");
        String direct="https://archive.org/download/AlicesAdventuresInWonderland/alice-in-wonderland.pdf";
        ok(InternetArchiveBooks.pdfPageSource(direct,10).equals(direct+"#page=10"),"Physical page link for exact PDF");
        ok(InternetArchiveBooks.pdfPageSource("https://archive.org/details/Alice",10).isEmpty(),"No page claim on a catalog URL");
        ok(InternetArchiveBooks.pdfPageSource(direct.replace("archive.org","archive.org.example.org"),10).isEmpty(),"Exact source host");
        ok(InternetArchiveBooks.pdfPageSource(direct+"?x=1",10).isEmpty(),"No modified download URL");
        ok(InternetArchiveBooks.pdfPageSource(direct,0).isEmpty(),"No impossible page");
        InternetArchiveBooks.Item open=new InternetArchiveBooks.Item(InternetArchiveBooks.DEMO,"Alice’s Adventures in Wonderland","Lewis Carroll");
        GlobalSearch.Hit adaptive=GlobalSearch.Hit.archive(open,"Карточка",0);
        ok(adaptive.archive==open&&adaptive.url.equals(open.url()),"Adaptive result preserves exact edition identity");
        if(args.length>2&&args[2].equals("--live")){
            List<InternetArchiveBooks.Resource> options=InternetArchiveBooks.options(adaptive.archive);
            InternetArchiveBooks.Resource pdf=options.stream().filter(f->f.kind.equals("PDF")).findFirst().orElseThrow(AssertionError::new);
            ok(InternetArchiveBooks.options(new InternetArchiveBooks.Item("bwb_P7-BVT-654","Not open","")).isEmpty(),"Restricted archive edition remains card only");
            File copy=work.resolve("alice.pdf").toFile();
            InternetArchiveBooks.download(adaptive.archive,pdf,copy,()->false);
            ReaderCore.Book data=PdfBook.read(ctx,copy,open.title,p->{});
            String id=ReaderCore.digest(copy);
            ok(library.add(id,new ReaderCore.Book(open.title,data.format,pdf.url().toExternalForm(),data.pieces,data.totalPages)),"Saved that exact PDF");
            copy.delete();
            List<LibraryStore.Hit> hits=library.phrase("Curiouser and curiouser",id);
            ok(hits.size()==1&&hits.get(0).number==10&&hits.get(0).bookId.equals(id),"Online edition → offline SQLite → exact page 10");
            ok(hits.get(0).source.equals(direct),"Citation pins the same source file");
            System.out.println("LIVE: "+ InternetArchiveBooks.pdfPageSource(hits.get(0).source,hits.get(0).number));
        }
        System.out.println("PASS: edition identity, literal phrase, no cross-edition results, exact file link.");
    }
}
