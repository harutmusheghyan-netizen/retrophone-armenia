package org.retrophone.research;
import java.util.*;
import org.json.*;

public final class WikisourceBooksCheck{
 static void ok(boolean v,String why){if(!v)throw new AssertionError(why);}
 public static void main(String[] args)throws Exception{
    ok(WikisourceBooks.belongs("Book (1866)","Book (1866)/Chapter 2"),"Keep selected edition");
    ok(!WikisourceBooks.belongs("Book (1866)","Book (1907)/Chapter 2"),"Do not mix editions");
    ok(!WikisourceBooks.belongs("Book","Book Encyclopedia"),"Do not match a similarly titled work");
    ok(WikisourceBooks.belongs("Book","Book (1866)/Chapter 2"),"Undated title may lead to its date edition");
    ok(WikisourceBooks.extractPassage("<nav>wrong phrase</nav><p>Chapter text</p>","wrong phrase").isEmpty(),"Navigation is not book text");
    String p=WikisourceBooks.extractPassage("<p>How doth the little crocodile?</p>","little crocodile");
    ok(p.contains("little crocodile"),"Quote must come from parsed text");
    WikisourceBooks.Work book=new WikisourceBooks.Work("en","Book (1866)",1);
    List<WikisourceBooks.Passage> proof=WikisourceBooks.searchInside(book,"little crocodile", url->{
      ok(url.getHost().equals("en.wikisource.org"),"Fixed open library host");
      if(url.getQuery().contains("list=search"))return new JSONObject("{\"query\":{\"search\":[{\"ns\":0,\"pageid\":9,\"title\":\"Other book\"},{\"ns\":0,\"pageid\":2,\"title\":\"Book (1866)/Chapter 2\"}]}}");
      if(url.getQuery().endsWith("pageid=9&disabletoc=1&disableeditsection=1"))throw new AssertionError("Must not read other work");
      if(url.getQuery().contains("pageid=2&"))return new JSONObject("{\"parse\":{\"pageid\":2,\"title\":\"Book (1866)/Chapter 2\",\"revid\":100,\"text\":\"<p>How doth the little crocodile?</p>\"}}");
      throw new java.io.IOException("Root page temporarily unavailable");
    });
    ok(proof.size()==1&&proof.get(0).url.endsWith("/100"),"Actual scoped source revision");
    System.out.println("PASS: scoped edition, literal excerpt, safe host, reference page.");
    if(args.length>0){
      List<GlobalSearch.Hit> a=GlobalSearch.search("Alice's Adventures in Wonderland",GlobalSearch.Mode.BOOKS);
      WikisourceBooks.Work known=a.stream().map(h->h.work).filter(w->w.title.contains("(1866)")&&!w.title.contains("/")).findFirst().orElseThrow(()->new AssertionError("1866 edition not found"));
      List<WikisourceBooks.Passage> result=WikisourceBooks.searchInside(known,"curiouser and curiouser");
      ok(!result.isEmpty()&&result.get(0).chapter.endsWith("/Chapter 2"),"Wrong or missing Alice chapter");
      System.out.println("LIVE "+known.title+" => "+result.get(0).chapter+" "+result.get(0).url);
      List<GlobalSearch.Hit> hy=GlobalSearch.search("Աշուն",GlobalSearch.Mode.BOOKS);
      WikisourceBooks.Work tum=hy.stream().map(h->h.work).filter(w->w.title.contains("Թումանյան")).findFirst().orElseThrow(()->new AssertionError("Tumanyan not found"));
      List<WikisourceBooks.Passage> hyResult=WikisourceBooks.searchInside(tum,"Դեղնած դաշտերին");
      ok(!hyResult.isEmpty(), "Armenian work phrase not found");
      System.out.println("LIVE "+tum.title+" => "+hyResult.get(0).url);
    }
 }
}
