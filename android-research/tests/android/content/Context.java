package android.content;
import java.io.File;
import android.content.res.AssetManager;
public class Context {
 private final File cache;private final AssetManager assets;
 public Context(File cache,File assets){this.cache=cache;this.assets=new AssetManager(assets);}
 public File getCacheDir(){return cache;}
 public Context getApplicationContext(){return this;}
 public AssetManager getAssets(){return assets;}
}
