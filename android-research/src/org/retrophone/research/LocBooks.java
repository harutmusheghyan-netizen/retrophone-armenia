package org.retrophone.research;

import java.io.*;
import java.net.URL;
import java.util.*;
import java.util.function.BooleanSupplier;
import javax.net.ssl.HttpsURLConnection;

/** Reviewed Library of Congress starter catalog. No live catalog scrape or entitlement bypass. */
final class LocBooks {
    static final int MAX_REVIEWED_PDF=35_000_000;
    static final String FULL_CATALOG="https://www.loc.gov/collections/armenian-rarities/";
    static final class Item{
        final String id,title,shortInfo,keys,pdf,sha256,mirror;
        final int bytes;
        final boolean ocr;
        Item(String id,String title,String info,String keys,String pdf,int bytes,String sha256,String mirror,boolean ocr){
            this.id=id;this.title=title;this.shortInfo=info;this.keys=keys;this.pdf=pdf;this.bytes=bytes;this.sha256=sha256;this.mirror=mirror;this.ocr=ocr;
        }
        String catalog(){return "https://www.loc.gov/item/"+id+"/";}
        String delivery(){return mirror.isEmpty()?"Библиотека Конгресса":"Wikimedia Commons · копия World Digital Library";}
        boolean downloadable(){return !pdf.isEmpty()&&bytes>0&&bytes<=MAX_REVIEWED_PDF;}
    }
    private static final List<Item> CATALOG=Collections.unmodifiableList(Arrays.asList(
        new Item("2021666884","Ուրբաթագիրք · Книга пятниц",
            "1512 · армянский · 125 страниц файла",
            "Urbatagirk Urbathagirq The Book of Fridays Акоп Мегапарт Հակոբ Մեղապարտ",
            "https://upload.wikimedia.org/wikipedia/commons/2/2f/The_Book_of_Fridays_WDL11302.pdf",27468521,
            "f22b219d858e087f7d9c6cc2c100796b46c881b5a11029030e606ee6a6be4130",
            "https://commons.wikimedia.org/wiki/File:The_Book_of_Fridays_WDL11302.pdf",true),
        new Item("2021666885","Պարզատումար · Армянский богослужебный календарь",
            "1513 · армянский · 124 страницы файла",
            "Parzatumar Armenian Liturgical Calendar Акоп Мегапарт Հակոբ Մեղապարտ",
            "https://upload.wikimedia.org/wikipedia/commons/6/69/Armenian_Liturgical_Calendar_WDL11303.pdf",27051792,
            "cdc4f73325e14cb7d92ffddd62988ea9d5af9539700f7801aa9e77fa7a4c10c3",
            "https://commons.wikimedia.org/wiki/File:Armenian_Liturgical_Calendar_WDL11303.pdf",true),
        new Item("94045459","Armenia, Azerbaijan, and Georgia: country studies",
            "1995 · английский · историческое исследование",
            "Армения Кавказ Հայաստան Կովկաս Glenn Curtis Federal Research Division",
            "https://tile.loc.gov/storage-services/master/frd/frdcstdy/ar/armeniaazerbaija00curt/armeniaazerbaija00curt.pdf",30126519,
            "9c00dab6da13e679ab3c10348fab67751dbe726fec443827bcbea0059ca506ef","",false),
        new Item("05012097","The Armenians, or The People of Ararat",
            "1892 · английский · PDF превышает лимит приложения",
            "Армяне Арарат Հայեր Արարատ Gabrielian", "",0,"","",false),
        new Item("2015297432","Չորս Ավետարան · Four Gospels in Armenian",
            "Армянская рукопись · просмотр на сайте библиотеки",
            "Four Gospels Armenian Awetaran Ավետարան Четвероевангелие", "",0,"","",false),
        new Item("2016403737","Vasn erkutsʻ",
            "Армянская рукопись · просмотр на сайте библиотеки",
            "Орта­лий Ortelius Yovhannes Geographicus армянская география", "",0,"","",false)
    ));
    static List<Item> search(String question){
        List<String> terms=ReaderCore.terms(question,16);
        if(terms.isEmpty())return CATALOG;
        List<Item> results=new ArrayList<>();
        for(Item i:CATALOG){
            String searchable=ReaderCore.folded(i.id+" "+i.title+" "+i.shortInfo+" "+i.keys);
            boolean matches=true;
            for(String t:terms)if(!searchable.contains(" "+t+" ")){matches=false;break;}
            if(matches)results.add(i);
        }
        return results;
    }
    static int checkpointLimit(String source){
        for(Item i:CATALOG)if(i.downloadable()&&i.catalog().equals(source))return MAX_REVIEWED_PDF;
        return ReaderCore.MAX_FILE;
    }
    private static boolean allowed(Item i,URL u){
        if(!CATALOG.contains(i)||!i.downloadable()||!i.pdf.equals(u.toExternalForm())||
            !"https".equals(u.getProtocol())||u.getPort()!=-1||u.getUserInfo()!=null||
            u.getQuery()!=null||u.getRef()!=null)return false;
        return "tile.loc.gov".equals(u.getHost())||"upload.wikimedia.org".equals(u.getHost());
    }
    static void download(Item i,File target,BooleanSupplier stopped)throws IOException{
        if(!i.downloadable())throw new IOException("Для этого издания нет проверенного PDF нужного размера.");
        URL u=new URL(i.pdf);
        if(!allowed(i,u))throw new IOException("Неизвестный адрес PDF.");
        ReaderCore.checkCancelled(stopped);
        HttpsURLConnection c=(HttpsURLConnection)u.openConnection();
        c.setInstanceFollowRedirects(false);c.setConnectTimeout(7500);c.setReadTimeout(15000);
        c.setRequestProperty("Accept","application/pdf");
        c.setRequestProperty("Accept-Encoding","identity");
        c.setRequestProperty("User-Agent","RetroPhoneResearchAndroid/0.1.11 (https://github.com/harutmusheghyan-netizen/retrophone-armenia)");
        long start=System.nanoTime();
        try{
            if(c.getResponseCode()!=200)throw new IOException("Источник не выдал открытый PDF. Откройте карточку в браузере.");
            String type=c.getContentType();
            if(type==null||!type.split(";",2)[0].trim().equalsIgnoreCase("application/pdf"))throw new IOException("Источник не вернул PDF.");
            long size=c.getContentLengthLong();
            if(size>=0&&size!=i.bytes)throw new IOException("Этот файл изменился. Откройте карточку, чтобы проверить новую версию.");
            try(InputStream in=c.getInputStream();OutputStream out=new FileOutputStream(target)){
                byte[] buf=new byte[32768];int n,total=0;
                while((n=in.read(buf))!=-1){
                    ReaderCore.checkCancelled(stopped);
                    if(System.nanoTime()-start>120_000_000_000L)throw new IOException("Загрузка заняла слишком много времени.");
                    total+=n;
                    if(total>i.bytes)throw new IOException("Размер PDF изменился.");
                    out.write(buf,0,n);
                }
                if(total!=i.bytes)throw new IOException("Загрузка неполная.");
            }
            try(InputStream in=new FileInputStream(target)){
                if(!PdfIntake.header(in))throw new IOException("Загруженный файл не PDF.");
            }
            try{
                if(!i.sha256.equals(ReaderCore.digest(target)))throw new IOException("Содержимое PDF изменилось. Откройте карточку источника.");
            }catch(IOException e){throw e;}
            catch(Exception e){throw new IOException("Не удалось проверить загруженный PDF.",e);}
        }finally{c.disconnect();}
    }
}
