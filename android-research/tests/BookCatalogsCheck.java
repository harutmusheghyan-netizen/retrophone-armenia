package org.retrophone.research;

import java.io.*;
import java.nio.file.*;
import java.util.*;
import java.util.concurrent.*;

public final class BookCatalogsCheck {
    static void ok(boolean p,String why){if(!p)throw new AssertionError(why);}
    public static void main(String[] args)throws Exception{
        Path gutenberg=Paths.get(args[0]),armenian=Paths.get(args[1]);
        BookCatalogs.Asset assets=name->Files.newInputStream(name.equals(GutenbergBooks.INDEX)?gutenberg:armenian);
        BookCatalogs.Result g=BookCatalogs.get(BookCatalogs.Source.GUTENBERG,"Alice's Adventures in Wonderland",assets);
        ok(g.status==BookCatalogs.Status.FOUND&&g.hits.stream().anyMatch(h->h.url.endsWith("/11")),"Real local Gutenberg title search");
        BookCatalogs.Result a=BookCatalogs.get(BookCatalogs.Source.ARMENIAN,"Ուրբաթագիրք",assets);
        BookCatalogs.Result c=BookCatalogs.get(BookCatalogs.Source.LOC,"Ուրբաթագիրք",assets);
        ok(a.hits.get(0).url.contains("/38/19/")&&c.hits.get(0).url.endsWith("/2021666884/"),"Independent Armenian records retained");
        ok(BookCatalogs.get(BookCatalogs.Source.LOC,"no-work-has-this-name-zqzz",assets).status==BookCatalogs.Status.EMPTY,"Real empty local result");
        ExecutorService workers=Executors.newFixedThreadPool(2);
        try{
            Future<BookCatalogs.Result> failed=workers.submit(()->BookCatalogs.collect(BookCatalogs.Source.GALLICA,"book",(s,q)->{throw new IOException("outage");}));
            Future<BookCatalogs.Result> works=workers.submit(()->BookCatalogs.collect(BookCatalogs.Source.ARCHIVE,"book",(s,q)->Arrays.asList(
                new BookCatalogs.Hit("Edition A","Catalog","https://archive.org/details/edition-a",null),
                new BookCatalogs.Hit("Duplicate edition A","Catalog","https://archive.org/details/edition-a",null),
                new BookCatalogs.Hit("Edition A","Reprint","https://archive.org/details/edition-b",null),
                new BookCatalogs.Hit("Edition C","Catalog","https://archive.org/details/edition-c",null),
                new BookCatalogs.Hit("Edition D","Catalog","https://archive.org/details/edition-d",null))));
            BookCatalogs.Result result=works.get();
            ok(failed.get().status==BookCatalogs.Status.UNAVAILABLE&&result.status==BookCatalogs.Status.FOUND,"One provider failure must not break other results");
            ok(result.hits.size()==3&&result.more&&result.hits.get(1).url.endsWith("edition-b"),"Same name is not duplicate if edition ID differs; bounded listing");
        }finally{workers.shutdownNow();}
        Thread.currentThread().interrupt();
        ok(BookCatalogs.collect(BookCatalogs.Source.GALLICA,"book",(s,q)->{throw new AssertionError("Cancelled request should not contact provider");}).status==BookCatalogs.Status.CANCELLED,"Cancel before access");
        Thread.interrupted();
        System.out.println("PASS: Armenian and English titles, local catalogs, independent failure, distinct editions, result cap and cancellation");
        if(args.length>2){
            ExecutorService pool=Executors.newFixedThreadPool(3);
            try{
                Map<BookCatalogs.Source,Future<BookCatalogs.Result>> futures=new EnumMap<>(BookCatalogs.Source.class);
                for(BookCatalogs.Source s:BookCatalogs.Source.values()){
                    String q=s==BookCatalogs.Source.GALLICA?"Les Misérables":s==BookCatalogs.Source.LOC||s==BookCatalogs.Source.ARMENIAN?"Ուրբաթագիրք":"Alice's Adventures in Wonderland";
                    futures.put(s,pool.submit(()->BookCatalogs.get(s,q,assets)));
                }
                for(Map.Entry<BookCatalogs.Source,Future<BookCatalogs.Result>> f:futures.entrySet()){
                    BookCatalogs.Result r=f.getValue().get(55,TimeUnit.SECONDS);
                    System.out.println(r.source+" "+r.status+" "+r.hits.size());
                    if(!r.hits.isEmpty())System.out.println("  "+r.hits.get(0).url);
                    ok(r.status==BookCatalogs.Status.FOUND,"Expected live matches for "+r.source);
                }
            }finally{pool.shutdownNow();}
        }
    }
}
