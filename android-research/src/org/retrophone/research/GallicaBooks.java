package org.retrophone.research;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.regex.*;
import javax.net.ssl.HttpsURLConnection;
import org.jsoup.Jsoup;
import org.jsoup.nodes.*;
import org.jsoup.parser.Parser;

/** Official BnF SRU: searchable OCR hits and catalog records, never quote text. */
final class GallicaBooks {
    static final String ENDPOINT="https://openapi.bnf.fr/recherche/sru/gallica/1.0.0/sru";
    static final String LINK="https://gallica.bnf.fr/ark:/12148/";
    private static final Pattern ARK=Pattern.compile("https?://gallica\\.bnf\\.fr/ark:/12148/([a-z0-9]{6,30})");
    private static final long GAP=7_000_000_000L;
    private static long lastRequest=Long.MIN_VALUE;
    private static long cooldownStart, cooldownNanos;
    static final class Query {
        final String title,author,phrase;
        Query(String title,String author,String phrase){
            this.title=literal(title,200);this.author=literal(author,100);this.phrase=literal(phrase,150);
            if(this.title.isEmpty())throw new IllegalArgumentException("Введите название книги.");
        }
        boolean inText(){return !phrase.isEmpty();}
        URL url()throws MalformedURLException{
            String cql="dc.title all \""+title+"\" and dc.type all \"monographie\" and provenance adj \"bnf.fr\"";
            if(!author.isEmpty())cql+=" and dc.creator all \""+author+"\"";
            if(inText())cql+=" and ocr.quality all \"Texte disponible\" and text adj \""+phrase+"\"";
            return new URL(ENDPOINT+"?version=1.2&operation=searchRetrieve&maximumRecords=6&query="+GlobalSearch.enc(cql));
        }
    }
    static final class Book {
        final String title,author,date,ark;
        Book(String title,String author,String date,String ark){this.title=title;this.author=author;this.date=date;this.ark=ark;}
        String url(){return LINK+ark;}
    }
    static final class Result {
        final List<Book> books;
        Result(List<Book> books){this.books=Collections.unmodifiableList(books);}
    }
    static final class SlowDown extends IOException{
        SlowDown(){super("Gallica ограничила частоту запросов. Подождите немного перед повтором.");}
    }
    interface Transport{byte[] get(URL url)throws IOException;}
    static Result search(Query q)throws IOException{return search(q,GallicaBooks::get);}
    static Result search(Query q,Transport get)throws IOException{return parse(get.get(q.url()));}
    private static String literal(String s,int max){
        if(s==null)return "";
        if(s.length()>max)throw new IllegalArgumentException("Сократите запрос.");
        return s.replaceAll("[\"\\\\\\p{Cntrl}\\p{Cf}]", " ").replaceAll("\\s+"," ").trim();
    }
    private static List<Element> children(Element el,String local){
        List<Element> out=new ArrayList<>();
        for(Element child:el.children()){
            String tag=child.tagName();
            if(tag.substring(tag.lastIndexOf(':')+1).equals(local))out.add(child);
        }
        return out;
    }
    private static Element child(Element el,String name){
        List<Element> items=children(el,name);return items.isEmpty()?null:items.get(0);
    }
    private static String field(Element root,String key,int max){
        Element c=child(root,key);return c==null?"":ReaderCore.clip(c.text().trim(),max);
    }
    static Result parse(byte[] bytes)throws IOException{
        String xml=new String(bytes,StandardCharsets.UTF_8);
        if(xml.toLowerCase(Locale.ROOT).contains("<!doctype"))throw new IOException("Неподдерживаемый ответ Gallica.");
        Element root=child(Jsoup.parse(xml,"",Parser.xmlParser()),"searchRetrieveResponse");
        if(root==null||child(root,"diagnostics")!=null||!field(root,"numberOfRecords",12).matches("[0-9]+"))throw new IOException("Gallica не вернула результаты поиска.");
        List<Book> books=new ArrayList<>();Set<String> seen=new HashSet<>();
        Element list=child(root,"records");
        if(list!=null)for(Element record:children(list,"record")){
            Element data=child(record,"recordData");if(data==null)continue;
            Element dc=child(data,"dc");if(dc==null)continue;
            String title=field(dc,"title",240);if(title.isEmpty())continue;
            String ark="";
            for(Element id:children(dc,"identifier")){
                Matcher m=ARK.matcher(id.text().trim());
                if(m.matches()){ark=m.group(1);break;}
            }
            if(ark.isEmpty()||!seen.add(ark))continue;
            String a=field(dc,"creator",140);
            books.add(new Book(title,a.isEmpty()?field(dc,"contributor",140):a,field(dc,"date",40),ark));
            if(books.size()==6)break;
        }
        return new Result(books);
    }
    private static synchronized void beforeGet()throws SlowDown{
        long time=System.nanoTime();
        if((lastRequest!=Long.MIN_VALUE&&time-lastRequest<GAP)||(cooldownNanos>0&&time-cooldownStart<cooldownNanos))throw new SlowDown();
        lastRequest=time;
    }
    private static synchronized void backOff(String next){
        long seconds=60;
        if(next!=null)try{seconds=Math.max(60,Math.min(3600,Long.parseLong(next.trim())));}catch(NumberFormatException ignored){}
        cooldownStart=System.nanoTime();cooldownNanos=seconds*1_000_000_000L;
    }
    private static byte[] get(URL u)throws IOException{
        if(!"https".equals(u.getProtocol())||!"openapi.bnf.fr".equals(u.getHost())||u.getUserInfo()!=null||u.getPort()!=-1||
            !"/recherche/sru/gallica/1.0.0/sru".equals(u.getPath()))throw new IOException("Неизвестный адрес Gallica.");
        beforeGet();
        HttpsURLConnection c=(HttpsURLConnection)u.openConnection();
        c.setInstanceFollowRedirects(false);c.setConnectTimeout(7000);c.setReadTimeout(11000);
        c.setRequestProperty("Accept","application/xml,text/xml");
        c.setRequestProperty("Accept-Encoding","identity");
        c.setRequestProperty("User-Agent","RetroPhoneResearchAndroid/0.1.6 (https://github.com/harutmusheghyan-netizen/retrophone-armenia)");
        try{
            int http=c.getResponseCode();
            if(http==429){backOff(c.getHeaderField("Retry-After"));throw new SlowDown();}
            if(http!=200)throw new IOException("Сервис Gallica недоступен.");
            String type=c.getContentType();
            if(type==null||!type.toLowerCase(Locale.ROOT).contains("xml"))throw new IOException("Неизвестный формат ответа Gallica.");
            try(InputStream in=c.getInputStream()){return ReaderCore.bounded(in,350_000);}
        }finally{c.disconnect();}
    }
}
