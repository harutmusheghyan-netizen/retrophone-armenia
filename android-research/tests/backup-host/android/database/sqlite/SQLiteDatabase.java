package android.database.sqlite;
import android.content.ContentValues;
import android.database.Cursor;
import java.sql.*;
import java.util.*;
public class SQLiteDatabase {
 public static final int CONFLICT_IGNORE=4;
 final Connection c;
 private boolean successful;
 SQLiteDatabase(String path){
  try{c=DriverManager.getConnection("jdbc:sqlite:"+path);}
  catch(SQLException e){throw fail(e);}
 }
 private RuntimeException fail(Exception e){return new IllegalStateException(e);}
 private PreparedStatement prep(String sql,Object... args)throws SQLException{
  PreparedStatement p=c.prepareStatement(sql);for(int i=0;i<args.length;i++)p.setObject(i+1,args[i]);return p;
 }
 public void execSQL(String s){execSQL(s,new Object[0]);}
 public void execSQL(String s,Object[] args){try(PreparedStatement p=prep(s,args)){p.execute();}catch(SQLException e){throw fail(e);}}
 public Cursor rawQuery(String sql,String[] args){
  try(PreparedStatement p=prep(sql,args==null?new Object[0]:args);ResultSet r=p.executeQuery()){
   List<Object[]> out=new ArrayList<>();int columns=r.getMetaData().getColumnCount();
   while(r.next()){Object[] v=new Object[columns];for(int i=0;i<columns;i++)v[i]=r.getObject(i+1);out.add(v);}return new Cursor(out);
  }catch(SQLException e){throw fail(e);}
 }
 private static Object[] combine(Collection<?> a,String[] b){
  List<Object> v=new ArrayList<>(a);if(b!=null)Collections.addAll(v,b);return v.toArray();
 }
 public long insertOrThrow(String table,String column,ContentValues v){return insertWithOnConflict(table,column,v,0);}
 public long insertWithOnConflict(String table,String column,ContentValues v,int mode){
  String sql="INSERT "+(mode==CONFLICT_IGNORE?"OR IGNORE ":"")+"INTO "+table+"("+String.join(",",v.keySet())+") VALUES ("+String.join(",",Collections.nCopies(v.size(),"?"))+")";
  try(PreparedStatement p=prep(sql,v.values().toArray())){
   if(p.executeUpdate()==0)return -1;
   try(Cursor x=rawQuery("SELECT last_insert_rowid()",null)){x.moveToFirst();return x.getLong(0);}
  }catch(SQLException e){throw fail(e);}
 }
 public int update(String table,ContentValues v,String where,String[] args){
  StringJoiner terms=new StringJoiner(",");
  for(String k:v.keySet())terms.add(k+"=?");
  try(PreparedStatement p=prep("UPDATE "+table+" SET "+terms+" WHERE "+where,combine(v.values(),args))){return p.executeUpdate();}
  catch(SQLException e){throw fail(e);}
 }
 public int delete(String table,String where,String[] args){
  try(PreparedStatement p=prep("DELETE FROM "+table+" WHERE "+where,args==null?new Object[0]:args)){return p.executeUpdate();}
  catch(SQLException e){throw fail(e);}
 }
 public void setForeignKeyConstraintsEnabled(boolean b){execSQL("PRAGMA foreign_keys="+(b?"ON":"OFF"));}
 public void beginTransaction(){try{c.setAutoCommit(false);successful=false;}catch(SQLException e){throw fail(e);}}
 public void beginTransactionNonExclusive(){beginTransaction();}
 public void setTransactionSuccessful(){successful=true;}
 public void endTransaction(){
  try{if(successful)c.commit();else c.rollback();c.setAutoCommit(true);}catch(SQLException e){throw fail(e);}
 }
}
