package android.database.sqlite;
import java.io.File;
import android.content.Context;
import android.database.Cursor;
public abstract class SQLiteOpenHelper implements AutoCloseable{
 private final Context context;private final String name;private final int version;private SQLiteDatabase db;
 public SQLiteOpenHelper(Context c,String n,Object factory,int v){context=c;name=n;version=v;}
 public void onConfigure(SQLiteDatabase d){}
 public abstract void onCreate(SQLiteDatabase d);
 public abstract void onUpgrade(SQLiteDatabase d,int old,int next);
 public void close(){if(db!=null){try{db.c.close();}catch(java.sql.SQLException e){throw new IllegalStateException(e);}db=null;}}
 public SQLiteDatabase getReadableDatabase(){return getWritableDatabase();}
 public SQLiteDatabase getWritableDatabase(){
  if(db!=null)return db;
  db=new SQLiteDatabase(new File(context.getCacheDir(),name).getAbsolutePath());onConfigure(db);
  try(Cursor c=db.rawQuery("PRAGMA user_version",null)){
   c.moveToFirst();int old=c.getInt(0);
   if(old!=version){
    db.beginTransaction();
    try{if(old==0)onCreate(db);else onUpgrade(db,old,version);
     db.execSQL("PRAGMA user_version="+version);db.setTransactionSuccessful();
    }finally{db.endTransaction();}
   }
  }
  return db;
 }
}
