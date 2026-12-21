package org.retrophone.research;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.function.BooleanSupplier;
import java.util.zip.*;
import org.json.*;

final class LibraryTransfer {
    static final String EXT=".rprbackup";
    private static final String MAGIC="retrophone-library";
    static final long MAX_TOTAL=300_000_000L;
    static final int MAX_ROW=20_000,MAX_RECORDS=500_000,MAX_BOOKS=70,MAX_PASSAGES=7000,MAX_MARKS=1500;
    interface Sink{void accept(JSONObject row)throws Exception;}
    private static void fail(String s)throws IOException{throw new IOException(s);}
    static JSONObject row(String kind,Object... fields)throws JSONException{
        JSONObject j=new JSONObject().put("kind",kind);
        for(int i=0;i<fields.length;i+=2)j.put((String)fields[i],fields[i+1]);
        return j;
    }
    static final class Writer implements Closeable{
        final OutputStream gzip;boolean finished;boolean closed;long total;int count;
        Writer(OutputStream out)throws IOException,JSONException{
            gzip=new BufferedOutputStream(new GZIPOutputStream(out,32768),32768);
            line(row("header","format",MAGIC,"version",1));
        }
        void put(JSONObject r)throws Exception{
            if(finished||count>=MAX_RECORDS)fail("Слишком много записей в архиве.");
            validateRecord(r);
            line(r);count++;
        }
        void finish()throws IOException,JSONException{
            if(!finished){line(row("end","count",count));finished=true;}
        }
        private void line(JSONObject data)throws IOException{
            byte[] b=data.toString().getBytes(StandardCharsets.UTF_8);
            total+=b.length+1;
            if(b.length>MAX_ROW||total>MAX_TOTAL)fail("Архив превышает допустимый объём.");
            gzip.write(b);gzip.write('\n');
        }
        @Override public void close()throws IOException{if(!closed){closed=true;gzip.close();}}
    }
    private static byte[] line(InputStream in)throws IOException{
        ByteArrayOutputStream b=new ByteArrayOutputStream(512);int n;
        while((n=in.read())!=-1){
            if(n=='\n')return b.toByteArray();
            if(b.size()>=MAX_ROW)fail("Слишком длинная запись в архиве.");
            b.write(n);
        }
        if(b.size()>0)fail("Архив оборвался посередине записи.");
        return null;
    }
    private static JSONObject json(byte[] raw)throws Exception{
        String s=StandardCharsets.UTF_8.newDecoder().decode(java.nio.ByteBuffer.wrap(raw)).toString();
        boolean string=false,escape=false;int depth=0;
        for(int i=0;i<s.length();i++){
            char c=s.charAt(i);
            if(string){if(escape)escape=false;else if(c=='\\')escape=true;else if(c=='"')string=false;continue;}
            if(c=='"'){string=true;continue;}
            if(c=='['||c==']')fail("Неизвестная структура архива.");
            if(c=='{'&&++depth>1)fail("Неизвестная структура архива.");
            if(c=='}'&&--depth<0)fail("Повреждена запись архива.");
        }
        if(string||depth!=0||!s.startsWith("{")||!s.endsWith("}"))fail("Повреждена запись архива.");
        return new JSONObject(s);
    }
    static int read(InputStream src,Sink consumer,BooleanSupplier cancelled)throws Exception{
        try(InputStream in=new BufferedInputStream(new GZIPInputStream(src,32768),32768)){
            byte[] first=line(in);
            if(first==null)fail("Пустой архив.");
            JSONObject h=json(first);
            if(!"header".equals(h.optString("kind"))||!MAGIC.equals(h.optString("format"))||integer(h,"version",1,1)!=1)
                fail("Это не архив RetroPhone Поиск версии 1.");
            int n=0;long total=first.length+1;boolean end=false;
            Set<String> books=new HashSet<>();
            Map<String,Integer> countPerBook=new HashMap<>();
            int marks=0;
            for(byte[] next;(next=line(in))!=null;){
                ReaderCore.checkCancelled(cancelled);
                total+=next.length+1;if(total>MAX_TOTAL||end)fail("Архив превышает лимит или содержит лишние данные.");
                JSONObject row=json(next);
                String type=row.optString("kind");
                if("end".equals(type)){
                    if(integer(row,"count",0,MAX_RECORDS)!=n)fail("Архив неполный.");
                    end=true;continue;
                }
                if(++n>MAX_RECORDS)fail("Слишком много записей в архиве.");
                validateRecord(row);
                String id=row.getString("book");
                if("book".equals(type)){
                    if(!books.add(id)||books.size()>MAX_BOOKS)fail("Повтор книги или слишком много книг.");
                }else if("passage".equals(type)){
                    if(!books.contains(id))fail("Фрагмент ссылается на неизвестную книгу.");
                    int count=countPerBook.getOrDefault(id,0)+1;countPerBook.put(id,count);
                    if(count>MAX_PASSAGES)fail("Слишком много фрагментов одной книги.");
                }else if(++marks>MAX_MARKS)fail("Слишком много закладок.");
                consumer.accept(row);
            }
            if(!end)fail("Архив неполный. Библиотека не изменена.");
            return n;
        }
    }
    static void validateRecord(JSONObject r)throws Exception{
        String kind=text(r,"kind",12,false),id=text(r,"book",90,false);
        if(!id.matches("[0-9a-f]{64}|demo-alice-v1|gutenberg-v1-[1-9][0-9]{0,6}"))fail("Неверный идентификатор книги.");
        if("book".equals(kind)){
            text(r,"title",240,false);text(r,"format",75,false);source(r);integer(r,"pages",0,ReaderCore.MAX_PAGES);
        }else if("passage".equals(kind)||"bookmark".equals(kind)){
            integer(r,"number",1,ReaderCore.MAX_PAGES);
            if(!Arrays.asList("section","page").contains(text(r,"type",8,false)))fail("Неверный тип страницы.");
            text(r,"label",240,true);text(r,"body",1550,false);
            if("passage".equals(kind))text(r,"method",80,true);
            else{text(r,"title",240,false);source(r);integer(r,"created",0,4_102_444_800_000L);}
        }else fail("Неизвестная запись архива.");
    }
    private static void source(JSONObject r)throws Exception{
        String s=text(r,"source",2048,true);
        if(!s.isEmpty()&&ReaderCore.safeSource(s).isEmpty())fail("Небезопасная ссылка в архиве.");
    }
    private static String text(JSONObject r,String key,int cap,boolean empty)throws Exception{
        Object o=r.opt(key);
        if(!(o instanceof String))fail("Неверное поле "+key+".");
        String v=(String)o;
        if(v.length()>cap||(!empty&&v.trim().isEmpty())||v.indexOf('\0')>=0)fail("Неверное поле "+key+".");
        return v;
    }
    private static long integer(JSONObject r,String key,long min,long max)throws Exception{
        Object o=r.opt(key);
        if(!(o instanceof Integer||o instanceof Long))fail("Неверное число "+key+".");
        long v=((Number)o).longValue();if(v<min||v>max)fail("Число вне диапазона.");return v;
    }
    static String position(String type,int number){return type+":"+number;}
    static final String BOOKS_SQL="SELECT id,title,format,source,pages FROM books ORDER BY id";
    static final String PASSAGES_SQL="SELECT book_id,number,type,label,body,method FROM passages ORDER BY book_id,number,id";
    static final String MARKS_SQL="SELECT book_id,number,type,label,body,title,source,created FROM bookmarks ORDER BY id";
    static final String CREATE_MARKS="CREATE TABLE bookmarks(id INTEGER PRIMARY KEY, book_id TEXT NOT NULL, number INTEGER NOT NULL, type TEXT NOT NULL, label TEXT NOT NULL, body TEXT NOT NULL, title TEXT NOT NULL, source TEXT NOT NULL, created INTEGER NOT NULL, UNIQUE(book_id,number,type,body))";
    static final String POSITION_INDEX="CREATE INDEX IF NOT EXISTS book_page_type ON passages(book_id,number,type)";
    static final String HAS_PASSAGE="SELECT 1 FROM passages WHERE book_id=? AND number=? AND type=? AND body=?";
    static final String RECOUNT="UPDATE books SET sections=(SELECT count(DISTINCT number) FROM passages WHERE book_id=books.id) WHERE id=?";
}
