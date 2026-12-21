package org.retrophone.research;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;

public final class ArmenianArchiveCheck {
    static void ok(boolean value,String why){if(!value)throw new AssertionError(why);}
    static List<ArmenianArchive.Card> search(Path snapshot,String q)throws Exception{
        try(InputStream in=Files.newInputStream(snapshot)){return ArmenianArchive.search(in,q);}
    }
    public static void main(String[] args)throws Exception{
        Path snapshot=Paths.get(args[0]);
        ArmenianArchive.Card first=search(snapshot,"Ուրբաթագիրք").get(0);
        ok(first.mark.equals("ERC HSM 19")&&first.url.startsWith("https://iae-archive.am/eng/scripture/38/19/"),"Armenian Unicode lookup with real source");
        ok(search(snapshot,"M6200").get(0).location.equals("Matenadaran"),"Exact shelfmark lookup");
        ok(search(snapshot,"Gospel Book").size()>1&&search(snapshot,"Gospel Book").size()<=12,"English query and result limit");
        ok(search(snapshot,"a-name-that-should-not-match-xqzz").isEmpty(),"Unrelated search");
        ok(ArmenianArchive.checkedUrl("https://bad.example@archive.example/path").isEmpty(),"Reject credentials");
        ok(ArmenianArchive.checkedUrl("http://archive.example/path").isEmpty(),"Reject unencrypted URLs");
        ok(ArmenianArchive.checkedUrl("https://127.0.0.1/path").isEmpty(),"Reject IP hosts");
        ok(ArmenianArchive.checkedUrl("https://fake.example:8443/path").isEmpty(),"Reject non-default ports");
        ok(ArmenianArchive.checkedUrl("https://archive.example/path#part").equals("https://archive.example/path#part"),"Permit genuine secure source links");
        System.out.println("PASS: Armenian, transliterated/English, shelfmark, link controls, zero results and bounds");
        System.out.println(first.mark+" "+first.title+" "+first.url);
    }
}
