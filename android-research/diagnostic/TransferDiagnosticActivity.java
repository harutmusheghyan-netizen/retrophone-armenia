package org.retrophone.research;
import android.app.Activity;
import android.os.Bundle;
import android.widget.*;
import java.io.IOException;
import java.util.*;
import java.util.concurrent.*;

public final class TransferDiagnosticActivity extends Activity{
    private final ExecutorService executor=Executors.newSingleThreadExecutor();
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        LinearLayout root=new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        int pad=(int)(20*getResources().getDisplayMetrics().density);root.setPadding(pad,pad,pad,pad);
        ScrollView scroll=new ScrollView(this);scroll.addView(root);setContentView(scroll);
        TextView title=new TextView(this);title.setTextSize(24);title.setText("RetroPhone · проверка переноса");root.addView(title);
        TextView info=new TextView(this);info.setTextSize(16);
        info.setText("Отдельная проверка на вымышленных книгах. Не открывает личную библиотеку и не использует интернет.");
        root.addView(info);
        Button start=new Button(this);start.setText("Запустить 4 проверки");root.addView(start);
        TextView status=new TextView(this);status.setTextSize(16);root.addView(status);
        start.setOnClickListener(v->{
            start.setEnabled(false);status.setText("Проверяю…");
            executor.execute(()->{
                String answer;
                try{List<String> steps=TransferSelfCheck.run(this,()->Thread.currentThread().isInterrupted());
                    answer="Пройдено "+steps.size()+" из 4\n\n✓ "+String.join("\n\n✓ ",steps);
                }catch(Exception e){answer=e instanceof IOException?"Проверка не прошла: "+ReaderCore.clip(e.getMessage(),100):"Не удалось запустить проверку SQLite.";}
                final String text=answer;
                runOnUiThread(()->{if(!isDestroyed()){status.setText(text);start.setEnabled(true);}});
            });
        });
    }
    @Override protected void onDestroy(){executor.shutdownNow();super.onDestroy();}
}
