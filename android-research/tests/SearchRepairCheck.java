package org.retrophone.research;
import java.io.*;
import java.util.*;
import org.json.*;
public final class SearchRepairCheck{
 static void ok(boolean b,String message){if(!b)throw new AssertionError(message);}
 public static void main(String[] argv)throws Exception{
  ok(SearchQuery.matchesTitle("Алиса","Алиса в Стране чудес","Alice Adventures Wonderland"),"Russian title");
  ok(SearchQuery.matchesTitle("Alice in Wonderland","Алиса","Alice Adventures in Wonderland"),"English alias");
  ok(SearchQuery.matchesTitle("Ալիսը","Алиса","Ալիսը հրաշքների աշխարհում"),"Armenian alias");
  ok(!SearchQuery.matchesTitle("Другая книга","Алиса","Alice"),"No unrelated title");
  Set<String> pages=new HashSet<>();
  ok(SearchQuery.uniquePage(pages,"A","page",6),"First page");
  ok(!SearchQuery.uniquePage(pages,"A","page",6),"Duplicate fragment removed");
  ok(SearchQuery.uniquePage(pages,"B","page",6),"Different book retained");
  ok(SearchQuery.build("!?",null)==null,"Empty query");
  SearchQuery global=SearchQuery.build("Curiouser and curiouser",null),scoped=SearchQuery.build("Curiouser and curiouser","bookA");
  ok(global.sql.startsWith("SELECT")&&scoped.args[scoped.args.length-1].equals("bookA"),"Android-compatible query and scoped binding");
  System.out.println(new JSONObject().put("globalSql",global.sql).put("globalArgs",global.args).put("scopedSql",scoped.sql).put("scopedArgs",scoped.args));
 }
}
