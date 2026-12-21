package org.retrophone.research;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import javax.net.ssl.HttpsURLConnection;
import org.json.*;

final class GlobalSearch {
    enum Mode {
        WIKI("Википедия", "Справочная статья"),
        BOOKS("Викитека", "Открытый текст"),
        GUTENBERG("Project Gutenberg", "Каталог текстовых изданий"),
        LIBRARY("Open Library", "Карточка книги"),
        PAPER("Crossref", "Библиографическая запись");
        final String source,kind;
        Mode(String source,String kind){this.source=source;this.kind=kind;}
    }
    static final class Hit{
        final String title,excerpt,url;final int rank;final WikisourceBooks.Work work;final InternetArchiveBooks.Item archive;
        Hit(String title,String excerpt,String url,int rank){this(title,excerpt,url,rank,null);}
        Hit(String title,String excerpt,String url,int rank,WikisourceBooks.Work work){
            this(title,excerpt,url,rank,work,null);
        }
        static Hit archive(InternetArchiveBooks.Item edition,String note,int rank){
            return new Hit(edition.title,note,edition.url(),rank,null,edition);
        }
        private Hit(String title,String excerpt,String url,int rank,WikisourceBooks.Work work,InternetArchiveBooks.Item archive){
            this.title=clean(title,240);this.excerpt=clean(excerpt,305);this.url=url;this.rank=rank;this.work=work;this.archive=archive;
        }
    }
    interface Transport { JSONObject get(URL url)throws IOException,JSONException; }
    private static String clean(String s,int limit){
        if(s==null)return "";
        return ReaderCore.clip(s.replaceAll("[\\p{Cntrl}\\p{Cf}]"," ").replaceAll("\\s+"," ").trim(),limit);
    }
    static String enc(String q){
        try{return URLEncoder.encode(q,"UTF-8");}catch(UnsupportedEncodingException e){throw new AssertionError(e);}
    }
    static String wikiLanguage(String q){
        if(q.codePoints().anyMatch(c->c>=0x0530&&c<=0x058f))return "hy";
        if(q.codePoints().anyMatch(c->c>=0x0400&&c<=0x052f))return "ru";
        return q.codePoints().anyMatch(Character::isLetter)?"en":"ru";
    }
    static boolean exactDoi(String q){return q.matches("10\\.[0-9]{4,9}/[^\\s]{1,180}");}
    static String browserUrl(String q){return "https://www.google.com/search?q="+enc(checked(q));}
    private static String checked(String q){
        if(q==null||q.trim().isEmpty()||q.length()>320)throw new IllegalArgumentException("Введите запрос до 320 символов.");
        return q.trim();
    }
    static List<Hit> search(String input,Mode mode)throws IOException,JSONException{return search(input,mode,GlobalSearch::fetch);}
    static List<Hit> search(String input,Mode mode,Transport transport)throws IOException,JSONException{
        String q=checked(input),escaped=enc(q),lang=wikiLanguage(q);
        if(mode==Mode.GUTENBERG)throw new IllegalArgumentException("Use local Gutenberg catalog");
        if(mode==Mode.BOOKS)return WikisourceBooks.discover(q,transport);
        String base="";
        URL endpoint;
        boolean doiLookup=mode==Mode.PAPER && exactDoi(q);
        switch(mode){
            case LIBRARY:
                endpoint=new URL("https://openlibrary.org/search.json?limit=5&fields=key,title,author_name,first_publish_year&q="+escaped);
                break;
            case PAPER:
                endpoint=doiLookup ? new URL("https://api.crossref.org/works/"+escaped.replace("+","%20")) :
                    new URL("https://api.crossref.org/works?rows=5&select=DOI,title,published,publisher&query.bibliographic="+escaped);
                break;
            default:
                base="https://"+lang+".wikipedia.org";
                endpoint=new URL(base+"/w/api.php?action=query&generator=search&gsrnamespace=0&gsrlimit=4&prop=extracts&exintro=1&explaintext=1&exlimit=4&exchars=300&format=json&formatversion=2&gsrsearch="+escaped);
        }
        JSONObject document;
        try{document=transport.get(endpoint);}
        catch(FileNotFoundException e){if(doiLookup)return Collections.emptyList();throw e;}
        if(document.has("error")||(mode==Mode.PAPER&&!"ok".equals(document.optString("status"))))throw new IOException("Источник вернул ошибку.");
        List<Hit> out=new ArrayList<>();
        if(mode==Mode.WIKI){
            JSONObject data=document.optJSONObject("query");
            JSONArray hits=data==null?null:data.optJSONArray("pages");
            if(hits!=null)for(int i=0;i<Math.min(5,hits.length());i++){
                JSONObject h=hits.optJSONObject(i);if(h==null||h.optLong("pageid")<=0||h.optString("title").trim().isEmpty())continue;
                out.add(new Hit(h.optString("title"),h.optString("extract"),base+"/?curid="+h.optLong("pageid"),h.optInt("index",i+1)));
            }
            out.sort(Comparator.comparingInt(x->x.rank));
        } else if(mode==Mode.LIBRARY){
            JSONArray hits=document.optJSONArray("docs");
            if(hits!=null)for(int i=0;i<Math.min(5,hits.length());i++){
                JSONObject h=hits.optJSONObject(i);if(h==null)continue;
                String key=h.optString("key"),title=h.optString("title");
                if(!key.matches("/works/OL[0-9]+W")||title.trim().isEmpty())continue;
                JSONArray authors=h.optJSONArray("author_name");String author=authors==null?"":authors.optString(0,"");
                int year=h.optInt("first_publish_year",0);
                String info=(author.isEmpty()?"":author+" · ")+(year>0?year+" · ":"")+"Запись каталога, не полный текст";
                out.add(new Hit(title,info,"https://openlibrary.org"+key,i));
            }
        } else {
            JSONObject message=document.optJSONObject("message");JSONArray hits=message==null?null:doiLookup?new JSONArray().put(message):message.optJSONArray("items");
            if(hits!=null)for(int i=0;i<Math.min(5,hits.length());i++){
                JSONObject h=hits.optJSONObject(i);if(h==null)continue;
                JSONArray titles=h.optJSONArray("title");String title=titles==null?"":titles.optString(0,"");
                String doi=h.optString("DOI");
                if(title.trim().isEmpty()||!doi.matches("10\\.[0-9]{4,9}/[^\\s]{1,180}"))continue;
                if(doiLookup&&!q.equalsIgnoreCase(doi))continue;
                int split=doi.indexOf('/');
                String url="https://doi.org/"+doi.substring(0,split+1)+enc(doi.substring(split+1)).replace("+","%20");
                out.add(new Hit(title,h.optString("publisher")+" · DOI: "+doi,url,i));
            }
        }
        return Collections.unmodifiableList(out);
    }
    static JSONObject fetch(URL url)throws IOException,JSONException{
        if(!"https".equals(url.getProtocol())||!Arrays.asList("ru.wikipedia.org","hy.wikipedia.org","en.wikipedia.org","hy.wikisource.org","ru.wikisource.org","en.wikisource.org","openlibrary.org","api.crossref.org").contains(url.getHost())||url.getUserInfo()!=null||url.getPort()!=-1)throw new IOException("Неизвестный источник.");
        HttpsURLConnection c=(HttpsURLConnection)url.openConnection();
        c.setRequestMethod("GET");c.setConnectTimeout(6500);c.setReadTimeout(7500);
        c.setInstanceFollowRedirects(false);c.setUseCaches(false);
        c.setRequestProperty("Accept","application/json");c.setRequestProperty("Accept-Encoding","identity");
        c.setRequestProperty("User-Agent","RetroPhoneResearchAndroid/0.1.4 (https://github.com/harutmusheghyan-netizen/retrophone-armenia)");
        try{
            int status=c.getResponseCode();
            if(status==404&&"api.crossref.org".equals(url.getHost())&&url.getPath().startsWith("/works/"))
                throw new FileNotFoundException("DOI не найден.");
            if(status!=200)throw new IOException("Сервис временно недоступен.");
            try(InputStream in=c.getInputStream()){
                return new JSONObject(new String(ReaderCore.bounded(in,url.getHost().endsWith(".wikisource.org")?900_000:256_000),StandardCharsets.UTF_8));
            }
        }finally{c.disconnect();}
    }
}
