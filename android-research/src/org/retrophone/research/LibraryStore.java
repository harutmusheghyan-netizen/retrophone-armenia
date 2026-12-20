package org.retrophone.research;

import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;
import java.util.*;

final class LibraryStore extends SQLiteOpenHelper {
    static final String SAMPLE_ID="demo-alice-v1";
    static final class Summary {
        final String id,title,format;final int sections,pages;
        Summary(String id,String title,String format,int sections,int pages){this.id=id;this.title=title;this.format=format;this.sections=sections;this.pages=pages;}
    }
    static final class Hit {
        final String title,source,type,label,body,method;final int number;
        Hit(Cursor c){title=c.getString(0);source=c.getString(1);type=c.getString(2);label=c.getString(3);body=c.getString(4);method=c.getString(5);number=c.getInt(6);}
        String location(){return (type.equals("page")?"Страница ":"Раздел ")+number+(label.isEmpty()?"":" · "+label);}
    }
    LibraryStore(Context c){super(c.getApplicationContext(),"books.db",null,1);}
    @Override public void onConfigure(SQLiteDatabase db){db.setForeignKeyConstraintsEnabled(true);}
    @Override public void onCreate(SQLiteDatabase db){
        db.execSQL("CREATE TABLE books(id TEXT PRIMARY KEY,title TEXT NOT NULL,format TEXT NOT NULL,source TEXT NOT NULL,sections INTEGER NOT NULL,pages INTEGER NOT NULL)");
        db.execSQL("CREATE TABLE passages(id INTEGER PRIMARY KEY,book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,number INTEGER NOT NULL,type TEXT NOT NULL,label TEXT NOT NULL,body TEXT NOT NULL,folded TEXT NOT NULL,method TEXT NOT NULL)");
        db.execSQL("CREATE INDEX book_passages ON passages(book_id)");
    }
    @Override public void onUpgrade(SQLiteDatabase db,int a,int b){throw new IllegalStateException("Unsupported database version");}
    boolean add(String id,ReaderCore.Book book) {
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
                if(!unique.add(p.type+"\n"+p.number+"\n"+part))continue;
                if(++count>7000)throw new IllegalStateException("Слишком много фрагментов в книге.");
                v=new ContentValues();v.put("book_id",id);v.put("number",p.number);v.put("type",p.type);
                v.put("label",p.label);v.put("body",part);v.put("folded",ReaderCore.folded(part));v.put("method",p.method);
                db.insertOrThrow("passages",null,v);
            }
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
        List<String> terms=ReaderCore.terms(q,15);if(terms.isEmpty())return Collections.emptyList();
        String expr=String.join("+",Collections.nCopies(terms.size(),"(instr(p.folded,?)>0)"));
        String where=only==null?"":" AND p.book_id=?";
        List<String> args=new ArrayList<>();
        String phrase=ReaderCore.folded(q);args.add(phrase);
        for(String t:terms)args.add(" "+t+" ");
        if(only!=null)args.add(only);
        String sql="SELECT b.title,b.source,p.type,p.label,p.body,p.method,p.number,"+
            "(instr(p.folded,?)>0) AS exact_phrase,"+expr+" AS score FROM passages p JOIN books b ON p.book_id=b.id WHERE score>0"+where+
            " ORDER BY exact_phrase DESC,score DESC,p.number,p.id LIMIT 40";
        List<Hit> hits=new ArrayList<>();
        try(Cursor c=getReadableDatabase().rawQuery(sql,args.toArray(new String[0]))){while(c.moveToNext())hits.add(new Hit(c));}
        return hits;
    }
    static ReaderCore.Book sample()throws Exception{
        List<ReaderCore.Piece> p=Arrays.asList(
            new ReaderCore.Piece(6,"page","Глава II","“Curiouser and curiouser!” cried Alice. “Now I’m opening out like the largest telescope that ever was!”",""),
            new ReaderCore.Piece(31,"page","Глава VII","Twinkle, twinkle, little bat! How I wonder what you’re at!",""),
            new ReaderCore.Piece(60,"page","Глава XII","The rattling teacups would change to tinkling sheep-bells.",""));
        return new ReaderCore.Book("Алиса в Стране чудес · пример","Демо","https://www.gutenberg.org/ebooks/11",p,0);
    }
}
