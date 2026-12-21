package org.retrophone.research;

import java.io.*;
import java.util.*;

/** Two independent, bounded searches. Catalog entries never count as quotes. */
final class UnifiedBooks {
    enum Kind { QUOTE, NO_MATCH, UNAVAILABLE }
    enum Source {
        WIKI("Викитека"), GUTENBERG("Project Gutenberg");
        final String label;
        Source(String label){this.label=label;}
    }
    static final class Request {
        final String title,phrase;
        Request(String title,String phrase){
            if(!valid(title,200)||!valid(phrase,150))throw new IllegalArgumentException("Нужны название и фраза.");
            this.title=title.trim();this.phrase=phrase.trim();
        }
        private static boolean valid(String s,int max){return s!=null&&s.trim().length()<=max&&!ReaderCore.terms(s,1).isEmpty();}
    }
    static final class Entry {
        final String title,where,quote,url;
        final Kind kind;
        final GutenbergBooks.Book offline;
        Entry(String title,String where,String quote,String url,Kind kind){
            this(title,where,quote,url,kind,null);
        }
        Entry(String title,String where,String quote,String url,Kind kind,GutenbergBooks.Book offline){
            this.title=title;this.where=where;this.quote=quote;this.url=url;this.kind=kind;this.offline=offline;
        }
    }
    static final class Report {
        final Source source;
        final List<Entry> entries;
        final boolean discoveryFailed,limited;
        Report(Source source,List<Entry> entries,boolean discoveryFailed,boolean limited){
            this.source=source;this.entries=Collections.unmodifiableList(new ArrayList<>(entries));
            this.discoveryFailed=discoveryFailed;this.limited=limited;
        }
        int quotes(){int n=0;for(Entry e:entries)if(e.kind==Kind.QUOTE)n++;return n;}
    }
    interface Lookup<T>{List<T> find(String title)throws Exception;}
    interface Read<T>{List<Entry> read(T book,String phrase)throws Exception;}
    interface BookLabel<T>{Entry label(T book,Kind kind);}
    interface Index{InputStream open()throws IOException;}

    static Report wiki(Request q)throws InterruptedIOException{
        return wiki(q,GlobalSearch::fetch);
    }
    static Report wiki(Request q,GlobalSearch.Transport transport)throws InterruptedIOException{
        return run(Source.WIKI,q,title->{
            List<WikisourceBooks.Work> out=new ArrayList<>();
            for(GlobalSearch.Hit h:WikisourceBooks.discover(title,transport))if(h.work!=null)out.add(h.work);
            return out;
        },(b,phrase)->{
            List<Entry> out=new ArrayList<>();
            for(WikisourceBooks.Passage p:WikisourceBooks.searchInside(b,phrase,transport)){
                if(out.size()==2)break;
                out.add(new Entry(b.title,p.chapter,p.text,p.url,Kind.QUOTE));
            }
            return out;
        },(b,k)->new Entry(b.title,"","",b.url(),k));
    }
    static Report gutenberg(Request q,Index index)throws InterruptedIOException{
        return gutenberg(q,index,GutenbergBooks::download);
    }
    interface TextLoader{String load(GutenbergBooks.Book book)throws IOException;}
    static Report gutenberg(Request q,Index index,TextLoader text)throws InterruptedIOException{
        return run(Source.GUTENBERG,q,title->{
            try(InputStream in=index.open()){return GutenbergBooks.discover(in,title);}
        },(b,phrase)->{
            List<Entry> out=new ArrayList<>();
            for(GutenbergBooks.Passage p:GutenbergBooks.search(text.load(b),phrase)){
                if(out.size()==2)break;
                out.add(new Entry(b.title,"Издание №"+b.id+" · абзац "+p.paragraph,p.text,b.url(),Kind.QUOTE,out.isEmpty()?b:null));
            }
            return out;
        },(b,k)->new Entry(b.title,"Издание №"+b.id,"",b.url(),k));
    }
    static <T> Report run(Source source,Request q,Lookup<T> lookup,Read<T> read,BookLabel<T> label)throws InterruptedIOException{
        List<Entry> out=new ArrayList<>();
        List<T> candidates;
        checkCancelled();
        try{candidates=lookup.find(q.title);}
        catch(Exception e){checkCancelled();return new Report(source,out,true,false);}
        boolean limited=candidates.size()>2;
        Set<String> cited=new HashSet<>();
        for(int i=0;i<Math.min(2,candidates.size());i++){
            checkCancelled();
            T book=candidates.get(i);
            try{
                List<Entry> proof=read.read(book,q.phrase);
                if(proof.isEmpty())out.add(label.label(book,Kind.NO_MATCH));
                else for(Entry entry:proof)if(cited.add(entry.url+"\n"+entry.where))out.add(entry);
            }catch(Exception e){checkCancelled();out.add(label.label(book,Kind.UNAVAILABLE));}
        }
        checkCancelled();
        return new Report(source,out,false,limited);
    }
    private static void checkCancelled()throws InterruptedIOException{
        if(Thread.currentThread().isInterrupted())throw new InterruptedIOException("Поиск отменён.");
    }
}
