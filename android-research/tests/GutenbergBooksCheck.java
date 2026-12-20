package org.retrophone.research;

import java.io.*;
import java.nio.file.*;
import java.nio.charset.StandardCharsets;
import java.util.*;

public final class GutenbergBooksCheck {
    static void ok(boolean condition,String why){if(!condition)throw new AssertionError(why);}
    static byte[] bytes(String s){return s.getBytes(StandardCharsets.UTF_8);}
    public static void main(String[] args)throws Exception{
        GutenbergBooks.Book alice=new GutenbergBooks.Book(11,"Alice's Adventures in Wonderland","Carroll","en");
        String rdf="<rdf:RDF><pgterms:ebook rdf:about=\"ebooks/11\"><dcterms:rights>Public domain in the USA.</dcterms:rights></pgterms:ebook></rdf:RDF>";
        ok(GutenbergBooks.isPublicDomain(alice,rdf),"Accept explicit rights for exact catalog ID");
        ok(!GutenbergBooks.isPublicDomain(alice,rdf.replace("/11","/12")),"Reject mismatched catalog ID");
        ok(!GutenbergBooks.isPublicDomain(alice,rdf.replace("Public domain in the USA.","Copyrighted.")),"Reject copyrighted text");
        String sample="Unrelated marker and license\n*** START OF THE PROJECT GUTENBERG EBOOK ALICE ***\r\nFirst paragraph.\r\n\r\n‘Curiouser and\r\ncuriouser!’ cried Alice.\n\nNext paragraph.\n*** END OF THE PROJECT GUTENBERG EBOOK ALICE ***\nNot part of the text";
        String body=GutenbergBooks.bookBody(sample);
        ok(body!=null&&GutenbergBooks.bookBody(sample.replace(" END "," FIN "))==null,"Reject partial download");
        List<GutenbergBooks.Passage> p=GutenbergBooks.search(body,"Curiouser and curiouser");
        ok(p.size()==1&&p.get(0).paragraph==2&&p.get(0).text.contains("Curiouser and curiouser"),"Literal phrase across wrapped line");
        ok(GutenbergBooks.search(body,"Not part of the text").isEmpty(),"Do not search license footer");
        ok(GutenbergBooks.search(body,"cried Alice next").isEmpty(),"Do not combine separate paragraphs");
        final int[] requests={0};
        String downloaded=GutenbergBooks.download(alice,(url,max)->{
            requests[0]++;
            if(url.equals(alice.rightsUrl()))return bytes(rdf);
            if(url.equals("https://mirror.cs.odu.edu/gutenberg/1/11/11-0.txt"))throw new IOException("primary unavailable");
            ok(url.equals("https://mirror.csclub.uwaterloo.ca/gutenberg/1/11/11-0.txt"),"fallback is exact ebook ID");
            ok(!url.contains("?")&&!url.contains("curiouser"),"No query/phrase transmitted");
            return bytes(sample);
        });
        ok(requests[0]==3&&downloaded.equals(body),"Fallback succeeds");
        try{
            GutenbergBooks.download(alice,(url,max)->{ok(url.equals(alice.rightsUrl()),"Never download without metadata");return null;});
            throw new AssertionError("Missing rights must stop");
        }catch(GutenbergBooks.Unavailable expected){}
        try(InputStream in=Files.newInputStream(Paths.get(args[0]))){
            List<GutenbergBooks.Book> hits=GutenbergBooks.discover(in,"Alice's Adventures in Wonderland");
            ok(hits.stream().anyMatch(b->b.id==11),"Find exact eBook in real title catalog");
        }
        try(InputStream in=Files.newInputStream(Paths.get(args[0]))){
            ok(GutenbergBooks.discover(in,"Pride and Prejudice Austen").stream().anyMatch(b->b.id==1342),"Title and author");
        }
        System.out.println("PASS: catalog, right/edition, no phrase transmitted, bounded fallback, real exact excerpts");
        if(args.length>1){
            checkLive(alice,"curiouser and curiouser");
            checkLive(new GutenbergBooks.Book(1342,"Pride and Prejudice","Austen","en"),"it is a truth universally acknowledged");
        }
    }
    static void checkLive(GutenbergBooks.Book b,String q)throws IOException{
        String text=GutenbergBooks.download(b);
        List<GutenbergBooks.Passage> hits=GutenbergBooks.search(text,q);
        ok(!hits.isEmpty(),"Expected live phrase "+q);
        System.out.println("LIVE "+b.url()+" paragraph "+hits.get(0).paragraph+": "+hits.get(0).text);
    }
}
