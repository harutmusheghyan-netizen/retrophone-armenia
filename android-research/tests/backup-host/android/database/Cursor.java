package android.database;
import java.util.*;
public class Cursor implements AutoCloseable{
 private final List<Object[]> items;private int index=-1;
 public Cursor(List<Object[]> rows){items=rows;}
 public boolean moveToNext(){return ++index<items.size();}
 public boolean moveToFirst(){index=0;return !items.isEmpty();}
 public String getString(int i){return String.valueOf(items.get(index)[i]);}
 public long getLong(int i){return ((Number)items.get(index)[i]).longValue();}
 public int getInt(int i){return (int)getLong(i);}
 public void close(){}
}
