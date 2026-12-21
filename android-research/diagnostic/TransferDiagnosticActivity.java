package org.retrophone.research;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.widget.*;
import java.io.IOException;
import java.io.InputStream;
import java.util.*;
import java.util.concurrent.*;

public final class TransferDiagnosticActivity extends Activity{
    private static final int OPEN_ARCHIVE=73;
    private Button start, open;
    private TextView status;
    private final ExecutorService executor=Executors.newSingleThreadExecutor();
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        LinearLayout root=new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        int pad=(int)(20*getResources().getDisplayMetrics().density);root.setPadding(pad,pad,pad,pad);
        ScrollView scroll=new ScrollView(this);scroll.addView(root);setContentView(scroll);
        TextView title=new TextView(this);title.setTextSize(24);title.setText("RetroPhone · проверка копии");root.addView(title);
        TextView info=new TextView(this);info.setTextSize(16);
        info.setText("Выберите копию RetroPhone (.rprbackup) или запустите проверку на вымышленных книгах. Приложение не меняет библиотеку и не использует интернет.");
        root.addView(info);
        open=new Button(this);open.setText("Выбрать резервную копию");root.addView(open);
        start=new Button(this);start.setText("Запустить 4 проверки");root.addView(start);
        status=new TextView(this);status.setTextSize(16);root.addView(status);
        open.setOnClickListener(v -> {
            Intent picker=new Intent(Intent.ACTION_OPEN_DOCUMENT);
            picker.addCategory(Intent.CATEGORY_OPENABLE);
            picker.setType("*/*");
            try{startActivityForResult(picker,OPEN_ARCHIVE);}
            catch(ActivityNotFoundException e){status.setText("На этом устройстве не удалось открыть выбор файла.");}
        });
        start.setOnClickListener(v->{
            busy("Проверяю…");
            executor.execute(()->{
                String answer;
                try{List<String> steps=TransferSelfCheck.run(this,()->Thread.currentThread().isInterrupted());
                    answer="Пройдено "+steps.size()+" из 4\n\n✓ "+String.join("\n\n✓ ",steps);
                }catch(Exception e){answer=e instanceof IOException?"Проверка не прошла: "+ReaderCore.clip(e.getMessage(),100):"Не удалось запустить проверку SQLite.";}
                final String text=answer;
                finishCheck(text);
            });
        });
    }
    private void busy(String text){
        start.setEnabled(false);open.setEnabled(false);status.setText(text);
    }
    private void finishCheck(String text){
        runOnUiThread(()->{if(!isDestroyed()){status.setText(text);start.setEnabled(true);open.setEnabled(true);}});
    }
    @Override protected void onActivityResult(int request,int result,Intent data){
        super.onActivityResult(request,result,data);
        if(request!=OPEN_ARCHIVE || result!=RESULT_OK || data==null || data.getData()==null)return;
        Uri uri=data.getData();
        if(!"content".equals(uri.getScheme())){status.setText("Выберите локальный файл через Android.");return;}
        busy("Читаю резервную копию…");
        executor.execute(()->{
            String message;
            try(InputStream input=getContentResolver().openInputStream(uri)){
                if(input==null)throw new IOException("Файл недоступен.");
                message=ArchiveInspection.scan(input,()->Thread.currentThread().isInterrupted()).describe();
            }catch(Exception e){
                message="Не удалось прочитать копию RetroPhone. Библиотека не изменена.";
            }
            finishCheck(message);
        });
    }
    @Override protected void onDestroy(){executor.shutdownNow();super.onDestroy();}
}
