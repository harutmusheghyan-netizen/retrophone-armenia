package org.retrophone.research;

import java.io.*;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.regex.Pattern;
import javax.net.ssl.HttpsURLConnection;
import org.jsoup.Jsoup;
import org.jsoup.nodes.Element;
import org.jsoup.parser.Parser;

/** Bibliographic records from the DNB public SRU catalogue, never full text. */
final class DnbBooks {
    private static final String ROOT="https://services.dnb.de/sru/dnb";
    private static final Pattern IDN=Pattern.compile("[0-9]{8,14}[0-9X]");
    static final int LIMIT=6;
    static final class Item {
        final String id,title,creator,year,type;
        Item(String id,String title,String creator,String year,String type){
            this.id=id;this.title=title;this.creator=creator;this.year=year;this.type=type;
        }
        String url(){return "https://d-nb.info/"+id;}
        String note(){
            StringJoiner out=new StringJoiner(" · ");
            out.add("Карточка DNB, не полный текст");
            if(!creator.isEmpty())out.add(creator);
            if(!year.isEmpty())out.add(year);
            if(!type.isEmpty())out.add(type);
            return out.toString();
        }
    }
    private static String clean(String s,int cap){
        return ReaderCore.clip(s.replaceAll("[\\p{Cntrl}\\p{Cf}]"," ").replaceAll("\\s+"," ").trim(),cap);
    }
    static URL request(String title)throws IOException{
        String q=clean(title.replace('"',' ').replace('\\',' '),180);
        if(ReaderCore.terms(q,1).isEmpty())throw new IllegalArgumentException("Введите название.");
        return new URL(ROOT+"?version=1.1&operation=searchRetrieve&maximumRecords="+LIMIT+
            "&recordSchema=oai_dc&query="+GlobalSearch.enc("tit=\""+q+"\""));
    }
    static String browserSearch(String title){
        return "https://portal.dnb.de/opac.htm?method=simpleSearch&query="+GlobalSearch.enc(title);
    }
    static List<Item> search(String title)throws IOException{
        ReaderCore.checkCancelled(()->Thread.currentThread().isInterrupted());
        HttpsURLConnection connection=(HttpsURLConnection)request(title).openConnection();
        connection.setInstanceFollowRedirects(false);
        connection.setUseCaches(false);
        connection.setConnectTimeout(5500);connection.setReadTimeout(6500);
        connection.setRequestProperty("Accept","application/xml, text/xml");
        connection.setRequestProperty("Accept-Encoding","identity");
        connection.setRequestProperty("User-Agent","RetroPhoneResearchAndroid (https://github.com/harutmusheghyan-netizen/retrophone-armenia)");
        try{
            if(connection.getResponseCode()!=200)throw new IOException("Каталог DNB не ответил.");
            try(InputStream in=connection.getInputStream()){
                return parse(ReaderCore.bounded(in,384_000));
            }
        }finally{connection.disconnect();}
    }
    private static String local(String name){return name.substring(name.lastIndexOf(':')+1);}
    private static Element child(Element el,String name){
        if(el!=null)for(Element c:el.children())if(local(c.tagName()).equals(name))return c;
        return null;
    }
    private static String field(Element el,String name,int cap){
        Element c=child(el,name);return c==null?"":clean(c.text(),cap);
    }
    static List<Item> parse(byte[] bytes)throws IOException{
        String xml=new String(bytes,StandardCharsets.UTF_8);
        String lower=xml.toLowerCase(Locale.ROOT);
        if(lower.contains("<!doctype")||lower.contains("<!entity"))throw new IOException("Неподдерживаемый XML каталога.");
        Element root=child(Jsoup.parse(xml,"",Parser.xmlParser()),"searchRetrieveResponse");
        if(root==null||child(root,"diagnostics")!=null||!field(root,"numberOfRecords",14).matches("[0-9]{1,12}"))
            throw new IOException("Некорректный ответ DNB.");
        if("0".equals(field(root,"numberOfRecords",14)))return Collections.emptyList();
        Element records=child(root,"records");
        if(records==null)throw new IOException("В ответе DNB нет записей.");
        Set<String> seen=new HashSet<>();
        List<Item> out=new ArrayList<>();
        for(Element record:records.children()){
            if(out.size()==LIMIT)break;
            if(!"record".equals(local(record.tagName()))||!"oai_dc".equals(field(record,"recordSchema",40)))continue;
            Element data=child(child(record,"recordData"),"dc");
            if(data==null)continue;
            String id="";
            for(Element identifier:data.children()){
                if(!"identifier".equals(local(identifier.tagName())))continue;
                String value=identifier.text().trim();
                if("dnb:IDN".equals(identifier.attr("xsi:type"))&&IDN.matcher(value).matches()){id=value;break;}
            }
            String title=field(data,"title",240);
            if(id.isEmpty()||title.isEmpty()||!seen.add(id))continue;
            out.add(new Item(id,title,field(data,"creator",120),field(data,"date",40),field(data,"type",80)));
        }
        if(out.isEmpty())throw new IOException("Записи DNB не распознаны.");
        return Collections.unmodifiableList(out);
    }
}
