package org.retrophone.research;

import org.json.*;
import java.io.IOException;
import java.util.*;

public final class GlobalSearchCheck{
 static void ok(boolean value,String why){if(!value)throw new AssertionError(why);}
 public static void main(String[] args)throws Exception{
  ok(GlobalSearch.wikiLanguage("Երևան").equals("hy"),"Armenian Wikipedia");
  ok(GlobalSearch.wikiLanguage("Никола Тесла").equals("ru"),"Russian Wikipedia");
  ok(GlobalSearch.wikiLanguage("Nokia").equals("en"),"English Wikipedia");
  ok(GlobalSearch.browserUrl("cats & dogs").endsWith("cats+%26+dogs"),"URL encoding");
  List<GlobalSearch.Hit> wiki=GlobalSearch.search("Հայաստան & Երևան",GlobalSearch.Mode.WIKI,url->{
      ok(url.getHost().equals("hy.wikipedia.org")&&url.getQuery().contains("%26"),"Fixed host and encoded query");
      return new JSONObject("{\"query\":{\"pages\":[{\"title\":\"Second\",\"pageid\":9,\"index\":2},{\"title\":\"First\",\"pageid\":7,\"index\":1,\"extract\":\"Actual explanation\"}]}}");
  });
  ok(wiki.get(0).url.equals("https://hy.wikipedia.org/?curid=7")&&wiki.get(0).excerpt.equals("Actual explanation"),"Search order and canonical source");
  List<GlobalSearch.Hit> lib=GlobalSearch.search("Alice",GlobalSearch.Mode.LIBRARY,url->{
      ok(url.getHost().equals("openlibrary.org"),"Fixed Open Library host");
      return new JSONObject("{\"docs\":[{\"key\":\"/works/OL138052W\",\"title\":\"Alice\",\"first_publish_year\":1865},{\"key\":\"https://bad.invalid\",\"title\":\"Discard\"}]}");
  });
  ok(lib.size()==1&&lib.get(0).excerpt.contains("не полный текст"),"Metadata clearly distinct");
  List<GlobalSearch.Hit> papers=GlobalSearch.search("physics",GlobalSearch.Mode.PAPER,url->{
      ok(url.getHost().equals("api.crossref.org"),"Fixed Crossref source");
      return new JSONObject("{\"status\":\"ok\",\"message\":{\"items\":[{\"DOI\":\"10.1000/a?b\",\"title\":[\"Some work\"]}]}}");
  });
  ok(papers.get(0).url.equals("https://doi.org/10.1000/a%3Fb"),"DOI safely encoded");
  try{GlobalSearch.search("book",GlobalSearch.Mode.WIKI,url->new JSONObject("{\"error\":{}}"));throw new AssertionError("Expected failed provider");}
  catch(IOException expected){}
  System.out.println("PASS: open-source routing, 3 wiki languages, encoding, metadata labels and provider failures.");
  if(args.length>0){
    for(String text:Arrays.asList("Նիկոլա Տեսլա","Никола Тесла","Nokia 9000 Communicator")){
       List<GlobalSearch.Hit> actual=GlobalSearch.search(text,GlobalSearch.Mode.WIKI);
       ok(!actual.isEmpty()&&!actual.get(0).excerpt.isEmpty(),"live encyclopedic passage "+text);
       System.out.println("LIVE wiki "+actual.get(0).title+" · "+actual.get(0).url);
    }
    List<GlobalSearch.Hit> books=GlobalSearch.search("Alice Adventures Wonderland",GlobalSearch.Mode.LIBRARY);
    List<GlobalSearch.Hit> articles=GlobalSearch.search("digital cellular radio propagation",GlobalSearch.Mode.PAPER);
    ok(!books.isEmpty()&&!articles.isEmpty(),"Live records absent");
    System.out.println("LIVE book "+books.get(0).title+" · "+books.get(0).url);
    System.out.println("LIVE article "+articles.get(0).title+" · "+articles.get(0).url);
  }
 }
}
