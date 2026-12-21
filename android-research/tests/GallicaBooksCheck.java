package org.retrophone.research;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;

public final class GallicaBooksCheck {
    static void ok(boolean value,String message){if(!value)throw new AssertionError(message);}
    static byte[] xml(String s){return s.getBytes(StandardCharsets.UTF_8);}
    static String record(String id,String title){
        return "<s:record><s:recordData><o:dc><dc:title>"+title+"</dc:title><dc:identifier>"+id+
            "</dc:identifier><dc:creator>Hugo, Victor</dc:creator><dc:date>1862</dc:date></o:dc></s:recordData></s:record>";
    }
    public static void main(String[] args)throws Exception{
        GallicaBooks.Query q=new GallicaBooks.Query("Les Misérables","Victor Hugo","Jean Valjean");
        String opening="<s:searchRetrieveResponse><s:numberOfRecords>3</s:numberOfRecords><s:records>";
        GallicaBooks.Result synthetic=GallicaBooks.search(q,url->{
            ok(url.getHost().equals("openapi.bnf.fr")&&url.getPath().contains("/sru"),"Official host");
            String decoded=URLDecoder.decode(url.getQuery(),"UTF-8");
            ok(decoded.contains("dc.title all \"Les Misérables\"")&&decoded.contains("dc.creator all \"Victor Hugo\"")&&decoded.contains("text adj \"Jean Valjean\""),"Title, author and OCR phrase");
            return xml(opening+record("http://gallica.bnf.fr/ark:/12148/bpt6k5619759j","Test title")+
                record("https://gallica.bnf.fr.evil.example/ark:/12148/bpt6k5619759j","Fake host")+
                record("http://gallica.bnf.fr/ark:/12148/bpt6k5619759j","Duplicate title")+"</s:records></s:searchRetrieveResponse>");
        });
        ok(synthetic.books.size()==1&&synthetic.books.get(0).url().equals("https://gallica.bnf.fr/ark:/12148/bpt6k5619759j"),"Normalize and validate ARK links and deduplicate");
        String manipulated=URLDecoder.decode(new GallicaBooks.Query("Titre \" or foo","A\\B","").url().getQuery(),"UTF-8");
        ok(!manipulated.contains("\" or")&&!manipulated.contains("text adj")&&!manipulated.contains("\\"),"Quoted CQL data; catalog-only query excludes text");
        try{
            GallicaBooks.parse(xml("<s:searchRetrieveResponse><s:diagnostics/></s:searchRetrieveResponse>"));
            throw new AssertionError("Protocol error not treated as empty");
        }catch(IOException expected){}
        ok(GallicaBooks.parse(xml("<s:searchRetrieveResponse><s:numberOfRecords>0</s:numberOfRecords></s:searchRetrieveResponse>")).books.isEmpty(),"Explicit zero records");
        System.out.println("PASS: official host, OCR vs catalog, CQL escaping, validated and deduplicated ARKs, protocol errors distinct from zero");
        if(args.length>0){
            GallicaBooks.Result positive=GallicaBooks.search(q);
            ok(!positive.books.isEmpty()&&positive.books.stream().anyMatch(b->b.title.toLowerCase(Locale.ROOT).contains("misérables")),"Live OCR phrase in Hugo");
            for(GallicaBooks.Book b:positive.books)System.out.println("LIVE OCR "+b.title+" "+b.url());
            Thread.sleep(7200);
            GallicaBooks.Result negative=GallicaBooks.search(new GallicaBooks.Query("Les Misérables","Victor Hugo","zqlmrzz noxabrvuvv qxrz"));
            ok(negative.books.isEmpty(),"Unmatched phrase must not return title match");
            System.out.println("LIVE OCR negative: 0 records");
            Thread.sleep(7200);
            GallicaBooks.Result catalog=GallicaBooks.search(new GallicaBooks.Query("Les Misérables","Victor Hugo",""));
            ok(!catalog.books.isEmpty(),"Live catalog without OCR phrase");
            System.out.println("LIVE catalog: "+catalog.books.size()+" parsed records");
        }
    }
}
