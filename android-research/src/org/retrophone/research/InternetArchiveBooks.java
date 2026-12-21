package org.retrophone.research;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.function.BooleanSupplier;
import javax.net.ssl.HttpsURLConnection;
import org.json.*;

final class InternetArchiveBooks {
    private static final String BASE="https://archive.org";
    static final String DEMO="AlicesAdventuresInWonderland";
    private static final long MAX_BODY_NS=90_000_000_000L;
    static final class Item{
        final String id,title,author;
        Item(String id,String title,String author){
            if(!validId(id))throw new IllegalArgumentException("Invalid archive item");
            this.id=id;this.title=title;this.author=author;
        }
        String url(){return BASE+"/details/"+id;}
    }
    static final class Resource{
        final String item,name,kind;
        final long bytes;
        Resource(String item,String name,String kind,long bytes){this.item=item;this.name=name;this.kind=kind;this.bytes=bytes;}
        URL url()throws MalformedURLException{return new URL(BASE+"/download/"+item+"/"+GlobalSearch.enc(name).replace("+","%20"));}
    }
    interface JsonTransport{JSONObject get(URL u)throws IOException,JSONException;}
    static boolean validId(String s){return s!=null&&s.matches("[A-Za-z0-9][A-Za-z0-9_.-]{0,149}");}
    private static String label(String v,int size){
        return ReaderCore.clip(v.replaceAll("[\\p{Cntrl}\\p{Cf}]"," ").replaceAll("\\s+"," ").trim(),size);
    }
    private static List<String> fields(JSONObject data,String key){
        Object value=data.opt(key);List<String> vals=new ArrayList<>();
        if(value instanceof JSONArray){
            JSONArray a=(JSONArray)value;
            for(int i=0;i<Math.min(50,a.length());i++)if(a.opt(i) instanceof String)vals.add(a.optString(i));
        }else if(value instanceof String)vals.add((String)value);
        return vals;
    }
    private static String first(JSONObject data,String key){List<String> f=fields(data,key);return f.isEmpty()?"":f.get(0);}
    static List<Item> search(String q)throws IOException,JSONException{return search(q,InternetArchiveBooks::getJson);}
    static List<Item> search(String q,JsonTransport transport)throws IOException,JSONException{
        String clean=label(q.replace('"',' ').replace('\\',' '),180);
        if(ReaderCore.terms(clean,1).isEmpty())throw new IllegalArgumentException("Введите название книги.");
        URL url=new URL(BASE+"/advancedsearch.php?q="+GlobalSearch.enc("mediatype:texts AND title:\""+clean+"\"")+
            "&fl%5B%5D=identifier&fl%5B%5D=title&fl%5B%5D=creator&rows=8&output=json");
        JSONObject response=transport.get(url).optJSONObject("response");
        JSONArray docs=response==null?null:response.optJSONArray("docs");
        if(docs==null)throw new IOException("Каталог Internet Archive не ответил.");
        List<Item> out=new ArrayList<>();Set<String> ids=new HashSet<>();
        for(int i=0;i<Math.min(8,docs.length());i++){
            JSONObject doc=docs.optJSONObject(i);if(doc==null)continue;
            String id=first(doc,"identifier"),title=label(first(doc,"title"),190);
            if(validId(id)&&!title.isEmpty()&&ids.add(id))out.add(new Item(id,title,label(first(doc,"creator"),100)));
        }
        return out;
    }
    static List<Resource> options(Item i)throws IOException,JSONException{return options(i,InternetArchiveBooks::getJson);}
    static List<Resource> options(Item i,JsonTransport transport)throws IOException,JSONException{
        return options(i,transport.get(new URL(BASE+"/metadata/"+i.id)));
    }
    private static boolean flagged(JSONObject o,String key){
        if(!o.has(key))return false;
        Object v=o.opt(key);
        if(v==null||v==JSONObject.NULL)return false;
        if(v instanceof JSONArray){
            JSONArray a=(JSONArray)v;for(int j=0;j<a.length();j++)if(!falseFlag(a.opt(j)))return true;return false;
        }
        return !falseFlag(v);
    }
    private static boolean falseFlag(Object v){
        if(v==null||v==JSONObject.NULL||Boolean.FALSE.equals(v))return true;
        return Arrays.asList("false","0","no","").contains(String.valueOf(v).trim().toLowerCase(Locale.ROOT));
    }
    private static boolean openLicense(String license){
        String s=license.toLowerCase(Locale.ROOT).trim();
        return s.matches("https?://(?:www\\.)?creativecommons\\.org/(?:publicdomain/(?:mark|zero)/1\\.0|licenses/(?:by|by-sa)/[1-4]\\.0|licenses/publicdomain)/?");
    }
    static List<Resource> options(Item i,JSONObject a){
        JSONObject m=a.optJSONObject("metadata");
        if(m==null||!i.id.equals(first(m,"identifier"))||!"texts".equals(first(m,"mediatype")))return Collections.emptyList();
        for(String key:Arrays.asList("is_dark","dark","access-restricted-item","requires-login","private","restricted")){
            if(flagged(a,key)||flagged(m,key))return Collections.emptyList();
        }
        for(String name:fields(m,"collection")){
            String c=name.toLowerCase(Locale.ROOT).trim();
            if(c.contains("printdisabled")||c.contains("lending")||c.equals("inlibrary")||c.equals("loggedin"))return Collections.emptyList();
        }
        List<String> licenses=fields(m,"licenseurl");
        if(licenses.isEmpty()||licenses.stream().anyMatch(x->!openLicense(x)))return Collections.emptyList();
        for(String note:fields(m,"rights")){
            String n=note.toLowerCase(Locale.ROOT);
            if(n.contains("all rights reserved")||n.contains("permission required")||n.contains("in copyright"))return Collections.emptyList();
        }
        JSONArray files=a.optJSONArray("files");
        if(files==null)return Collections.emptyList();
        Resource pdf=null,epub=null;
        for(int j=0;j<Math.min(files.length(),2000);j++){
            JSONObject f=files.optJSONObject(j);if(f==null)continue;
            if(flagged(f,"private")||flagged(f,"restricted"))continue;
            String name=f.optString("name"),fmt=f.optString("format"),l=name.toLowerCase(Locale.ROOT);
            if(!name.matches("[A-Za-z0-9][A-Za-z0-9_. ()'-]{0,178}")||name.contains("..")||l.contains("encrypt")||l.contains("protected"))continue;
            long size=f.optLong("size",-1);if(size<1||size>ReaderCore.MAX_FILE)continue;
            if(l.endsWith(".pdf")&&Arrays.asList("Text PDF","Image Container PDF","PDF").contains(fmt)){
                if(pdf==null||size<pdf.bytes)pdf=new Resource(i.id,name,"PDF",size);
            }
            if(l.endsWith(".epub")&&"EPUB".equals(fmt)&&(epub==null||size<epub.bytes))epub=new Resource(i.id,name,"EPUB",size);
        }
        List<Resource> out=new ArrayList<>();
        if(pdf!=null)out.add(pdf);if(epub!=null)out.add(epub);
        return out;
    }
    private static JSONObject getJson(URL u)throws IOException,JSONException{
        if(!"archive.org".equals(u.getHost())||!safe(u)||!(u.getPath().startsWith("/metadata/")||u.getPath().equals("/advancedsearch.php")))
            throw new IOException("Неизвестный адрес каталога.");
        HttpsURLConnection c=open(u,"application/json");
        try{
            if(c.getResponseCode()!=200)throw new IOException("Internet Archive временно не ответил.");
            String type=c.getContentType();
            if(type==null||!type.toLowerCase(Locale.ROOT).contains("json"))throw new IOException("Каталог вернул не JSON.");
            try(InputStream in=c.getInputStream()){return new JSONObject(new String(ReaderCore.bounded(in,1_200_000),StandardCharsets.UTF_8));}
        }finally{c.disconnect();}
    }
    private static boolean safe(URL u){return "https".equals(u.getProtocol())&&u.getPort()==-1&&u.getUserInfo()==null&&u.getRef()==null;}
    static boolean allowedFileUrl(URL u){
        if(!safe(u)||u.getQuery()!=null)return false;
        String host=u.getHost(),path=u.getPath();
        if("archive.org".equals(host))return path.startsWith("/download/");
        return host.matches("(?:ia|dn)[0-9]+(?:\\.(?:us|ca))?\\.archive\\.org")&&path.matches("/[0-9]+/items/[^/]+/[^/]+");
    }
    static String pdfPageSource(String source,int page){
        if(page<1||page>ReaderCore.MAX_PAGES||source==null||source.isEmpty())return "";
        try{
            URL url=new URL(source);
            String path=url.toURI().getPath();
            if(!"archive.org".equals(url.getHost())||!allowedFileUrl(url)
                    ||!path.matches("(?i)/download/[a-z0-9][a-z0-9_.-]{0,149}/[a-z0-9][a-z0-9_. ()'-]{0,174}\\.pdf")
                    ||path.contains(".."))return "";
            return source+"#page="+page;
        }catch(MalformedURLException|URISyntaxException e){return "";}
    }
    static boolean exactFileUrl(URL u,Resource file){
        if(!allowedFileUrl(u))return false;
        try{
            return u.toURI().getPath().endsWith("/"+file.item+"/"+file.name);
        }catch(URISyntaxException e){return false;}
    }
    private static HttpsURLConnection open(URL u,String accept)throws IOException{
        HttpsURLConnection c=(HttpsURLConnection)u.openConnection();
        c.setInstanceFollowRedirects(false);c.setConnectTimeout(7000);c.setReadTimeout(12000);
        c.setRequestProperty("Accept",accept);c.setRequestProperty("Accept-Encoding","identity");
        c.setRequestProperty("User-Agent","RetroPhoneResearchAndroid/0.1.9 (https://github.com/harutmusheghyan-netizen/retrophone-armenia)");
        return c;
    }
    static void download(Item item,Resource selected,File file,BooleanSupplier cancel)throws IOException,JSONException{
        ReaderCore.checkCancelled(cancel);
        Resource current=null;
        for(Resource option:options(item))
            if(option.name.equals(selected.name)&&option.kind.equals(selected.kind)&&option.bytes==selected.bytes)current=option;
        if(current==null)throw new IOException("Доступность файла изменилась. Откройте карточку источника.");
        transfer(current,file,cancel);
    }
    private static void transfer(Resource selected,File file,BooleanSupplier cancel)throws IOException{
        URL next=selected.url();
        long start=System.nanoTime();
        for(int hop=0;hop<4;hop++){
            ReaderCore.checkCancelled(cancel);
            if(!exactFileUrl(next,selected))throw new IOException("Ссылка не ведёт к выбранному файлу Internet Archive.");
            HttpsURLConnection c=open(next,"application/pdf,application/epub+zip,application/octet-stream");
            try{
                int status=c.getResponseCode();
                if(Arrays.asList(301,302,303,307,308).contains(status)){
                    String location=c.getHeaderField("Location");
                    if(location==null)throw new IOException("Источник не указал адрес файла.");
                    next=new URL(next,location);
                    continue;
                }
                if(status!=200)throw new IOException("Internet Archive не разрешил загрузку файла.");
                String mime=c.getContentType();
                String type=mime==null?"":mime.split(";",2)[0].trim().toLowerCase(Locale.ROOT);
                if(!type.equals("application/octet-stream")&&!type.equals("PDF".equals(selected.kind)?"application/pdf":"application/epub+zip"))
                    throw new IOException("Источник не вернул PDF или EPUB.");
                long size=c.getContentLengthLong();if(size>=0&&size!=selected.bytes)throw new IOException("Размер файла изменился.");
                try(InputStream in=c.getInputStream();OutputStream out=new FileOutputStream(file)){
                    byte[] b=new byte[32768];int count;long total=0;
                    while((count=in.read(b))!=-1){
                        ReaderCore.checkCancelled(cancel);
                        if(System.nanoTime()-start>MAX_BODY_NS)throw new IOException("Загрузка заняла слишком много времени.");
                        total+=count;if(total>selected.bytes||total>ReaderCore.MAX_FILE)throw new IOException("Файл слишком большой.");
                        out.write(b,0,count);
                    }
                    if(total!=selected.bytes)throw new IOException("Загрузка неполная.");
                }
                try(InputStream in=new FileInputStream(file)){
                    boolean good="PDF".equals(selected.kind)?PdfIntake.header(in):in.read()=='P'&&in.read()=='K'&&in.read()==3&&in.read()==4;
                    if(!good)throw new IOException("Содержимое не соответствует заявленному формату.");
                }
                return;
            }finally{c.disconnect();}
        }
        throw new IOException("Слишком много переадресаций при загрузке.");
    }
}
