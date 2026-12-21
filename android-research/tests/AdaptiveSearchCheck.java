package org.retrophone.research;

import java.io.IOException;
import java.io.InterruptedIOException;
import java.net.SocketTimeoutException;
import java.util.*;

public final class AdaptiveSearchCheck {
    private static int checks;
    private static void ok(boolean good,String name){
        if(!good)throw new AssertionError(name);checks++;
    }
    private static void step(String input,int ix,AdaptiveSearch.Source source,String query){
        AdaptiveSearch.Step actual=AdaptiveSearch.plan(input).get(ix);
        ok(actual.source==source&&actual.query.equals(query),input+" got "+actual.source+" "+actual.query);
    }
    public static void main(String[] args)throws Exception{
        step("Найди книгу «Алиса в Стране чудес»",0,AdaptiveSearch.Source.TEXT,"Алиса в Стране чудес");
        step("Նայիր գիրք «Անուշ»",1,AdaptiveSearch.Source.ARCHIVE,"Անուշ");
        step("Найди книгу «Der Zauberberg»",2,AdaptiveSearch.Source.DNB,"Der Zauberberg");
        step("ISBN 9780141439518",0,AdaptiveSearch.Source.BOOK_CARD,"9780141439518");
        step("Найди книгу «Архив»",0,AdaptiveSearch.Source.TEXT,"Архив");
        step("Find a scientific paper about deep residual learning",0,AdaptiveSearch.Source.PAPER,"deep residual learning");
        step("Найди научную статью о распознавании текста",0,AdaptiveSearch.Source.PAPER,"распознавании текста");
        step("DOI 10.1038/nature14539",0,AdaptiveSearch.Source.PAPER,"10.1038/nature14539");
        ok(AdaptiveSearch.plan("DOI 10.1038/nature14539").size()==1,"No vague alternate for an exact DOI");
        step("Найди скан «Les Misérables»",0,AdaptiveSearch.Source.SCAN,"Les Misérables");
        step("Find archive «Les Misérables»",1,AdaptiveSearch.Source.ARCHIVE,"Les Misérables");
        step("Когда вышел Nokia 6600?",1,AdaptiveSearch.Source.REFERENCE,"Nokia 6600");
        step("Ի՞նչ է Արարատը",1,AdaptiveSearch.Source.REFERENCE,"Արարատը");
        ok(AdaptiveSearch.plan("Nokia 6600").size()==1,"No repeat of the same Wikipedia request");
        try{AdaptiveSearch.plan("!!!");throw new AssertionError("Invalid input accepted");}
        catch(IllegalArgumentException expected){checks++;}
        GlobalSearch.Hit hit=new GlobalSearch.Hit("Alice","Card only","https://openlibrary.org/works/OL1W",1);
        List<AdaptiveSearch.Attempt> archived=AdaptiveSearch.search("Find a book Alice",s->{
            if(s.source==AdaptiveSearch.Source.TEXT)throw new IOException("offline");
            return Collections.singletonList(hit);
        });
        ok(archived.size()==2&&archived.get(0).status==AdaptiveSearch.Status.UNAVAILABLE
                &&archived.get(1).status==AdaptiveSearch.Status.FOUND&&archived.get(1).hits.get(0)==hit,"Error plus successful fallback");
        List<AdaptiveSearch.Attempt> empty=AdaptiveSearch.search("Find a book Alice",s->{
            if(s.source==AdaptiveSearch.Source.TEXT)throw new SocketTimeoutException();
            return Collections.emptyList();
        });
        ok(empty.size()==3&&empty.get(0).status==AdaptiveSearch.Status.UNAVAILABLE
                &&empty.get(1).status==AdaptiveSearch.Status.EMPTY,"Timeout is not cancelled or empty");
        List<AdaptiveSearch.Attempt> bothEmpty=AdaptiveSearch.search("Find a book Alice",s->Collections.emptyList());
        ok(bothEmpty.size()==3&&bothEmpty.stream().allMatch(a->a.status==AdaptiveSearch.Status.EMPTY),"Three empty sources distinguished");
        List<AdaptiveSearch.Attempt> dnb=AdaptiveSearch.search("Find a book «Der Zauberberg»",s-> {
            if(s.source==AdaptiveSearch.Source.ARCHIVE)throw new IOException("temporary");
            return s.source==AdaptiveSearch.Source.DNB?Collections.singletonList(new GlobalSearch.Hit(
                    "Der Zauberberg / Thomas Mann","Карточка","https://d-nb.info/123456789",0)):Collections.emptyList();
        });
        ok(dnb.size()==3&&dnb.get(0).status==AdaptiveSearch.Status.EMPTY&&dnb.get(1).status==AdaptiveSearch.Status.UNAVAILABLE
                &&dnb.get(2).status==AdaptiveSearch.Status.FOUND&&dnb.get(2).hits.get(0).archive==null,"DNB metadata after two failed sources");
        ok(AdaptiveSearch.search("Find a book Alice",s->{
            if(s.source!=AdaptiveSearch.Source.TEXT)throw new AssertionError("Unnecessary fallback");
            return Collections.singletonList(hit);
        }).size()==1,"No fallback following a hit");
        try{
            AdaptiveSearch.search("Find a book Alice",s->{Thread.currentThread().interrupt();return Collections.emptyList();});
            throw new AssertionError("Cancellation ignored");
        }catch(InterruptedIOException expected){checks++;}
        finally{Thread.interrupted();}
        List<AdaptiveSearch.Attempt> filtered=AdaptiveSearch.search("Find a scan «Les Misérables»",s->Collections.singletonList(
                new GlobalSearch.Hit(s.source==AdaptiveSearch.Source.SCAN?"Les Misérables de Londres":"Les misérables / Victor Hugo","","https://example.org",1)));
        ok(filtered.size()==2&&filtered.get(0).status==AdaptiveSearch.Status.EMPTY
                &&filtered.get(1).status==AdaptiveSearch.Status.FOUND,"A different quoted title must not stop the fallback");
        ok(AdaptiveSearch.sameArchiveTitle("Les Miserables (1862)","Les Misérables"),"Title accents and year");
        String doi="10.1038/nature14539";
        List<GlobalSearch.Hit> exactPaper=GlobalSearch.search(doi,GlobalSearch.Mode.PAPER,url->{
            ok(url.getPath().equals("/works/10.1038%2Fnature14539"),"Direct DOI endpoint");
            return new org.json.JSONObject("{\"status\":\"ok\",\"message\":{\"DOI\":\"10.1038/nature14539\",\"title\":[\"Deep learning\"]}}");
        });
        ok(exactPaper.size()==1&&exactPaper.get(0).title.equals("Deep learning"),"DOI singleton parsed");
        ok(GlobalSearch.search(doi,GlobalSearch.Mode.PAPER,url->{throw new java.io.FileNotFoundException();}).isEmpty(),"Missing DOI");
        if(args.length>0&&args[0].equals("--live")){
            for(int i=1;i<args.length;i++){
                List<AdaptiveSearch.Attempt> report=AdaptiveSearch.search(args[i]);
                for(AdaptiveSearch.Attempt a:report)
                    System.out.println(a.step.source+" "+a.status+" "+(a.hits.isEmpty()?"":a.hits.get(0).title+" "+a.hits.get(0).url));
            }
        }
        System.out.println("PASS: "+checks+" adaptive Android search checks.");
    }
}
