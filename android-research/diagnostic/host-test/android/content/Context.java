package android.content;
import java.io.File;
public class Context {
 private final File cache;
 public Context(File cache){this.cache=cache;}
 public File getCacheDir(){return cache;}
 public Context getApplicationContext(){return this;}
 public String[] databaseList(){return cache.list();}
 public boolean deleteDatabase(String name){return new File(cache,name).delete();}
}
