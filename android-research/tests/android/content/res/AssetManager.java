package android.content.res;
import java.io.*;
public class AssetManager {
 private final File folder;
 public AssetManager(File folder){this.folder=folder;}
 public InputStream open(String asset)throws IOException{return new FileInputStream(new File(folder,asset));}
 public InputStream open(String asset,int mode)throws IOException{return open(asset);}
}
