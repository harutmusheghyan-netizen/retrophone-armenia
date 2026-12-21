package org.retrophone.research;

import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;
import java.util.*;
import java.io.*;
import java.util.function.BooleanSupplier;
import org.json.*;

final class LibraryStore extends SQLiteOpenHelper {
    static final String SAMPLE_ID="demo-alice-v1";
    static final class Summary {
        final String id,title,format;final int sections,pages;
        Summary(String id,String title,String format,int sections,int pages){this.id=id;this.title=title;this.format=format;this.sections=sections;this.pages=pages;}
    }
    static final class Hit {
        final String title,source,type,label,body,method,bookId;final int number;
        Hit(Cursor c){title=c.getString(0);source=c.getString(1);type=c.getString(2);label=c.getString(3);body=c.getString(4);method=c.getString(5);number=c.getInt(6);bookId=c.getString(7);}
        String location(){return (type.equals("page")?"Страница ":"Раздел ")+number+(label.isEmpty()?"":" · "+label);}
    }
    LibraryStore(Context c){this(c,"books.db");}
    LibraryStore(Context c,String database){super(c.getApplicationContext(),database,null,2);}
    @Override public void onConfigure(SQLiteDatabase db){db.setForeignKeyConstraintsEnabled(true);}
    @Override public void onCreate(SQLiteDatabase db){
        db.execSQL("CREATE TABLE books(id TEXT PRIMARY KEY,title TEXT NOT NULL,format TEXT NOT NULL,source TEXT NOT NULL,sections INTEGER NOT NULL,pages INTEGER NOT NULL)");
        db.execSQL("CREATE TABLE passages(id INTEGER PRIMARY KEY,book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,number INTEGER NOT NULL,type TEXT NOT NULL,label TEXT NOT NULL,body TEXT NOT NULL,folded TEXT NOT NULL,method TEXT NOT NULL)");
        db.execSQL("CREATE INDEX book_passages ON passages(book_id)");
        createTransferTables(db);
    }
    private static void createTransferTables(SQLiteDatabase db){
        db.execSQL(LibraryTransfer.CREATE_MARKS);db.execSQL(LibraryTransfer.POSITION_INDEX);
    }
    @Override public void onUpgrade(SQLiteDatabase db,int a,int b){
        if(a==1&&b==2)createTransferTables(db);
        else throw new IllegalStateException("Unsupported database version");
    }
    boolean add(String id,ReaderCore.Book book) throws java.io.IOException {return add(id,book,()->false);}
    boolean add(String id,ReaderCore.Book book,java.util.function.BooleanSupplier cancelled) throws java.io.IOException {
        ReaderCore.checkCancelled(cancelled);
        SQLiteDatabase db=getWritableDatabase();db.beginTransaction();
        try{
            Set<Integer> positions=new HashSet<>();for(ReaderCore.Piece piece:book.pieces)positions.add(piece.number);
            boolean existing;
            try(Cursor c=db.rawQuery("SELECT 1 FROM books WHERE id=?",new String[]{id})){existing=c.moveToFirst();}
            Set<Integer> prior=new HashSet<>();
            if(existing){
                try(Cursor c=db.rawQuery("SELECT DISTINCT number FROM passages WHERE book_id=?",new String[]{id})){while(c.moveToNext())prior.add(c.getInt(0));}
                if(prior.containsAll(positions)){db.setTransactionSuccessful();return false;}
            }
            ContentValues v=new ContentValues();positions.addAll(prior);v.put("sections",positions.size());
            if(existing)db.update("books",v,"id=?",new String[]{id});
            else{
                try(Cursor c=db.rawQuery("SELECT count(*) FROM books",null)){c.moveToFirst();if(c.getInt(0)>=70)throw new IllegalStateException("В этой версии можно хранить до 70 книг.");}
                v.put("id",id);v.put("title",book.title);v.put("format",book.format);v.put("source",book.source);v.put("pages",book.totalPages);
                db.insertOrThrow("books",null,v);
            }
            Set<String> unique=new HashSet<>();int count=0;
            if(existing)try(Cursor c=db.rawQuery("SELECT count(*) FROM passages WHERE book_id=?",new String[]{id})){c.moveToFirst();count=c.getInt(0);}
            for(ReaderCore.Piece p:book.pieces)if(!prior.contains(p.number))for(String part:ReaderCore.chunks(p.text)){
                ReaderCore.checkCancelled(cancelled);
                if(!unique.add(p.type+"\n"+p.number+"\n"+part))continue;
                if(++count>7000)throw new IllegalStateException("Слишком много фрагментов в книге.");
                v=new ContentValues();v.put("book_id",id);v.put("number",p.number);v.put("type",p.type);
                v.put("label",p.label);v.put("body",part);v.put("folded",ReaderCore.folded(part));v.put("method",p.method);
                db.insertOrThrow("passages",null,v);
            }
            ReaderCore.checkCancelled(cancelled);
            db.setTransactionSuccessful();return true;
        }finally{db.endTransaction();}
    }
    List<Summary> books(){
        List<Summary> a=new ArrayList<>();
        try(Cursor c=getReadableDatabase().rawQuery("SELECT id,title,format,sections,pages FROM books ORDER BY title COLLATE NOCASE",null)){
            while(c.moveToNext())a.add(new Summary(c.getString(0),c.getString(1),c.getString(2),c.getInt(3),c.getInt(4)));
        }
        return a;
    }
    void remove(String id){getWritableDatabase().delete("books","id=?",new String[]{id});}
    List<Hit> search(String q,String only){
        return readPlan(SearchQuery.build(q,only),40);
    }
    List<Hit> phrase(String q,String bookId){return readPlan(SearchQuery.phrase(q,bookId),40);}
    List<Hit> related(String q,String only){return readPlan(SearchQuery.related(q,only),10);}
    private List<Hit> readPlan(SearchQuery plan,int limit){
        if(plan==null)return Collections.emptyList();
        List<Hit> hits=new ArrayList<>();Set<String> seen=new HashSet<>();
        try(Cursor c=getReadableDatabase().rawQuery(plan.sql,plan.args)){
            while(c.moveToNext()&&hits.size()<limit){
                Hit h=new Hit(c);if(SearchQuery.uniquePage(seen,h.bookId,h.type,h.number))hits.add(h);
            }
        }
        return hits;
    }
    String indexedLocation(Hit hit)throws IOException{
        StringBuilder page=new StringBuilder();
        try(Cursor c=getReadableDatabase().rawQuery(
                "SELECT body FROM passages WHERE book_id=? AND type=? AND number=? ORDER BY id",
                new String[]{hit.bookId,hit.type,Integer.toString(hit.number)})){
            while(c.moveToNext()){
                PageTranslation.appendPassage(page,c.getString(0));
                if(page.length()>ReaderCore.MAX_TEXT)throw new IOException("Слишком много текста в одном разделе.");
            }
        }
        return page.toString();
    }
    List<Summary> findBooks(String question,String only){
        List<String> terms=ReaderCore.terms(question,15);
        List<Summary> matches=new ArrayList<>();if(terms.isEmpty())return matches;
        for(Summary book:books()){
            if(only!=null&&!only.equals(book.id))continue;
            String aliases=SAMPLE_ID.equals(book.id)?" Alice Adventures Wonderland Ալիսը հրաշքների աշխարհում":"";
            if(SearchQuery.matchesTitle(question,book.title,aliases))matches.add(book);
        }
        return matches;
    }
    static final class Mark {
        final long id;final int number;
        final String title,source,type,label,body;
        Mark(Cursor c){id=c.getLong(0);number=c.getInt(1);type=c.getString(2);label=c.getString(3);body=c.getString(4);title=c.getString(5);source=c.getString(6);}
        String location(){return (type.equals("page")?"Страница ":"Раздел ")+number+(label.isEmpty()?"":" · "+label);}
    }
    static final class TransferStats{int addedBooks,skippedBooks,passages,marks;}
    private static ContentValues values(JSONObject j,boolean mark)throws JSONException{
        ContentValues v=new ContentValues();
        v.put("book_id",j.getString("book"));
        v.put("number",j.getInt("number"));v.put("type",j.getString("type"));v.put("label",j.getString("label"));
        String body=j.getString("body");v.put("body",body);
        if(mark){v.put("title",j.getString("title"));v.put("source",j.getString("source"));v.put("created",j.getLong("created"));}
        else{v.put("method",j.getString("method"));v.put("folded",ReaderCore.folded(body));}
        return v;
    }
    private static int count(SQLiteDatabase db,String table){
        try(Cursor c=db.rawQuery("SELECT count(*) FROM "+table,null)){c.moveToFirst();return c.getInt(0);}
    }
    private static boolean addMark(SQLiteDatabase db,JSONObject j,int current)throws Exception{
        if(current>=LibraryTransfer.MAX_MARKS){
            try(Cursor c=db.rawQuery("SELECT 1 FROM bookmarks WHERE book_id=? AND number=? AND type=? AND body=?",
                    new String[]{j.getString("book"),Integer.toString(j.getInt("number")),j.getString("type"),j.getString("body")})){
                if(c.moveToFirst())return false;
            }
            throw new IOException("В библиотеке слишком много закладок.");
        }
        return db.insertWithOnConflict("bookmarks",null,values(j,true),SQLiteDatabase.CONFLICT_IGNORE)!=-1;
    }
    boolean bookmark(Hit hit,String excerpt)throws Exception{
        JSONObject r=LibraryTransfer.row("bookmark","book",hit.bookId,"number",hit.number,"type",hit.type,
            "label",hit.label,"body",ReaderCore.clip(excerpt,950),"title",hit.title,"source",hit.source,"created",System.currentTimeMillis());
        LibraryTransfer.validateRecord(r);
        SQLiteDatabase db=getWritableDatabase();db.beginTransaction();
        try{boolean saved=addMark(db,r,count(db,"bookmarks"));db.setTransactionSuccessful();return saved;}
        finally{db.endTransaction();}
    }
    List<Mark> marks(){
        List<Mark> marks=new ArrayList<>();
        try(Cursor c=getReadableDatabase().rawQuery("SELECT id,number,type,label,body,title,source FROM bookmarks ORDER BY created DESC,id DESC",null)){
            while(c.moveToNext())marks.add(new Mark(c));
        }
        return marks;
    }
    void removeMark(long id){getWritableDatabase().delete("bookmarks","id=?",new String[]{Long.toString(id)});}
    TransferStats exportCopy(OutputStream dest,BooleanSupplier cancelled)throws Exception{
        SQLiteDatabase db=getWritableDatabase();db.beginTransactionNonExclusive();
        TransferStats result=new TransferStats();
        try(LibraryTransfer.Writer w=new LibraryTransfer.Writer(dest)){
            try(Cursor c=db.rawQuery(LibraryTransfer.BOOKS_SQL,null)){
                while(c.moveToNext()){
                    ReaderCore.checkCancelled(cancelled);
                    w.put(LibraryTransfer.row("book","book",c.getString(0),"title",c.getString(1),"format",c.getString(2),"source",c.getString(3),"pages",c.getInt(4)));
                    result.addedBooks++;
                }
            }
            try(Cursor c=db.rawQuery(LibraryTransfer.PASSAGES_SQL,null)){
                while(c.moveToNext()){
                    ReaderCore.checkCancelled(cancelled);
                    w.put(LibraryTransfer.row("passage","book",c.getString(0),"number",c.getInt(1),"type",c.getString(2),"label",c.getString(3),"body",c.getString(4),"method",c.getString(5)));
                    result.passages++;
                }
            }
            try(Cursor c=db.rawQuery(LibraryTransfer.MARKS_SQL,null)){
                while(c.moveToNext()){
                    ReaderCore.checkCancelled(cancelled);
                    w.put(LibraryTransfer.row("bookmark","book",c.getString(0),"number",c.getInt(1),"type",c.getString(2),"label",c.getString(3),"body",c.getString(4),"title",c.getString(5),"source",c.getString(6),"created",c.getLong(7)));
                    result.marks++;
                }
            }
            w.finish();db.setTransactionSuccessful();
        }finally{db.endTransaction();}
        return result;
    }
    TransferStats restoreCopy(InputStream source,BooleanSupplier cancelled)throws Exception{
        SQLiteDatabase db=getWritableDatabase();db.beginTransaction();
        TransferStats result=new TransferStats();
        Set<String> added=new HashSet<>();
        final int booksBefore=count(db,"books"),marksBefore=count(db,"bookmarks");
        try{
            LibraryTransfer.read(source,r->{
                String kind=r.getString("kind"),id=r.getString("book");
                if("book".equals(kind)){
                    try(Cursor c=db.rawQuery("SELECT 1 FROM books WHERE id=?",new String[]{id})){
                        if(c.moveToFirst()){result.skippedBooks++;return;}
                    }
                    if(booksBefore+result.addedBooks>=LibraryTransfer.MAX_BOOKS)
                        throw new IOException("После переноса было бы больше 70 книг. Библиотека не изменена.");
                    ContentValues v=new ContentValues();v.put("id",id);v.put("title",r.getString("title"));v.put("format",r.getString("format"));
                    v.put("source",r.getString("source"));v.put("sections",0);v.put("pages",r.getInt("pages"));
                    db.insertOrThrow("books",null,v);added.add(id);result.addedBooks++;
                }else if("passage".equals(kind)){
                    // Never overwrite or append to an existing edition during a transfer.
                    if(!added.contains(id))return;
                    try(Cursor c=db.rawQuery(LibraryTransfer.HAS_PASSAGE,new String[]{id,Integer.toString(r.getInt("number")),r.getString("type"),r.getString("body")})){
                        if(c.moveToFirst())return;
                    }
                    db.insertOrThrow("passages",null,values(r,false));result.passages++;
                }else if(addMark(db,r,marksBefore+result.marks))result.marks++;
            },cancelled);
            ReaderCore.checkCancelled(cancelled);
            for(String id:added)db.execSQL(LibraryTransfer.RECOUNT,new Object[]{id});
            db.setTransactionSuccessful();
            return result;
        }finally{db.endTransaction();}
    }
    static ReaderCore.Book sample()throws Exception{
        List<ReaderCore.Piece> p=Arrays.asList(
            new ReaderCore.Piece(6,"page","Глава II","“Curiouser and curiouser!” cried Alice. “Now I’m opening out like the largest telescope that ever was!”",""),
            new ReaderCore.Piece(31,"page","Глава VII","Twinkle, twinkle, little bat! How I wonder what you’re at!",""),
            new ReaderCore.Piece(60,"page","Глава XII","The rattling teacups would change to tinkling sheep-bells.",""));
        return new ReaderCore.Book("Алиса в Стране чудес · пример","Демо","https://www.gutenberg.org/ebooks/11",p,0);
    }
}
