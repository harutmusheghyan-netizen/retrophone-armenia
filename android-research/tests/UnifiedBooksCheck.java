package org.retrophone.research;

import java.io.*;
import java.nio.file.*;
import java.util.*;
import org.json.*;

public final class UnifiedBooksCheck {
    static void ok(boolean value,String why){if(!value)throw new AssertionError(why);}
    public static void main(String[] args)throws Exception{
        Path index=Paths.get(args[0]);
        UnifiedBooks.Request q=new UnifiedBooks.Request("Alice's Adventures in Wonderland","curiouser and curiouser");
        UnifiedBooks.Report wiki=UnifiedBooks.wiki(q,url->{
            if(url.getQuery().contains("list=prefixsearch"))
                return new JSONObject("{\"query\":{\"prefixsearch\":[{\"ns\":0,\"pageid\":11,\"title\":\"Alice's Adventures in Wonderland (1866)\"}]}}");
            if(url.getQuery().contains("list=search"))
                return new JSONObject("{\"query\":{\"search\":[{\"ns\":0,\"pageid\":99,\"title\":\"Wrong book\"},{\"ns\":0,\"pageid\":12,\"title\":\"Alice's Adventures in Wonderland (1866)/Chapter 2\"}]}}");
            if(url.getQuery().contains("pageid=12&"))
                return new JSONObject("{\"parse\":{\"pageid\":12,\"title\":\"Alice's Adventures in Wonderland (1866)/Chapter 2\",\"revid\":1012,\"text\":\"<p>Curiouser and curiouser!</p>\"}}");
            if(url.getQuery().contains("pageid=99&"))throw new AssertionError("Wrong edition accessed");
            throw new IOException("Root page unavailable");
        });
        ok(wiki.quotes()==1&&wiki.entries.get(0).url.endsWith("/1012"),"Exact verified quote");
        UnifiedBooks.Report gb=UnifiedBooks.gutenberg(q,()->Files.newInputStream(index),b->{
            if(b.id==11)throw new GutenbergBooks.Unavailable("cannot read text");
            return "Unrelated paragraph.";
        });
        ok(gb.quotes()==0&&gb.entries.stream().anyMatch(e->e.kind==UnifiedBooks.Kind.UNAVAILABLE),"Catalog is never a quote");
        ok(UnifiedBooks.wiki(q,url->{throw new IOException("offline");}).discoveryFailed,"Provider failure is distinct from no book");
        List<Integer> read=new ArrayList<>();
        UnifiedBooks.Report limited=UnifiedBooks.run(UnifiedBooks.Source.GUTENBERG,q,t->Arrays.asList(1,2,3),(n,p)->{
            read.add(n);return Collections.emptyList();
        },(n,k)->new UnifiedBooks.Entry(n.toString(),"","","",k));
        ok(limited.limited&&read.equals(Arrays.asList(1,2))&&limited.entries.get(0).kind==UnifiedBooks.Kind.NO_MATCH,"Bounded catalog candidates");
        UnifiedBooks.Report duplicates=UnifiedBooks.run(UnifiedBooks.Source.WIKI,q,t->Arrays.asList("root","same chapter"),(name,p)->
            Collections.singletonList(new UnifiedBooks.Entry(name,"Chapter 2","actual quote","https://example.org/revision/1",UnifiedBooks.Kind.QUOTE)),
            (name,k)->new UnifiedBooks.Entry(name,"","","",k));
        ok(duplicates.quotes()==1,"The same revision and chapter must not be a second quote");
        GutenbergBooks.Book alice=new GutenbergBooks.Book(11,"Alice","Carroll","en");
        String sample=String.join("\n\n",Collections.nCopies(150,"A paragraph says curiouser and curiouser."));
        ReaderCore.Book local=GutenbergBooks.forOffline(alice,sample);
        ok(local.source.endsWith("/11")&&local.pieces.size()>1&&GutenbergBooks.offlineId(alice).equals("gutenberg-v1-11"),
            "Offline source and stable identity");
        ok(local.pieces.stream().anyMatch(p->p.text.contains("curiouser and curiouser")),"Offline exact text");
        try{GutenbergBooks.forOffline(alice,String.join("",Collections.nCopies(400000,"123456")));
            throw new AssertionError("Offline limit must not silently truncate");
        }catch(GutenbergBooks.Unavailable expected){}
        System.out.println("PASS: exact citation, wrong edition rejected, catalog-only, partial provider failure, bounded work and offline transformation");
        if(args.length>1){
            UnifiedBooks.Report ws=UnifiedBooks.wiki(q);
            UnifiedBooks.Report gt=UnifiedBooks.gutenberg(q,()->Files.newInputStream(index));
            print(ws);print(gt);
            ok(ws.quotes()>0&&gt.quotes()>0,"Both sources must return a real quote for Alice");
            UnifiedBooks.Request ar=new UnifiedBooks.Request("Աշուն","Դեղնած դաշտերին");
            UnifiedBooks.Report hy=UnifiedBooks.wiki(ar);
            print(hy);ok(hy.quotes()>0,"Armenian Wikisource route must return a quotation");
            ReaderCore.Book real=GutenbergBooks.forOffline(alice,GutenbergBooks.download(alice));
            ok(real.pieces.stream().anyMatch(p->ReaderCore.folded(p.text).contains(" curiouser and curiouser ")),"Live text usable by offline index");
        }
    }
    static void print(UnifiedBooks.Report r){
        for(UnifiedBooks.Entry e:r.entries)if(e.kind==UnifiedBooks.Kind.QUOTE)
            System.out.println("LIVE "+r.source+" "+e.where+" "+e.url);
    }
}
