package org.retrophone.research;

import android.content.Context;
import java.io.*;
import java.net.*;
import java.nio.file.*;
import java.util.*;

/** Separate desktop-process rehearsal using the production library and backed-up archive. */
public final class ReleaseOfflineCheck {
    static final String ARM="Վերջին փորձնական էջը";
    static final String ALICE="Curiouser";
    private static void ok(boolean p,String why){if(!p)throw new AssertionError(why);}
    private static String phrase(LibraryStore.Hit h){return h.body;}
    public static void main(String[] a)throws Exception{
        Class.forName("org.sqlite.JDBC");
        if(a[0].equals("receive"))receive(a);
        else send(a);
    }
    private static Context context(String db,String assets)throws Exception{
        Path root=Files.createDirectories(Paths.get(db));
        return new Context(root.toFile(),new File(assets));
    }
    private static void send(String[] a)throws Exception{
        Context ctx=context(a[1],a[2]);
        LibraryStore db=new LibraryStore(ctx);
        File alice=new File(a[3]), scan=new File(a[4]);
        String aliceId=ReaderCore.digest(alice);
        ReaderCore.Book b=PdfBook.read(ctx,alice,"Alice's Adventures in Wonderland",p->{});
        db.add(aliceId,new ReaderCore.Book("Alice's Adventures in Wonderland",b.format,
            "https://archive.org/details/AlicesAdventuresInWonderland",b.pieces,b.totalPages));
        LibraryStore.Hit first=db.search(ALICE,aliceId).get(0);
        ok(first.number==10,"Expected exact Alice scan location");
        db.bookmark(first,phrase(first));
        File root=new File(ctx.getCacheDir(),"ocr");
        PdfCheckpoint job=PdfCheckpoint.stage(root,scan,"Հայկական փորձնական շտեմարան","hye","",()->false);
        boolean[] stop={false};
        try{PdfBook.resume(ctx,job,(p,n)->{if(p==4)stop[0]=true;},()->stop[0]);throw new AssertionError("Expected pause");}
        catch(InterruptedIOException expected){}
        PdfCheckpoint resumed=PdfCheckpoint.open(root);
        int already=resumed.doneCount();
        ok(already>=3&&already<=4,"Progress written before resumption");
        List<Integer> pages=new ArrayList<>();
        b=PdfBook.resume(ctx,resumed,(p,n)->pages.add(p),()->false);
        ok(!pages.isEmpty()&&pages.get(0)==already+1&&b.totalPages==24,"Resume from first unfinished physical page");
        String armId=ReaderCore.digest(scan);
        db.add(armId,b);PdfCheckpoint.remove(root);
        LibraryStore.Hit arm=db.search(ARM,armId).get(0);
        ok(arm.number==24&&arm.method.equals("OCR · hye"),"Actual Armenian text and last page preserved");
        db.bookmark(arm,phrase(arm));
        try(OutputStream out=new FileOutputStream(a[5])){
            LibraryStore.TransferStats report=db.exportCopy(out,()->false);
            ok(report.addedBooks==2&&report.marks==2,"Two books and two bookmarks in portable archive");
        }
        System.out.println("PASS sender: public PDF p.10 and resumed Armenian scan p.24 bookmarked and exported");
    }
    private static void receive(String[] a)throws Exception{
        ProxySelector.setDefault(new ProxySelector(){
            public List<Proxy> select(URI u){throw new AssertionError("Network used in offline test: "+u.getScheme());}
            public void connectFailed(URI u,SocketAddress address,IOException e){throw new AssertionError("Network attempted");}
        });
        LibraryStore db=new LibraryStore(context(a[1],a[2]));
        String local=String.join("",Collections.nCopies(64,"d"));
        db.add(local,new ReaderCore.Book("Не удалять · тест","TXT","",
            Collections.singletonList(new ReaderCore.Piece(1,"section","","this is an existing local book","")),0));
        File archive=new File(a[3]);
        try(InputStream f=new FileInputStream(archive)){
            LibraryStore.TransferStats r=db.restoreCopy(f,()->false);
            ok(r.addedBooks==2&&r.marks==2,"All restored data arrived without search/OCR network");
        }
        try(InputStream f=new FileInputStream(archive)){
            LibraryStore.TransferStats r=db.restoreCopy(f,()->false);
            ok(r.addedBooks==0&&r.skippedBooks==2&&r.marks==0,"Restore twice without duplicates");
        }
        ok(db.books().size()==3&&db.marks().size()==2,"Existing book retained");
        ok(db.search("existing local book",local).size()==1,"Existing index retained");
        ok(db.search(ALICE,null).stream().anyMatch(h->h.number==10&&h.source.contains("archive.org")),"Offline Alice search and source");
        ok(db.search(ARM,null).stream().anyMatch(h->h.number==24&&h.method.equals("OCR · hye")),"Offline Armenian search and OCR marker");
        ok(db.marks().stream().anyMatch(m->m.number==24&&m.body.contains(ARM)),"Armenian bookmark");
        ok(db.marks().stream().anyMatch(m->m.number==10&&m.source.contains("archive.org")),"Alice bookmark");
        System.out.println("PASS receiver (no network): both exact pages and bookmarks, plus existing book, no duplicates");
    }
}
