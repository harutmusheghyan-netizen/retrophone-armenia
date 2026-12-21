package org.retrophone.research;

import android.content.Context;
import java.nio.file.*;
import java.util.*;
import org.json.*;

final class TranslationCheck {
    static void ok(boolean val,String why){if(!val)throw new AssertionError(why);}
    public static void main(String[] args)throws Exception{
        ok(PageTranslation.offline(" Спасибо! ",PageTranslation.Language.ARMENIAN).equals("Շնորհակալություն"),"RU → HY");
        ok(PageTranslation.offline("Շնորհակալություն",PageTranslation.Language.ENGLISH).equals("Thank you"),"HY → EN");
        ok(PageTranslation.offline("Charge the battery",PageTranslation.Language.RUSSIAN).equals("Зарядите батарею"),"EN → RU");
        ok(PageTranslation.offline("Thanks, a whole arbitrary page.",PageTranslation.Language.ARMENIAN).isEmpty(),"Unknown text never guessed");
        String full=String.join(" ",Collections.nCopies(2200,"Անահիտ"))+"📚 конец";
        List<String> parts=PageTranslation.split(full);
        ok(parts.size()>1&&String.join("",parts).equals(full)&&parts.stream().allMatch(p->p.length()<=4500),"Long input exact, no truncation");
        List<String> edge=PageTranslation.split("x".repeat(4499)+"📚"+"x");
        ok(edge.size()==2&&edge.get(1).startsWith("📚"),"No broken supplementary character");
        String key="ExampleRestrictedKey0123456789abc";
        for(PageTranslation.Language lang:PageTranslation.Language.values()){
            String t=TranslationCloud.translate("example",lang,key,(k,body)->{
                ok(k.equals(key)&&!body.has("key")&&body.length()==3&&body.getString("target").equals(lang.code)
                        &&body.getJSONArray("q").getString(0).equals("example")&&body.getString("format").equals("text"),
                        "Only text, target and format sent in body; key is separate");
                return new JSONObject("{\"data\":{\"translations\":[{\"translatedText\":\"test\"}]}}");
            });
            ok(t.equals("test"),"Transport contract: "+lang.code);
        }
        try{TranslationCloud.translate("private",PageTranslation.Language.ARMENIAN,"",(k,body)->{
            throw new AssertionError("Transport called with missing key");
        });throw new AssertionError("Missing key accepted");}catch(IllegalArgumentException expected){}
        try{TranslationCloud.translate("hello",PageTranslation.Language.ARMENIAN,key,(k,body)->new JSONObject("{}"));
            throw new AssertionError("Missing response accepted");}catch(java.io.IOException expected){}
        if(args.length>0){
            Class.forName("org.sqlite.JDBC");
            Path tmp=Files.createTempDirectory(Paths.get(args[0]),"translation-");
            LibraryStore db=new LibraryStore(new Context(tmp.toFile(),tmp.toFile()));
            StringBuilder para=new StringBuilder();
            for(int i=0;i<900;i++)para.append("строка").append(i).append(" ");
            String original=para.toString().trim();
            String id="a".repeat(64);
            db.add(id,new ReaderCore.Book("Test","PDF","",Arrays.asList(
                    new ReaderCore.Piece(1,"page","",original,"OCR · rus"),
                    new ReaderCore.Piece(2,"page","","другая страница","")),2));
            db.add("b".repeat(64),new ReaderCore.Book("Other edition","PDF","",
                    Collections.singletonList(new ReaderCore.Piece(1,"page","","чужое издание","")),1));
            LibraryStore.Hit hit=db.phrase("строка0",id).get(0);
            String indexed=db.indexedLocation(hit);
            ok(indexed.equals(original),"Whole indexed page reconstructed without overlaps, correct edition and page");
        }
        System.out.println("PASS: built-in HY/RU/EN phrasebook; complete local page; split; cloud request contract only.");
    }
}
