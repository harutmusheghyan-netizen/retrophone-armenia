package org.retrophone.research;

import java.io.IOException;
import java.net.*;
import java.text.Normalizer;
import java.util.*;
import java.util.regex.*;
import org.json.*;
import org.jsoup.Jsoup;
import org.jsoup.nodes.Element;

/** Search selected public works through the language-specific Wikisource API. */
final class WikisourceBooks {
    static final class Work{
        final String language,title;final long page;
        Work(String language,String title,long page){this.language=language;this.title=title;this.page=page;}
        String url(){return base(language)+"/?curid="+page;}
    }
    static final class Passage{
        final String chapter,text,url;
        Passage(String chapter,String text,String url){this.chapter=chapter;this.text=text;this.url=url;}
    }
    private static String base(String lang){
        if(!Arrays.asList("hy","ru","en").contains(lang))throw new IllegalArgumentException("Неизвестный язык Викитеки.");
        return "https://"+lang+".wikisource.org";
    }
    private static URL api(String lang,String args)throws MalformedURLException{
        return new URL(base(lang)+"/w/api.php?format=json&formatversion=2&"+args);
    }
    private static JSONArray hits(JSONObject json,String key)throws IOException{
        if(json.has("error"))throw new IOException("Викитека вернула ошибку.");
        JSONObject q=json.optJSONObject("query");return q==null?null:q.optJSONArray(key);
    }
    static List<GlobalSearch.Hit> discover(String query,GlobalSearch.Transport transport)throws IOException,JSONException{
        String lang=GlobalSearch.wikiLanguage(query),enc=GlobalSearch.enc(query);
        JSONArray pages=hits(transport.get(api(lang,"action=query&list=prefixsearch&psnamespace=0&pslimit=8&pssearch="+enc)),"prefixsearch");
        if(pages==null||pages.length()==0)pages=hits(transport.get(api(lang,"action=query&list=search&srnamespace=0&srlimit=6&srprop=&srsearch="+enc)),"search");
        List<Work> list=new ArrayList<>();Set<Long> seen=new HashSet<>();
        if(pages!=null)for(int i=0;i<Math.min(8,pages.length());i++){
            JSONObject p=pages.optJSONObject(i);if(p==null||p.optInt("ns",-1)!=0)continue;
            long id=p.optLong("pageid");String title=p.optString("title").trim();
            if(id<1||title.isEmpty()||title.length()>240||!seen.add(id))continue;
            list.add(new Work(lang,title,id));
        }
        // Show complete works and explicit editions ahead of index/individual chapter entries.
        list.sort(Comparator.comparingInt(x->x.title.contains("/")?2:x.title.matches(".* \\(\\d{4}[^)]*\\)$")?0:1));
        List<GlobalSearch.Hit> out=new ArrayList<>();
        for(Work item:list){
            if(out.size()>=6)break;
            out.add(new GlobalSearch.Hit(item.title,"Открытое произведение или раздел. Можно искать внутри.",item.url(),out.size(),item));
        }
        return out;
    }
    static boolean belongs(String parent,String entry){
        String base=Normalizer.normalize(parent.replace('_',' '),Normalizer.Form.NFKC);
        String value=Normalizer.normalize(entry.replace('_',' '),Normalizer.Form.NFKC);
        if(value.equals(base)||value.startsWith(base+"/"))return true;
        if(!base.matches(".* \\(\\d{4}[^)]*\\)(?:/.*)?$")&&value.startsWith(base+" "))
            return value.substring(base.length()).matches(" \\(\\d{4}[a-z]?\\)(?:/.*)?");
        return false;
    }
    static String extractPassage(String html,String phrase){
        if(html==null||html.length()>830_000)return "";
        Element body=Jsoup.parse(html).body();
        body.select("script,style,noscript,nav,footer,.noprint,.ws-noexport,.mw-editsection,.reference,.references,.header,.headertemplate,#headertemplate,.mw-indicators,.pagenum,.toc,.ws-summary").remove();
        String text=Normalizer.normalize(body.text(),Normalizer.Form.NFKC);
        List<String> parts=ReaderCore.terms(phrase,40);
        // Adjacent word spans: punctuation and capitalization may differ from the typed phrase.
        Matcher words=Pattern.compile("[\\p{L}\\p{M}\\p{N}]+").matcher(Normalizer.normalize(phrase,Normalizer.Form.NFKC));
        List<String> exact=new ArrayList<>();
        while(words.find())exact.add(Pattern.quote(words.group()));
        if(parts.isEmpty()||exact.size()>40)return "";
        Pattern needle=Pattern.compile("(?<![\\p{L}\\p{M}\\p{N}])"+String.join("[^\\p{L}\\p{M}\\p{N}]+",exact)+"(?![\\p{L}\\p{M}\\p{N}])",Pattern.CASE_INSENSITIVE|Pattern.UNICODE_CASE);
        Matcher found=needle.matcher(text);
        if(!found.find())return "";
        int left=Math.max(0,found.start()-45),right=Math.min(text.length(),Math.max(found.end(),Math.min(left+260,found.end()+135)));
        return (left>0?"…":"")+text.substring(left,right)+(right<text.length()?"…":"");
    }
    private static Passage parse(Work book,long id,String phrase,GlobalSearch.Transport transport)throws IOException,JSONException{
        JSONObject j=transport.get(api(book.language,"action=parse&prop=text%7Crevid&pageid="+id+"&disabletoc=1&disableeditsection=1"));
        if(j.has("error"))return null;
        JSONObject p=j.optJSONObject("parse");if(p==null||p.optLong("pageid")!=id)return null;
        String title=p.optString("title");long rev=p.optLong("revid");
        if(rev<1||!belongs(book.title,title))return null;
        String excerpt=extractPassage(p.optString("text"),phrase);
        return excerpt.isEmpty()?null:new Passage(title,excerpt,base(book.language)+"/wiki/Special:PermanentLink/"+rev);
    }
    static List<Passage> searchInside(Work book,String input)throws IOException,JSONException{return searchInside(book,input,GlobalSearch::fetch);}
    static List<Passage> searchInside(Work book,String input,GlobalSearch.Transport transport)throws IOException,JSONException{
        String phrase=input==null?"":input.trim().replace('"',' ');
        if(book==null||book.page<1||phrase.length()>150||ReaderCore.terms(phrase,1).isEmpty())throw new IllegalArgumentException("Введите слово или фразу до 150 символов.");
        if(book.title.length()>240||book.title.indexOf('\n')>=0||book.title.indexOf('\r')>=0)throw new IllegalArgumentException("Не удалось определить название издания.");
        // Restrict the upstream query, then independently verify every returned page.
        String query="\""+phrase+"\" prefix:"+book.title;
        JSONArray candidates=hits(transport.get(api(book.language,"action=query&list=search&srnamespace=0&srlimit=6&srprop=&srsearch="+GlobalSearch.enc(query))),"search");
        LinkedHashSet<Long> ids=new LinkedHashSet<>();
        if(candidates!=null)for(int i=0;i<Math.min(6,candidates.length());i++){
            JSONObject p=candidates.optJSONObject(i);
            if(p!=null&&p.optInt("ns",-1)==0&&p.optLong("pageid")>0&&belongs(book.title,p.optString("title")))ids.add(p.optLong("pageid"));
            if(ids.size()==3)break;
        }
        ids.add(book.page);
        List<Passage> found=new ArrayList<>();IOException partial=null;
        for(long id:ids){
            if(Thread.currentThread().isInterrupted())throw new IOException("Запрос отменён.");
            try{
                Passage p=parse(book,id,phrase,transport);if(p!=null)found.add(p);
            }catch(IOException|JSONException e){partial=new IOException("Не все разделы удалось прочитать.",e);}
            if(found.size()==3)break;
        }
        if(found.isEmpty()&&partial!=null)throw partial;
        return found;
    }
}
