package org.retrophone.research;

import java.nio.file.*;
import java.util.*;

final class BookLexiconCheck {
    static void ok(boolean actual,String msg){if(!actual)throw new AssertionError(msg);}
    public static void main(String[] args)throws Exception{
        Path dir=Paths.get(args[0]);
        BookLexicon d=BookLexicon.load(n->Files.newInputStream(dir.resolve(n)));
        ok(d.hy.size()>13_000&&d.ru.size()>40_000,"Real bundled dictionary size");
        ok(d.lookup("գիրք",PageTranslation.Language.ENGLISH).contains("book"),"HY → EN");
        ok(d.lookup("книга",PageTranslation.Language.ENGLISH).contains("book"),"RU → EN");
        ok(d.lookup("book",PageTranslation.Language.ARMENIAN).contains("գիրք"),"EN → HY");
        ok(d.lookup("book",PageTranslation.Language.RUSSIAN).contains("книга"),"EN → RU");
        ok(d.lookup("գիրք",PageTranslation.Language.RUSSIAN).contains("книга"),"HY → RU pivot");
        ok(d.lookup("книга",PageTranslation.Language.ARMENIAN).contains("գիրք"),"RU → HY pivot");
        ok(d.suggest("кнгиа").contains("книга"),"Russian adjacent swap");
        ok(d.suggest("գրիք").contains("գիրք"),"Armenian adjacent swap");
        ok(d.suggest("boko").contains("book"),"English adjacent swap");
        ok(d.suggest("գիրք").isEmpty(),"Known word is not corrected");
        ok(d.lookup("zzzzzzzzzz",PageTranslation.Language.ARMENIAN).isEmpty(),"No invented reading");
        ok(d.lookup("Переведи всё предложение",PageTranslation.Language.ARMENIAN).isEmpty(),"Not a sentence engine");
        System.out.println("PASS: "+d.hy.size()+" Armenian and "+d.ru.size()+" Russian entries; six directions and spell suggestions.");
    }
}
