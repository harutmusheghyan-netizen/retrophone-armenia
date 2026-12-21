package org.retrophone.research;

import java.io.*;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;
import org.json.*;

public final class InternetArchiveBooksCheck {
    static void ok(boolean p,String m){if(!p)throw new AssertionError(m);}
    static JSONObject read(Path o)throws Exception{return new JSONObject(new String(Files.readAllBytes(o),StandardCharsets.UTF_8));}
    public static void main(String[] args)throws Exception{
        Path dir=Paths.get(args[0]);
        InternetArchiveBooks.Item demo=new InternetArchiveBooks.Item(InternetArchiveBooks.DEMO,"Alice","Carroll");
        JSONObject open=read(dir.resolve(demo.id+".json"));
        List<InternetArchiveBooks.Resource> files=InternetArchiveBooks.options(demo,open);
        ok(files.size()==1&&files.get(0).bytes==2270965,"Open licensed PDF");
        InternetArchiveBooks.Item closed=new InternetArchiveBooks.Item("bwb_P7-BVT-654","Alice","Carroll");
        ok(InternetArchiveBooks.options(closed,read(dir.resolve(closed.id+".json"))).isEmpty(),"No explicit license means no download, even when filenames exist");
        ok(InternetArchiveBooks.options(closed,open).isEmpty(),"Metadata must match edition ID");
        open.getJSONObject("metadata").put("access-restricted-item","true");
        ok(InternetArchiveBooks.options(demo,open).isEmpty(),"Restriction overrides open license");
        open.getJSONObject("metadata").remove("access-restricted-item");
        open.getJSONObject("metadata").put("collection",new JSONArray().put("printdisabled"));
        ok(InternetArchiveBooks.options(demo,open).isEmpty(),"Restricted collection blocked");
        open=read(dir.resolve(demo.id+".json"));
        open.getJSONArray("files").put(new JSONObject().put("name","test.epub").put("format","EPUB").put("size","512"));
        ok(InternetArchiveBooks.options(demo,open).size()==2,"Eligible EPUB");
        open.getJSONArray("files").put(new JSONObject().put("name","a.pdf").put("format","PDF").put("size","64").put("private",true));
        open.getJSONArray("files").put(new JSONObject().put("name","../fake.pdf").put("format","PDF").put("size","16"));
        ok(InternetArchiveBooks.options(demo,open).get(0).name.equals("alice-in-wonderland.pdf"),"Never use private or malformed paths");
        ok(!InternetArchiveBooks.allowedFileUrl(new URL("https://archive.org.evil.example/download/abc/n.pdf")),"No external redirect");
        ok(!InternetArchiveBooks.allowedFileUrl(new URL("https://archive.org/download/abc/n.pdf?token=bad")),"No auth redirect");
        ok(!InternetArchiveBooks.allowedFileUrl(new URL("http://archive.org/download/abc/n.pdf")),"No unencrypted downloads");
        ok(InternetArchiveBooks.exactFileUrl(new URL("https://dn790000.ca.archive.org/0/items/AlicesAdventuresInWonderland/alice-in-wonderland.pdf"),files.get(0)),"Official replica for same edition");
        ok(!InternetArchiveBooks.exactFileUrl(new URL("https://dn790000.ca.archive.org/0/items/anotherEdition/alice-in-wonderland.pdf"),files.get(0)),"Never redirect to another edition");
        List<InternetArchiveBooks.Item> res=InternetArchiveBooks.search("Alice Adventures in Wonderland",u->{
            ok(u.getHost().equals("archive.org")&&u.getPath().equals("/advancedsearch.php"),"Fixed official search endpoint");
            try{return read(dir.resolve("search.json"));}catch(Exception e){throw new IOException(e);}
        });
        ok(!res.isEmpty(),"Real search response parses");
        System.out.println("PASS: real catalog and metadata; open license, denial on uncertain or restricted copies, path/host controls and eligible types");
        if(args.length>1){
            List<InternetArchiveBooks.Item> live=InternetArchiveBooks.search("Alice Adventures in Wonderland");
            ok(!live.isEmpty(),"Live title lookup");
            ok(InternetArchiveBooks.options(closed).isEmpty(),"Live no-license edition cannot be downloaded");
            InternetArchiveBooks.Resource selected=InternetArchiveBooks.options(demo).get(0);
            Path finalPath=dir.resolve("live-alice.pdf");
            InternetArchiveBooks.download(demo,selected,finalPath.toFile(),()->false);
            ok(Files.size(finalPath)==selected.bytes,"Live download exactly expected size");
            System.out.println("LIVE: "+demo.url()+" · "+selected.kind+" · "+selected.bytes+" bytes");
        }
    }
}
