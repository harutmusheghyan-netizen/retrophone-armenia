package org.retrophone.research;

import java.io.*;
import java.util.*;

/** A catalog query means discovery only. Never downloads an edition or claims a passage was read. */
final class BookCatalogs {
    static final int MAX_PER_SOURCE=3;
    enum Source{
        GUTENBERG("Project Gutenberg",true),WIKISOURCE("Викитека",false),
        ARCHIVE("Internet Archive",false),GALLICA("Gallica (BnF)",false),
        LOC("Подборка Библиотеки Конгресса",true),ARMENIAN("Армянские рукописи",true),DNB("Немецкая национальная библиотека",false);
        final String label;final boolean local;
        Source(String label,boolean local){this.label=label;this.local=local;}
    }
    static final class Hit{
        final String title,note,url;
        final Object item;
        Hit(String title,String note,String url,Object item){
            this.title=title;this.note=note;this.url=url;this.item=item;
        }
    }
    enum Status{FOUND,EMPTY,UNAVAILABLE,CANCELLED}
    static final class Result{
        final Source source;final Status status;final List<Hit> hits;
        final boolean more;
        Result(Source source,Status status,List<Hit> hits,boolean more){
            this.source=source;this.status=status;this.hits=Collections.unmodifiableList(new ArrayList<>(hits));this.more=more;
        }
    }
    interface Asset{InputStream open(String name)throws IOException;}
    interface Lookup{List<Hit> lookup(Source s,String query)throws Exception;}
    static String query(String typed){
        String q=typed==null?"":typed.trim();
        if(q.length()>180||ReaderCore.terms(q,1).isEmpty())throw new IllegalArgumentException("Введите название, автора или шифр до 180 символов.");
        return q;
    }
    static Result get(Source s,String q,Asset assets){return collect(s,q,(source,title)->lookup(source,title,assets));}
    static Result collect(Source s,String q,Lookup lookup){
        if(Thread.currentThread().isInterrupted())return new Result(s,Status.CANCELLED,Collections.emptyList(),false);
        try{
            List<Hit> entries=lookup.lookup(s,query(q));
            if(Thread.currentThread().isInterrupted())return new Result(s,Status.CANCELLED,Collections.emptyList(),false);
            List<Hit> hits=new ArrayList<>();Set<String> seen=new HashSet<>();boolean more=false;
            for(Hit h:entries){
                if(h==null||h.title==null||h.title.trim().isEmpty())continue;
                // Dedup only within one catalog and by exact item, not by the work's title.
                String key=h.url==null||h.url.isEmpty()?h.title+"\n"+h.note:h.url;
                if(!seen.add(key))continue;
                if(hits.size()>=MAX_PER_SOURCE){more=true;break;}
                hits.add(h);
            }
            return new Result(s,hits.isEmpty()?Status.EMPTY:Status.FOUND,hits,more);
        }catch(Exception e){
            Status status=Thread.currentThread().isInterrupted()?Status.CANCELLED:Status.UNAVAILABLE;
            return new Result(s,status,Collections.emptyList(),false);
        }
    }
    private static List<Hit> lookup(Source source,String q,Asset assets)throws Exception{
        List<Hit> hits=new ArrayList<>();
        switch(source){
            case GUTENBERG:
                try(InputStream in=assets.open(GutenbergBooks.INDEX)){
                    for(GutenbergBooks.Book b:GutenbergBooks.discover(in,q))
                        hits.add(new Hit(b.title,"Издание №"+b.id+suffix(b.author)+" · доступ к TXT проверяется отдельно",b.url(),b));
                }
                break;
            case WIKISOURCE:
                for(GlobalSearch.Hit h:GlobalSearch.search(q,GlobalSearch.Mode.BOOKS))
                    if(h.work!=null)hits.add(new Hit(h.title,"Произведение или раздел · можно искать фразу внутри",h.url,h.work));
                break;
            case ARCHIVE:
                for(InternetArchiveBooks.Item i:InternetArchiveBooks.search(q))
                    hits.add(new Hit(i.title,"Карточка издания"+suffix(i.author)+" · открытые файлы проверяются отдельно",i.url(),i));
                break;
            case GALLICA:
                for(GallicaBooks.Book b:GallicaBooks.search(new GallicaBooks.Query(q,"","")).books)
                    hits.add(new Hit(b.title,"Карточка Gallica"+suffix(b.date)+" · OCR-поиск отдельно",b.url(),b));
                break;
            case LOC:
                for(LocBooks.Item i:LocBooks.search(q))
                    hits.add(new Hit(i.title,(i.downloadable()?"Проверенный PDF · ":"Карточка · ")+i.shortInfo,i.catalog(),i));
                break;
            case DNB:
                for(DnbBooks.Item b:DnbBooks.search(q))
                    hits.add(new Hit(b.title,b.note(),b.url(),b));
                break;
            case ARMENIAN:
                try(InputStream in=assets.open(ArmenianArchive.ASSET)){
                    for(ArmenianArchive.Card i:ArmenianArchive.search(in,q))
                        hits.add(new Hit(i.title.isEmpty()?i.mark:i.title,"Шифр "+i.mark+suffix(i.location)+" · карточка рукописи",i.url,i));
                }
                break;
        }
        return hits;
    }
    private static String suffix(String s){return s==null||s.isEmpty()?"":" · "+s;}
}
