package org.retrophone.research;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;
final class DnbBooksCheck {
    static void ok(boolean actual,String label){if(!actual)throw new AssertionError(label);}
    static List<DnbBooks.Item> parse(String s)throws Exception{return DnbBooks.parse(s.getBytes(StandardCharsets.UTF_8));}
    static void reject(String xml)throws Exception{
        try{parse(xml);throw new AssertionError("Unusable XML accepted");}catch(IOException expected){}
    }
    public static void main(String[] args)throws Exception{
        String open="<searchRetrieveResponse><numberOfRecords>",close="</searchRetrieveResponse>";
        String record="<record><recordSchema>oai_dc</recordSchema><recordData><dc>"+
                "<dc:title>Der Zauberberg / Thomas Mann</dc:title><dc:creator>Mann, Thomas</dc:creator><dc:date>1924</dc:date>"+
                "<dc:identifier xsi:type=\"tel:URL\">https://example.net/not-our-source.pdf</dc:identifier>"+
                "<dc:identifier xsi:type=\"dnb:IDN\">123456789X</dc:identifier></dc></recordData></record>";
        List<DnbBooks.Item> records=parse(open+"2</numberOfRecords><records>"+record+record+"</records>"+close);
        ok(records.size()==1,"Same edition deduplicates");
        ok(records.get(0).url().equals("https://d-nb.info/123456789X")&&records.get(0).note().contains("не полный текст"),
                "Official persistent catalogue URL only; no full text claim");
        ok(parse(open+"0</numberOfRecords>"+close).isEmpty(),"Legitimate empty response");
        reject("<html>Temporary service page</html>");
        reject(open+"0</numberOfRecords><diagnostics><diagnostic/></diagnostics>"+close);
        reject(open+"1</numberOfRecords><records>"+record.replace("123456789X","abcdef")+"</records>"+close);
        reject("<!DOCTYPE test [<!ENTITY x SYSTEM 'file:///example'>]>"+open+"0</numberOfRecords>"+close);
        ok(DnbBooks.request("Mann & Goethe").getHost().equals("services.dnb.de")&&
                DnbBooks.request("Mann & Goethe").getQuery().contains("%26"),"Request uses fixed endpoint and encodes query");
        if(args.length>=1){
            List<DnbBooks.Item> real=DnbBooks.parse(Files.readAllBytes(Paths.get(args[0])));
            ok(!real.isEmpty(),"Actual SRU XML parses");
            for(DnbBooks.Item hit:real)System.out.println("Recorded: "+hit.title+" "+hit.url());
        }
        if(args.length>=2){
            BookCatalogs.Result live=BookCatalogs.get(BookCatalogs.Source.DNB,args[1],null);
            ok(live.status==BookCatalogs.Status.FOUND&&live.hits.size()<=3,"Live source through the real seven-catalog entry point");
            for(BookCatalogs.Hit hit:live.hits)System.out.println("Live: "+hit.title+" "+hit.url);
        }
        System.out.println("PASS: DNB metadata, unique IDs, empty vs error, validated URL (no attached files).");
    }
}
