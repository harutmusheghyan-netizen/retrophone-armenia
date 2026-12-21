package org.retrophone.translate.offline;

import android.app.Activity;
import android.content.*;
import android.net.Uri;
import android.os.Bundle;
import android.view.ViewGroup;
import android.webkit.*;
import android.widget.*;
import java.io.*;
import java.security.MessageDigest;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.*;

public final class TranslatorActivity extends Activity {
    static final String HOST="local.retrophone.invalid";
    static final String ENTRY="https://"+HOST+"/index.html";
    static final String MODEL_DIR="models/nllb/onnx/";
    static final String[] NAMES={"encoder_model_quantized.onnx","decoder_model_merged_quantized.onnx"};
    static final long[] SIZE={419120483L,475505771L};
    static final String[] DIGEST={
        "5cde664eacba07a62f198857ec6c06e09572b1ebb77c8137f1fa99ac604a3a28",
        "dd66608c2a4194e78f95548fa0e64f24302303698c5b09fa8e1f9e16ec00676b"};
    private final ExecutorService files=Executors.newSingleThreadExecutor();
    private Button first,second;
    private TextView status;
    private WebView screen;
    private String initialPayload="{\"text\":\"\",\"location\":\"\"}";
    @Override public void onCreate(Bundle b){
        super.onCreate(b);
        String input=getIntent().getStringExtra("org.retrophone.translate.INPUT");
        String location=getIntent().getStringExtra("org.retrophone.translate.LOCATION");
        if(input!=null&&input.length()<=16000){
            initialPayload="{\"text\":"+org.json.JSONObject.quote(input)+",\"location\":"+
                    org.json.JSONObject.quote(location!=null&&location.length()<=540?location:"")+"}";
        }
        LinearLayout root=new LinearLayout(this);root.setOrientation(LinearLayout.VERTICAL);
        status=new TextView(this);status.setPadding(14,8,14,4);root.addView(status);
        LinearLayout bar=new LinearLayout(this);root.addView(bar);
        first=new Button(this);second=new Button(this);
        bar.addView(first,new LinearLayout.LayoutParams(0,-2,1));
        bar.addView(second,new LinearLayout.LayoutParams(0,-2,1));
        first.setOnClickListener(v->pick(0));second.setOnClickListener(v->pick(1));
        screen=new WebView(this);root.addView(screen,new LinearLayout.LayoutParams(-1,0,1));
        WebSettings s=screen.getSettings();
        s.setJavaScriptEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(false);
        s.setDomStorageEnabled(false);s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        screen.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest req){
                return !ENTRY.equals(req.getUrl().toString());
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view,WebResourceRequest req){
                Uri uri=req.getUrl();
                if(!"GET".equals(req.getMethod())||!"https".equals(uri.getScheme())||!HOST.equals(uri.getHost())||uri.getPort()!=-1)
                    return reject(403);
                String path=uri.getPath();
                if(path==null||path.contains("..")||path.contains("\\"))return reject(403);
                if(path.equals("/initial-text"))return response("application/json",new ByteArrayInputStream(
                    initialPayload.getBytes(StandardCharsets.UTF_8)));
                if(path.equals("/models-ready"))return response("application/json",new ByteArrayInputStream(
                    ("{\"ready\":"+(installed(0)&&installed(1))+"}").getBytes(StandardCharsets.UTF_8)));
                String asset=path.substring(1);
                try{
                    if(asset.startsWith(MODEL_DIR)){
                        for(int i=0;i<NAMES.length;i++)if(asset.equals(MODEL_DIR+NAMES[i])&&installed(i))
                            return response("application/octet-stream",new FileInputStream(model(i)));
                        return reject(404);
                    }
                    return response(media(asset),getAssets().open("web/"+asset));
                }catch(IOException e){return reject(404);}
            }
        });
        root.setOnApplyWindowInsetsListener((v,insets)->{
            if(android.os.Build.VERSION.SDK_INT>=30){
                android.graphics.Insets i=insets.getInsets(android.view.WindowInsets.Type.systemBars()|
                        android.view.WindowInsets.Type.displayCutout()|android.view.WindowInsets.Type.ime());
                v.setPadding(i.left,i.top,i.right,i.bottom);
            }else v.setPadding(insets.getSystemWindowInsetLeft(),insets.getSystemWindowInsetTop(),
                    insets.getSystemWindowInsetRight(),insets.getSystemWindowInsetBottom());
            return insets;
        });
        setContentView(root);root.requestApplyInsets();refresh();screen.loadUrl(ENTRY);
    }
    private File model(int i){return new File(getFilesDir(),NAMES[i]);}
    private boolean installed(int i){return model(i).isFile()&&model(i).length()==SIZE[i];}
    private void refresh(){
        first.setText(installed(0)?"Файл 1 ✓":"Добавить файл 1");
        second.setText(installed(1)?"Файл 2 ✓":"Добавить файл 2");
        status.setText(installed(0)&&installed(1)?"Оба файла модели на устройстве. Интернет не нужен.":
            "Для перевода добавь два файла модели. Словарь доступен сразу.");
    }
    private void pick(int index){
        Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
        try{startActivityForResult(i,40+index);}catch(ActivityNotFoundException e){status.setText("Не удалось открыть выбор файла.");}
    }
    @Override protected void onActivityResult(int request,int result,Intent data){
        super.onActivityResult(request,result,data);
        if(request<40||request>41||result!=RESULT_OK||data==null||data.getData()==null)return;
        final int i=request-40;final Uri uri=data.getData();
        if(!"content".equals(uri.getScheme()))return;
        first.setEnabled(false);second.setEnabled(false);status.setText("Проверяю и копирую файл "+(i+1)+"…");
        files.execute(()->{
            String error="";
            File tmp=new File(getFilesDir(),"incoming-model-"+i+".part");
            try{
                if(getFilesDir().getUsableSpace()<SIZE[i]+32_000_000L)throw new IOException("Недостаточно места для модели.");
                MessageDigest sha=MessageDigest.getInstance("SHA-256");
                long total=0;byte[] buffer=new byte[131072];
                try(InputStream in=getContentResolver().openInputStream(uri);OutputStream out=new FileOutputStream(tmp)){
                    if(in==null)throw new IOException("Выбранный файл недоступен.");
                    for(int n;(n=in.read(buffer))!=-1;){
                        if(Thread.currentThread().isInterrupted())throw new InterruptedIOException();
                        total+=n;if(total>SIZE[i])throw new IOException("Выбран не тот файл модели.");
                        sha.update(buffer,0,n);out.write(buffer,0,n);
                    }
                }
                StringBuilder hash=new StringBuilder();
                for(byte value:sha.digest())hash.append(String.format(Locale.ROOT,"%02x",value&255));
                if(total!=SIZE[i]||!DIGEST[i].equals(hash.toString()))throw new IOException("Файл не совпал с проверенной моделью.");
                if(!tmp.renameTo(model(i)))throw new IOException("Не удалось сохранить модель.");
            }catch(IOException e){error=e instanceof InterruptedIOException?"Импорт остановлен.":e.getMessage();}
            catch(Exception e){error="Не удалось проверить файл.";}
            finally{tmp.delete();}
            final String outcome=error;
            runOnUiThread(()->{if(!isDestroyed()){first.setEnabled(true);second.setEnabled(true);refresh();
                if(outcome!=null&&!outcome.isEmpty())status.setText(outcome);}});
        });
    }
    private static WebResourceResponse response(String mime,InputStream in){
        return new WebResourceResponse(mime,mime.startsWith("text/")||mime.equals("application/json")?"UTF-8":null,
            200,"OK",Collections.singletonMap("Cache-Control","no-store"),in);
    }
    private static WebResourceResponse reject(int status){
        return new WebResourceResponse("text/plain","UTF-8",status,status==404?"Not Found":"Forbidden",
            Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));
    }
    private static String media(String asset){
        if(asset.endsWith(".html"))return "text/html";
        if(asset.endsWith(".mjs"))return "text/javascript";
        if(asset.endsWith(".css"))return "text/css";
        if(asset.endsWith(".json"))return "application/json";
        if(asset.endsWith(".wasm"))return "application/wasm";
        return "application/octet-stream";
    }
    @Override protected void onDestroy(){files.shutdownNow();screen.destroy();super.onDestroy();}
}
