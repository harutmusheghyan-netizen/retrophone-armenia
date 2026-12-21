package org.retrophone.research;

import android.content.Context;
import java.io.*;
import java.util.*;
import java.util.function.BooleanSupplier;

/** Uses reserved, separate temporary databases and never opens books.db. */
final class TransferSelfCheck {
    private static final String PREFIX="transfer-selfcheck-";
    private static final String EDITION=id('a'), LOCAL=id('b'), CORRUPT=id('c');
    private static final String PHRASE="Փորձնական պահուստային պատճեն";
    private static final String SOURCE="https://example.org/retrophone-selfcheck";
    private static final String METHOD="OCR · hye";
    private static String id(char c){char[] chars=new char[64];Arrays.fill(chars,c);return new String(chars);}
    private static ReaderCore.Book book(String title,String text,int page,String method)throws IOException{
        return new ReaderCore.Book(title,"PDF",SOURCE,Collections.singletonList(new ReaderCore.Piece(page,"page","",text,method)),24);
    }
    private static void require(boolean ok,String step)throws IOException{if(!ok)throw new IOException(step);}
    private static byte[] export(LibraryStore db,BooleanSupplier cancelled)throws Exception{
        ByteArrayOutputStream data=new ByteArrayOutputStream();
        db.exportCopy(data,cancelled);return data.toByteArray();
    }
    static synchronized List<String> run(Context context,BooleanSupplier cancelled)throws Exception{
        Context ctx=context.getApplicationContext();
        for(String old:ctx.databaseList())if(old.matches(PREFIX+"[0-9a-f-]{36}-(send|receive)\\.db"))ctx.deleteDatabase(old);
        String tag=PREFIX+UUID.randomUUID();
        String one=tag+"-send.db",two=tag+"-receive.db";
        List<String> passed=new ArrayList<>();
        try(LibraryStore sender=new LibraryStore(ctx,one);LibraryStore receiver=new LibraryStore(ctx,two)){
            ReaderCore.checkCancelled(cancelled);
            sender.add(EDITION,book("Учебная книга",PHRASE,24,METHOD),cancelled);
            List<LibraryStore.Hit> initial=sender.search(PHRASE,EDITION);
            require(initial.size()==1,"Поиск тестового фрагмента");
            LibraryStore.Hit h=initial.get(0);
            require(sender.bookmark(h,h.body),"Сохранение закладки");
            passed.add("Закладка сохраняется");
            receiver.add(LOCAL,book("Не заменять","Existing local record",1,""),cancelled);
            byte[] archive=export(sender,cancelled);
            LibraryStore.TransferStats received=receiver.restoreCopy(new ByteArrayInputStream(archive),cancelled);
            require(received.addedBooks==1&&received.marks==1,"Восстановление архива");
            List<LibraryStore.Hit> search=receiver.search(PHRASE,EDITION);
            require(search.size()==1&&search.get(0).number==24&&METHOD.equals(search.get(0).method),"Поиск восстановленного текста");
            List<LibraryStore.Mark> marks=receiver.marks();
            require(marks.size()==1&&marks.get(0).number==24&&marks.get(0).body.equals(h.body)&&marks.get(0).source.equals(SOURCE),"Страница и источник закладки");
            passed.add("Текст, страница, источник и закладка восстановлены");
            LibraryStore.TransferStats repeat=receiver.restoreCopy(new ByteArrayInputStream(archive),cancelled);
            require(repeat.addedBooks==0&&repeat.marks==0&&repeat.skippedBooks==1&&receiver.books().size()==2&&receiver.marks().size()==1,"Повторное восстановление");
            require(receiver.search("Existing local record",LOCAL).size()==1,"Сохранение старой книги");
            passed.add("Повтор без дублей; существующая книга на месте");
            sender.add(CORRUPT,book("Не переносить","Broken archive candidate",3,""),cancelled);
            byte[] extended=export(sender,cancelled);
            boolean rejected=false;
            try{receiver.restoreCopy(new ByteArrayInputStream(Arrays.copyOf(extended,extended.length-8)),cancelled);}
            catch(InterruptedIOException e){throw e;}
            catch(IOException expected){rejected=true;}
            require(rejected&&receiver.books().size()==2&&receiver.search("Broken archive candidate",CORRUPT).isEmpty(),"Откат повреждённого архива");
            passed.add("Повреждённый архив отклонён без изменений");
            return passed;
        }finally{
            ctx.deleteDatabase(one);ctx.deleteDatabase(two);
        }
    }
}
