package org.retrophone.research;

import android.app.*;
import android.content.*;
import android.content.res.ColorStateList;
import android.database.Cursor;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.provider.OpenableColumns;
import android.text.InputType;
import android.view.*;
import android.view.inputmethod.*;
import android.widget.*;
import java.io.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicBoolean;

public final class MainActivity extends Activity {
    private static final int BG=0xff101722, CARD=0xff1b2738, TEXT=0xffeef3f9, MUTED=0xffb0c0d6, GOLD=0xffedbf73, BLUE=0xffa3c9ff;
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private final ExecutorService reader=Executors.newSingleThreadExecutor();
    private final ExecutorService network=Executors.newSingleThreadExecutor();
    private final ExecutorService unified=Executors.newFixedThreadPool(2);
    private final ExecutorService catalogs=Executors.newFixedThreadPool(4);
    private final List<Future<?>> catalogJobs=new ArrayList<>();
    private Future<?> webJob,unifiedWiki,unifiedGutenberg;
    // Accessed only on the serial network worker. Never persisted or sent with a phrase.
    private int cachedGutenbergId;
    private String cachedGutenbergText;
    private int viewGeneration;
    private String translationKey="";
    // Accessed only on the reader worker.
    private BookLexicon lexicon;
    private LibraryStore db;private LinearLayout list;private EditText query;private TextView state,filter,searchState;private Button add,search,books;
    private Button resumePdf;
    private AlertDialog incomingPdfDialog;
    private Intent initialPdfIntent;
    private boolean initializing=true;
    private String only,pendingOcr="";private boolean busy=false;private Button cancel;private final AtomicBoolean cancelImport=new AtomicBoolean();
    @Override public void onCreate(Bundle stateBundle){
        super.onCreate(stateBundle);db=new LibraryStore(this);
        if(stateBundle==null)initialPdfIntent=getIntent();
        LinearLayout root=column();root.setBackgroundColor(BG);
        root.setOnApplyWindowInsetsListener((v,insets)->{
            int l,t,r,b;
            if(android.os.Build.VERSION.SDK_INT>=30){
                android.graphics.Insets x=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());l=x.left;t=x.top;r=x.right;b=x.bottom;
            }else{l=insets.getSystemWindowInsetLeft();t=insets.getSystemWindowInsetTop();r=insets.getSystemWindowInsetRight();b=insets.getStableInsetBottom();}
            v.setPadding(px(16)+l,px(12)+t,px(16)+r,px(10)+b);return insets;
        });
        root.setPadding(px(16),px(12),px(16),px(10));
        getWindow().setSoftInputMode(android.os.Build.VERSION.SDK_INT>=30?WindowManager.LayoutParams.SOFT_INPUT_ADJUST_NOTHING:WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
        TextView brand=label("RETROPHONE ARMENIA",12,GOLD);brand.setTypeface(null,Typeface.BOLD);root.addView(brand);
        TextView title=label("Поиск внутри книг",23,TEXT);title.setTypeface(null,Typeface.BOLD);root.addView(title);
        filter=label("Все книги · офлайн",13,MUTED);root.addView(filter);
        LinearLayout toolbar=new LinearLayout(this);toolbar.setOrientation(LinearLayout.HORIZONTAL);
        add=button("Добавить книгу",true);books=button("Библиотека",false);Button help=button("Справка",false);
        toolbar.addView(add,new LinearLayout.LayoutParams(0,px(52),1.4f));toolbar.addView(books,new LinearLayout.LayoutParams(0,px(52),1f));toolbar.addView(help,new LinearLayout.LayoutParams(0,px(48),.8f));
        query=new EditText(this);query.setSingleLine(true);query.setTextColor(TEXT);query.setHintTextColor(MUTED);
        query.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);
        query.setHint("Например, Curiouser and curiouser");query.setContentDescription("Поисковый запрос");
        query.setImeOptions(EditorInfo.IME_ACTION_SEARCH);
        LinearLayout controls=new LinearLayout(this);controls.setOrientation(LinearLayout.HORIZONTAL);
        controls.addView(query,new LinearLayout.LayoutParams(0,px(49),1));
        search=button("В книгах",true);search.setContentDescription("Найти в книгах");
        controls.addView(search,new LinearLayout.LayoutParams(px(78),px(49)));
        Button internet=button("В интернете",false);internet.setContentDescription("Найти в интернете");
        controls.addView(internet,new LinearLayout.LayoutParams(px(100),px(49)));root.addView(controls);
        Button manual=button("Ответ из инструкции",false);
        manual.setOnClickListener(v->askManual(query.getText().toString().trim()));
        LinearLayout tools=new LinearLayout(this);tools.setOrientation(LinearLayout.HORIZONTAL);
        tools.addView(manual,new LinearLayout.LayoutParams(0,-2,1));
        Button translator=button(offlineTranslatorAvailable()?"Офлайн-переводчик":"Переводчик",false);
        translator.setOnClickListener(v->{if(offlineTranslatorAvailable())openOfflineTranslator("","");else askTranslateText();});
        tools.addView(translator,new LinearLayout.LayoutParams(0,-2,1));
        root.addView(tools);
        searchState=label("",14,TEXT);searchState.setPadding(0,px(4),0,px(4));searchState.setVisibility(View.GONE);root.addView(searchState);
        root.addView(toolbar);
        resumePdf=button("Продолжить OCR",true);resumePdf.setVisibility(View.GONE);
        root.addView(resumePdf,new LinearLayout.LayoutParams(-1,px(46)));
        resumePdf.setOnClickListener(v->pdfMenu());
        state=label("Запуск…",14,MUTED);state.setPadding(0,px(3),0,px(4));root.addView(state);
        cancel=button("Отменить добавление",false);cancel.setVisibility(View.GONE);root.addView(cancel,new LinearLayout.LayoutParams(-1,px(48)));
        cancel.setOnClickListener(v->{cancelImport.set(true);cancel.setEnabled(false);state.setText("Останавливаю после текущей страницы…");});
        ScrollView scrolling=new ScrollView(this);list=column();scrolling.addView(list);root.addView(scrolling,new LinearLayout.LayoutParams(-1,0,1));
        setContentView(root);root.requestApplyInsets();
        add.setOnClickListener(v->chooseMode());search.setOnClickListener(v->runSearch());internet.setOnClickListener(v->startInternet());
        books.setOnClickListener(v->showBooks());help.setOnClickListener(v->help());
        query.setOnEditorActionListener((v,action,event)->{
            if(action==EditorInfo.IME_ACTION_SEARCH||action==EditorInfo.IME_ACTION_DONE||action==EditorInfo.IME_ACTION_GO
                    ||(event!=null&&event.getKeyCode()==KeyEvent.KEYCODE_ENTER&&event.getAction()==KeyEvent.ACTION_UP)){runSearch();return true;}
            return false;
        });
        setBusy(true,"Подготовка библиотеки…");
        worker.execute(()->{
            try{
                PdfCheckpoint.cleanupOrphans(pdfRoot());
                if(!getPreferences(MODE_PRIVATE).getBoolean("demoPrepared",false)){db.add(LibraryStore.SAMPLE_ID,LibraryStore.sample());getPreferences(MODE_PRIVATE).edit().putBoolean("demoPrepared",true).apply();}
                ui(()->{setBusy(false,"Пример «Алиса» доступен. Можно искать или добавить файл.");if(viewGeneration==0)showIntro();initializing=false;Intent incoming=initialPdfIntent;initialPdfIntent=null;offerPdf(incoming);});
            }catch(Exception e){ui(()->{initializing=false;initialPdfIntent=null;setBusy(false,"Не удалось открыть библиотеку.");});}
        });
    }
    @Override protected void onNewIntent(Intent incoming){
        super.onNewIntent(incoming);setIntent(incoming);
        if(initializing){initialPdfIntent=incoming;return;}
        offerPdf(incoming);
    }
    private void offerPdf(Intent incoming){
        if(incoming==null||!PdfIntake.PDF_MIME.equalsIgnoreCase(incoming.getType()))return;
        final String action=incoming.getAction();
        final Uri uri;
        try{
            if(Intent.ACTION_VIEW.equals(action))uri=incoming.getData();
            else if(Intent.ACTION_SEND.equals(action)){
                Object extra=incoming.getParcelableExtra(Intent.EXTRA_STREAM);
                if(extra instanceof Uri)uri=(Uri)extra;
                else if(extra==null&&incoming.getClipData()!=null&&incoming.getClipData().getItemCount()==1)
                    uri=incoming.getClipData().getItemAt(0).getUri();
                else uri=null;
            }else return;
        }catch(RuntimeException invalid){
            message("Не удалось получить PDF. Выберите его через «Добавить книгу».");return;
        }
        boolean one=incoming.getClipData()==null||incoming.getClipData().getItemCount()==1;
        if(uri==null||!PdfIntake.eligible(action,incoming.getType(),uri.getScheme(),one)||uri.getAuthority()==null){
            message("Передайте один PDF-файл, не ссылку. Скачайте его и выберите «Добавить книгу».");return;
        }
        if(busy){message("Сейчас добавляется другая книга. Когда закончится, снова откройте PDF.");return;}
        if(incomingPdfDialog!=null)incomingPdfDialog.dismiss();
        String[] modes={"PDF с готовым текстом","Скан · հայերեն","Скан · русский","Скан · English"};
        String[] lang={"","hye","rus","eng"};
        incomingPdfDialog=new AlertDialog.Builder(this).setTitle("Добавить PDF в библиотеку?")
            .setItems(modes,(d,which)->importOne(uri,lang[which],true))
            .setNegativeButton("Отмена",null).create();
        incomingPdfDialog.setOnDismissListener(v->incomingPdfDialog=null);
        incomingPdfDialog.show();
    }
    private int px(int d){return Math.round(d*getResources().getDisplayMetrics().density);}
    private LinearLayout column(){LinearLayout l=new LinearLayout(this);l.setOrientation(LinearLayout.VERTICAL);return l;}
    private TextView label(String s,int size,int color){TextView t=new TextView(this);t.setText(s);t.setTextSize(size);t.setTextColor(color);return t;}
    private GradientDrawable background(int color){GradientDrawable b=new GradientDrawable();b.setColor(color);b.setCornerRadius(px(10));return b;}
    private Button button(String s,boolean primary){
        Button b=new Button(this);b.setAllCaps(false);b.setText(s);b.setTextSize(13);
        b.setPadding(px(4),0,px(4),0);b.setTextColor(primary?BG:TEXT);
        b.setBackgroundTintList(ColorStateList.valueOf(primary?GOLD:CARD));return b;
    }
    private void ui(Runnable r){runOnUiThread(()->{if(!isFinishing()&&!isDestroyed())r.run();});}
    private void setBusy(boolean value,String message){busy=value;add.setEnabled(!value);books.setEnabled(!value);if(!value)cancel.setVisibility(View.GONE);state.setText(message);refreshPdfButton();}
    private File pdfRoot(){return new File(getFilesDir(),PdfCheckpoint.ROOT);}
    private void refreshPdfButton(){
        if(resumePdf!=null)resumePdf.setVisibility(!busy&&PdfCheckpoint.exists(pdfRoot())?View.VISIBLE:View.GONE);
    }
    private void pdfMenu(){
        if(busy)return;
        new AlertDialog.Builder(this).setTitle("Незавершённое распознавание PDF")
            .setMessage("Распознанные страницы сохранены на телефоне. Продолжить с первой необработанной страницы?")
            .setNegativeButton("Закрыть",null)
            .setNeutralButton("Удалить черновик",(d,w)->discardPdf())
            .setPositiveButton("Продолжить",(d,w)->resumeSavedPdf()).show();
    }
    private void discardPdf(){
        new AlertDialog.Builder(this).setTitle("Удалить черновик PDF?")
            .setMessage("Будут удалены только временная копия PDF и прогресс этого импорта. Библиотека не изменится.")
            .setNegativeButton("Отмена",null).setPositiveButton("Удалить",(d,w)->{
                if(busy)return;setBusy(true,"Удаляю черновик…");
                worker.execute(()->{
                    try{PdfCheckpoint.remove(pdfRoot());ui(()->setBusy(false,"Черновик удалён. Библиотека не изменилась."));}
                    catch(IOException e){ui(()->setBusy(false,"Не удалось удалить черновик."));}
                });
            }).show();
    }
    private void resumeSavedPdf(){
        if(busy)return;
        int gen=++viewGeneration;cancelWeb();message("");list.removeAllViews();
        cancelImport.set(false);cancel.setText("Приостановить OCR");
        cancel.setEnabled(true);cancel.setVisibility(View.VISIBLE);
        setBusy(true,"Открываю сохранённый прогресс PDF…");
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        worker.execute(()->{
            try{
                PdfCheckpoint job=PdfCheckpoint.open(pdfRoot());
                if(job==null)throw new IOException("Нет незавершённого PDF.");
                completePdf(job,gen);
            }catch(Exception e){showPdfError(e);}
            finally{ui(()->getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON));}
        });
    }
    private void completePdf(PdfCheckpoint job,int gen)throws Exception{
        ReaderCore.Book b=PdfBook.resume(this,job,(p,total)->ui(()->{
            if(!cancelImport.get())state.setText("Страница "+p+" из "+total+" · OCR сохраняется по страницам");
        }),cancelImport::get);
        String id=ReaderCore.digest(job.pdf);
        boolean inserted=db.add(id,b,cancelImport::get);
        try{PdfCheckpoint.remove(pdfRoot());}
        catch(IOException ignored){} // A retry uses the same PDF digest and will not duplicate the book.
        int pages=locations(b).size();
        ui(()->{
            setBusy(false,inserted?"PDF сохранён. Страниц с текстом: "+pages+" из "+b.totalPages+".":"Этот PDF уже в библиотеке.");
            if(gen==viewGeneration){
                freshlyImported();
                addBookSearchButton(id,b.title);
            }
        });
    }
    private void showPdfError(Exception e){
        String detail=e instanceof IOException?ReaderCore.clip(e.getMessage(),180):"Не удалось распознать PDF.";
        if(PdfCheckpoint.exists(pdfRoot())){
            int done=0;
            try{PdfCheckpoint job=PdfCheckpoint.open(pdfRoot());if(job!=null)done=job.doneCount();}catch(IOException ignored){}
            if(cancelImport.get()||e instanceof PdfCheckpoint.Paused)
                detail="OCR приостановлено. Сохранено страниц: "+done+". Нажмите «Продолжить OCR».";
            else detail+=" Черновик сохранён.";
        }
        final String status=detail;
        ui(()->setBusy(false,status));
    }
    private void chooseMode(){
        String[] modes={"Обычный файл / PDF с текстом","PDF-скан: русский","PDF-скан: հայերեն","PDF-скан: English"};
        String[] langs={"","rus","hye","eng"};
        new AlertDialog.Builder(this).setTitle("Что добавить?").setItems(modes,(d,p)->{pendingOcr=langs[p];choose();}).setNegativeButton("Отмена",null).show();
    }
    private void choose(){
        Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT);i.addCategory(Intent.CATEGORY_OPENABLE);i.setType("*/*");i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        try{startActivityForResult(i,1);}catch(ActivityNotFoundException e){state.setText("Системный выбор файлов недоступен.");}
    }
    @Override protected void onActivityResult(int request,int result,Intent data){
        super.onActivityResult(request,result,data);
        if(request==1&&result==RESULT_OK&&data!=null&&data.getData()!=null)importOne(data.getData(),pendingOcr);
        if((request==72||request==73)&&result==RESULT_OK&&data!=null&&data.getData()!=null)
            transferLibrary(data.getData(),request==72);
    }
    private String name(Uri uri){
        try(Cursor c=getContentResolver().query(uri,new String[]{OpenableColumns.DISPLAY_NAME},null,null,null)){
            if(c!=null&&c.moveToFirst()&&c.getString(0)!=null)return ReaderCore.clip(c.getString(0),220);
        }catch(Exception ignore){}
        return "";
    }
    private void importOne(Uri uri,String ocr){importOne(uri,ocr,false);}
    private void importOne(Uri uri,String ocr,boolean receivedPdf){
        if(busy)return;
        final int importView=++viewGeneration;cancelWeb();message("");
        if(!ocr.isEmpty()&&PdfCheckpoint.exists(pdfRoot())){message("Сначала продолжите сохранённый PDF или удалите его черновик.");return;}
        cancelImport.set(false);cancel.setText(ocr.isEmpty()?"Отменить добавление":"Приостановить OCR");cancel.setEnabled(true);cancel.setVisibility(View.VISIBLE);
        list.removeAllViews();setBusy(true,ocr.isEmpty()?"Читаю книгу на телефоне…":"Распознаю PDF. Оставьте приложение открытым.");
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        worker.execute(()->{
            File f=null;
            try{
                String filename=name(uri);if(receivedPdf)filename=PdfIntake.title(filename);String type=filename.substring(filename.lastIndexOf('.')+1).toLowerCase(Locale.ROOT);
                if(!Arrays.asList("pdf","epub","fb2","txt","json").contains(type))throw new IOException("Добавьте PDF с текстом, EPUB, FB2, TXT или JSON-экспорт. Для DjVu сначала сделайте экспорт на компьютере.");
                f=File.createTempFile("book-", ".tmp", getCacheDir());
                try(InputStream in=getContentResolver().openInputStream(uri);OutputStream out=new FileOutputStream(f)){
                    if(in==null)throw new IOException("Не удалось открыть выбранный файл.");
                    byte[] b=new byte[32768];int n,size=0;
                    while((n=in.read(b))!=-1){ReaderCore.checkCancelled(cancelImport::get);size+=n;if(size>ReaderCore.MAX_FILE)throw new IOException("Размер файла больше 25 МБ.");out.write(b,0,n);}
                    if(size==0)throw new IOException("Выбран пустой файл.");
                }
                if("pdf".equals(type)&&!ocr.isEmpty()){
                    PdfCheckpoint job=PdfCheckpoint.stage(pdfRoot(),f,filename,ocr,"",cancelImport::get);
                    f.delete();f=null;completePdf(job,importView);return;
                }
                ReaderCore.Book b;
                switch(type){
                    case "pdf":b=PdfBook.read(this,f,filename,ocr,(p,total)->ui(()->{if(!cancelImport.get())state.setText("Обрабатываю PDF · страница "+p+" из "+total);}), cancelImport::get);break;
                    case "epub":b=ReaderCore.epub(f,filename);break;
                    case "fb2":b=ReaderCore.fb2(f,filename);break;
                    case "txt":b=ReaderCore.txt(f,filename);break;
                    default:b=ReaderCore.exported(f);
                }
                final String bookId=ReaderCore.digest(f);
                final boolean inserted=db.add(bookId,b,cancelImport::get);
                ui(()->{
                    if(!inserted){setBusy(false,"Эта книга уже в библиотеке.");if(importView==viewGeneration)addBookSearchButton(bookId,b.title);return;}
                    int textPages=locations(b).size();
                    setBusy(false,"В библиотеке: "+b.title+(b.totalPages>0?" · текст доступен на "+textPages+" из "+b.totalPages+" страниц":""));
                    if(importView!=viewGeneration)return;
                    freshlyImported();
                    list.addView(label("Введите слово или фразу. Поиск откроет фрагмент книги.",16,TEXT));
                    addBookSearchButton(bookId,b.title);
                });
            }catch(Exception e){
                if(!ocr.isEmpty()&&PdfCheckpoint.exists(pdfRoot())){showPdfError(e);return;}
                String detail=e instanceof SecurityException?"Приложение-источник не дало доступ к файлу. Скачайте PDF и выберите его через «Добавить книгу».":
                    e instanceof IOException?ReaderCore.clip(e.getMessage(),220):"Не удалось разобрать файл. Проверьте формат или выберите другой экземпляр.";
                ui(()->setBusy(false,detail));
            }finally{if(f!=null)f.delete();ui(()->getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON));}
        });
    }
    private void addBookSearchButton(String id,String title){
        Button exact=button("Найти точную фразу в этой книге",true);list.addView(exact);
        exact.setOnClickListener(v->askPhrase(title,p->showExactEditionPhrase(id,title,p)));
        Button searchBook=button("Искать по словам в этой книге",false);list.addView(searchBook);
        searchBook.setOnClickListener(v->{
            only=id;filter.setText("Книга: "+title);query.setText("");
            message("Введите слово или фразу из этой книги.");
            query.requestFocus();
            InputMethodManager im=(InputMethodManager)getSystemService(INPUT_METHOD_SERVICE);
            if(im!=null)im.showSoftInput(query,InputMethodManager.SHOW_IMPLICIT);
        });
    }
    private void showExactEditionPhrase(String id,String title,String phrase){
        int gen=++viewGeneration;cancelWeb();list.removeAllViews();
        only=id;filter.setText("Книга: "+title);query.setText(phrase);
        message("Ищу точную фразу в выбранном издании без интернета…");
        list.addView(label(title,16,TEXT));
        Button again=button("Другая фраза в этом издании",false);list.addView(again);
        again.setOnClickListener(v->askPhrase(title,p->showExactEditionPhrase(id,title,p)));
        reader.execute(()->{
            try{
                List<LibraryStore.Hit> hits=db.phrase(phrase,id);
                ui(()->{
                    if(gen!=viewGeneration)return;
                    message(hits.isEmpty()?"Фраза не найдена в индексированном тексте этого издания.":
                            "Точная фраза · "+(hits.size()==40?"первые 40 совпадений по страницам или разделам":hits.size()+" страниц или разделов"));
                    for(LibraryStore.Hit hit:hits)showHit(hit,phrase);
                });
            }catch(Exception e){ui(()->{if(gen==viewGeneration)message("Не удалось прочитать индекс этого издания.");});}
        });
    }
    private void addDownloadedPdfButton(LinearLayout area){
        Button imported=button("Добавить скачанный PDF в библиотеку",false);
        imported.setOnClickListener(v->{if(busy)message("Дождитесь завершения текущего добавления.");else chooseMode();});
        area.addView(imported);
    }
    private void freshlyImported(){
        if(only!=null){only=null;filter.setText("Все книги · офлайн");}
    }
    private void message(String m){searchState.setText(m);searchState.setVisibility(m.isEmpty()?View.GONE:View.VISIBLE);}
    private void showIntro(){
        list.removeAllViews();
        list.addView(label("Поиск работает без интернета: по названию и внутри добавленных книг.",15,MUTED));
        Button demo=button("Проверить поиск: Алиса",true);list.addView(demo);
        demo.setOnClickListener(v->{only=null;filter.setText("Все книги · офлайн");query.setText("Curiouser and curiouser");runSearch();});
    }
    private Set<Integer> locations(ReaderCore.Book b){Set<Integer> r=new HashSet<>();for(ReaderCore.Piece p:b.pieces)r.add(p.number);return r;}
    private void runSearch(){
        cancelWeb();
        final String q=ReaderCore.clip(query.getText().toString().trim(),320);
        if(ReaderCore.terms(q,15).isEmpty()){message("Введите название книги или фразу.");return;}
        InputMethodManager im=(InputMethodManager)getSystemService(INPUT_METHOD_SERVICE);
        if(im!=null)im.hideSoftInputFromWindow(query.getWindowToken(),0);
        final int gen=++viewGeneration;
        list.removeAllViews();message("Ищу в готовом индексе…");
        final String scope=only;
        reader.execute(()->{
            try{
                List<LibraryStore.Hit> hits=db.search(q,scope);
                List<LibraryStore.Summary> titles=db.findBooks(q,scope);
                List<LibraryStore.Hit> related=db.related(q,scope);
                ui(()->{
                    if(gen!=viewGeneration)return;
                    list.removeAllViews();
                    if(hits.isEmpty()&&titles.isEmpty()&&related.isEmpty()){
                        message("В "+(scope==null?"загруженных книгах":"выбранной книге")+" ничего не найдено.");
                        list.addView(label("Проверьте название или попробуйте одно слово. Для внешних источников нажмите «В интернете».",15,MUTED));
                        if(scope==null){Button demo=button("Проверить на примере",false);list.addView(demo);demo.setOnClickListener(v->{query.setText("Curiouser and curiouser");runSearch();});}
                        else{Button all=button("Искать во всех книгах",false);list.addView(all);all.setOnClickListener(v->{only=null;filter.setText("Все книги · офлайн");runSearch();});}
                        return;
                    }
                    message("Книг по названию: "+titles.size()+" · поиск по словам: "+hits.size()+" · по близким терминам: "+related.size());
                    for(LibraryStore.Summary book:titles){
                        Button open=button("Книга: "+book.title,false);list.addView(open);
                        open.setOnClickListener(v->{only=book.id;filter.setText("Книга: "+book.title);message("Введите слово или фразу в выбранной книге.");query.setText("");query.requestFocus();});
                    }
                    Set<String> seen=new HashSet<>();
                    if(!related.isEmpty()){
                        list.addView(label("По близким техническим терминам",15,GOLD));
                        for(LibraryStore.Hit h:related){
                            SearchQuery.uniquePage(seen,h.bookId,h.type,h.number);
                            String key="";
                            for(String candidate:RelatedTerms.forQuery(q).keys)if(ReaderCore.folded(h.body).contains(candidate)){key=candidate.trim();break;}
                            showHit(h,key);
                        }
                    }
                    if(!hits.isEmpty()&&!related.isEmpty())list.addView(label("По введённым словам",15,GOLD));
                    for(LibraryStore.Hit h:hits)if(SearchQuery.uniquePage(seen,h.bookId,h.type,h.number))showHit(h,q);
                });
            }catch(Exception e){ui(()->{if(gen==viewGeneration)message("Не удалось прочитать локальный индекс. Закройте и откройте приложение; книги удалять не нужно.");});}
        });
    }
    private void cancelWeb(){
        for(Future<?> task:catalogJobs)task.cancel(true);
        catalogJobs.clear();
        if(webJob!=null)webJob.cancel(true);
        if(unifiedWiki!=null)unifiedWiki.cancel(true);
        if(unifiedGutenberg!=null)unifiedGutenberg.cancel(true);
    }
    private void startInternet(){
        String q=ReaderCore.clip(query.getText().toString().trim(),320);
        
        if(!getPreferences(MODE_PRIVATE).getBoolean("webNoticeAccepted",false)){
            new AlertDialog.Builder(this).setTitle("Поиск в открытых источниках")
                .setMessage("Некоторые источники получают введённый запрос или его сокращённый вариант. В Project Gutenberg поиск названия и фразы выполняется на телефоне; по сети загружается только выбранная книга. Ваши файлы и локальный индекс не передаются.")
                .setNegativeButton("Отмена",null).setPositiveButton("Искать",(d,w)->{
                    getPreferences(MODE_PRIVATE).edit().putBoolean("webNoticeAccepted",true).apply();
                    fetchInternet(q,null);
                }).show();
        }else fetchInternet(q,null);
    }
    private void openPublicLink(String url){
        if(ReaderCore.safeSource(url).isEmpty()){message("Ссылка недоступна.");return;}
        try{startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(url)).addCategory(Intent.CATEGORY_BROWSABLE));}
        catch(ActivityNotFoundException e){message("Чтобы открыть ссылку, нужен браузер.");}
    }
    private void fetchInternet(String q,GlobalSearch.Mode mode){
        final int gen=++viewGeneration;
        cancelWeb();
        InputMethodManager im=(InputMethodManager)getSystemService(INPUT_METHOD_SERVICE);
        if(im!=null)im.hideSoftInputFromWindow(query.getWindowToken(),0);
        list.removeAllViews();message(mode==null?"Выберите, где искать:":"Ищу в "+mode.source+"…");
        if(mode==null && !ReaderCore.terms(q,1).isEmpty()){
            Button adaptive=button("Подобрать источники по вопросу",true);
            adaptive.setOnClickListener(v->runAdaptive(q));list.addView(adaptive);
        }
        Button automatic=button("Книга + фраза · искать сразу в двух библиотеках",mode==null);
        automatic.setOnClickListener(v->askUnified(q,""));
        list.addView(automatic);
        Button allBooks=button("Найти книгу в семи источниках",mode==null);
        allBooks.setOnClickListener(v->askCatalogs(q));
        list.addView(allBooks);
        Button fromQuestion=button("Ответ из инструкции",mode==null);
        fromQuestion.setOnClickListener(v->askManual(q));
        list.addView(fromQuestion);
        Button gallica=button("Книги и сканы · Gallica (BnF)",false);
        gallica.setOnClickListener(v->askGallica(q,"",""));
        list.addView(gallica);
        Button armenian=button("Армянские книги и рукописи · Հայերեն",false);
        armenian.setOnClickListener(v->showArmenian(q));
        list.addView(armenian);
        Button archive=button("Internet Archive · открытые книги",false);
        archive.setOnClickListener(v->showInternetArchive(q));
        list.addView(archive);
        Button loc=button("Библиотека Конгресса · армянская подборка",false);
        loc.setOnClickListener(v->showLoc(q));
        list.addView(loc);
        if(q.trim().isEmpty()){
            list.addView(label("Для поиска по одному источнику сначала введите запрос на главном экране.",15,MUTED));
            return;
        }
        Button wiki=button("Справка · Википедия",mode==GlobalSearch.Mode.WIKI);
        Button texts=button("Найти книгу и искать внутри · Викитека",mode==GlobalSearch.Mode.BOOKS);
        Button gutenberg=button("Найти книгу и искать внутри · Gutenberg",mode==GlobalSearch.Mode.GUTENBERG);
        Button lib=button("Карточки книг · Open Library",mode==GlobalSearch.Mode.LIBRARY);
        Button paper=button("Статьи · Crossref",mode==GlobalSearch.Mode.PAPER);
        Button browser=button("Весь интернет · открыть браузер",false);
        wiki.setOnClickListener(v->fetchInternet(q,GlobalSearch.Mode.WIKI));
        texts.setOnClickListener(v->fetchInternet(q,GlobalSearch.Mode.BOOKS));
        gutenberg.setOnClickListener(v->fetchInternet(q,GlobalSearch.Mode.GUTENBERG));
        lib.setOnClickListener(v->fetchInternet(q,GlobalSearch.Mode.LIBRARY));
        paper.setOnClickListener(v->fetchInternet(q,GlobalSearch.Mode.PAPER));
        browser.setOnClickListener(v->openPublicLink(GlobalSearch.browserUrl(q)));
        list.addView(wiki);list.addView(texts);list.addView(gutenberg);list.addView(lib);list.addView(paper);list.addView(browser);
        if(mode==null)return;
        if(mode==GlobalSearch.Mode.GUTENBERG){showGutenbergCatalog(q,gen);return;}
        webJob=network.submit(()->{
            try{
                List<GlobalSearch.Hit> hits=GlobalSearch.search(q,mode);
                ui(()->{
                    if(gen!=viewGeneration)return;
                    if(hits.isEmpty())message("В "+mode.source+" ничего не найдено. Попробуйте другой источник.");
                    else{
                        message(mode.source+" · результатов: "+hits.size());
                        for(GlobalSearch.Hit h:hits)showGlobalHit(h,mode.source,mode.kind,q,null);
                    }
                });
            }catch(Exception e){
                ui(()->{if(gen==viewGeneration)message(mode.source+" не ответил. Попробуйте другой источник или браузер.");});
            }
        });
    }
    private void showGlobalHit(GlobalSearch.Hit h,String source,String kind,String originalQuery,Runnable backToResults){
        LinearLayout card=column();card.setBackground(background(CARD));card.setPadding(px(12),px(8),px(12),px(8));
        TextView title=label(h.title,16,TEXT);title.setTypeface(null,Typeface.BOLD);card.addView(title);
        card.addView(label(source+" · "+kind,13,GOLD));
        if(!h.excerpt.isEmpty())card.addView(label(h.excerpt,15,TEXT));
        if(h.work!=null){
            Button inside=button("Искать внутри книги",true);inside.setOnClickListener(v->askBookPhrase(h.work,originalQuery));card.addView(inside);
        }
        if(h.archive!=null && backToResults!=null){
            Button check=button("Проверить, есть ли открытый PDF или EPUB",true);
            check.setOnClickListener(v->archiveDetail(h.archive,backToResults));card.addView(check);
        }
        Button open=button("Открыть источник",false);open.setOnClickListener(v->openPublicLink(h.url));card.addView(open);
        LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,-2);lp.topMargin=px(8);list.addView(card,lp);
    }
    private void runAdaptive(String q){
        final int gen=++viewGeneration;
        cancelWeb();list.removeAllViews();
        message("Подбираю источник по вопросу…");
        Button back=button("Выбрать источник вручную",false);
        back.setOnClickListener(v->fetchInternet(q,null));list.addView(back);
        webJob=network.submit(()->{
            try{
                List<AdaptiveSearch.Attempt> attempts=AdaptiveSearch.search(q);
                ui(()->{if(gen==viewGeneration)renderAdaptive(q,attempts);});
            }catch(Exception e){
                ui(()->{if(gen==viewGeneration)message("Поиск не завершился. Попробуйте изменить запрос или выбрать источник.");});
            }
        });
    }
    private void renderAdaptive(String q,List<AdaptiveSearch.Attempt> attempts){
        ++viewGeneration;cancelWeb();list.removeAllViews();
        Button back=button("Выбрать источник вручную",false);list.addView(back);
        back.setOnClickListener(v->fetchInternet(q,null));
        boolean found=false,unavailable=false;
        for(AdaptiveSearch.Attempt attempt:attempts){
            String prefix=attempt.step.source.label+" · ";
            if(attempt.status==AdaptiveSearch.Status.UNAVAILABLE){
                unavailable=true;list.addView(label(prefix+"не ответил",14,MUTED));continue;
            }
            if(attempt.status==AdaptiveSearch.Status.EMPTY){
                list.addView(label(prefix+"ничего не найдено",14,MUTED));continue;
            }
            found=true;list.addView(label(prefix+"результатов: "+attempt.hits.size(),14,GOLD));
            for(GlobalSearch.Hit h:attempt.hits)showGlobalHit(h,attempt.step.source.label,attempt.step.source.kind,
                    attempt.step.query,()->renderAdaptive(q,attempts));
        }
        message(found?"Найдены материалы по запросу.":"Нет результатов"+(unavailable?" · часть источников недоступна.":"."));
    }
    private void askManual(String initial){
        LinearLayout form=column();form.setPadding(px(20),0,px(20),0);
        EditText input=gallicaField(form,"Например: как настроить GPRS на Nokia 6600?",initial,240);
        Button alarmDemo=button("Пример: будильник Nokia 6600",false);
        alarmDemo.setOnClickListener(v->input.setText("Как поставить будильник на Nokia 6600?"));form.addView(alarmDemo);
        form.addView(label("Проверенные страницы для Nokia 6600 и Nokia 6230. Вопрос не отправляется в интернет. Ссылка открывается только по нажатию.",13,MUTED));
        AlertDialog dialog=new AlertDialog.Builder(this).setTitle("Ответ из инструкции").setView(form)
            .setNegativeButton("Отмена",null).setPositiveButton("Найти ответ",null).create();
        dialog.setOnShowListener(v->dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(w->{
            String q=input.getText().toString().trim();
            if(ReaderCore.terms(q,1).isEmpty()){input.setError("Введите вопрос");return;}
            dialog.dismiss();runManual(q);
        }));dialog.show();
    }
    private void runManual(String q){
        ++viewGeneration;cancelWeb();list.removeAllViews();
        list.addView(label(q,16,TEXT));
        Button edit=button("Уточнить вопрос",true);list.addView(edit);edit.setOnClickListener(v->askManual(q));
        ManualQuestions.Plan p=ManualQuestions.plan(q);
        if(p.status!=ManualQuestions.Status.READY){
            switch(p.status){
                case AMBIGUOUS:message("Укажите одну модель и одну тему.");break;
                case MODEL:message("Укажите точную модель: Nokia 6600 или Nokia 6230.");break;
                case TOPIC:message("Уточните тему: будильник, интернет (GPRS), переадресация или заводские настройки.");break;
                default:message("Для этой модели и темы нет проверенной цитаты. Ответ из другой инструкции не подставлен.");break;
            }
            Button local=button("Искать в моей библиотеке",false);list.addView(local);
            local.setOnClickListener(v->{only=null;filter.setText("Все книги · офлайн");query.setText(q);runSearch();});
            return;
        }
        ManualQuestions.Evidence a=p.evidence();
        message("Найден ответ в проверенной подборке инструкций.");
        LinearLayout card=sourceCard();
        card.addView(label(p.topic.label,16,GOLD));
        card.addView(label(a.summary,16,TEXT));
        card.addView(label("Цитата: «"+a.quote+"»",15,TEXT));
        card.addView(label(p.manual.title()+" · "+a.locator()+" · "+a.section,13,MUTED));
        browserButton(card,"Открыть страницу источника",a.url);
        Button copy=button("Скопировать ответ и источник",false);card.addView(copy);
        copy.setOnClickListener(v->{
            ClipboardManager clipboard=(ClipboardManager)getSystemService(CLIPBOARD_SERVICE);
            if(clipboard==null){message("Буфер обмена недоступен.");return;}
            String text=a.summary+"\n\n«"+a.quote+"»\n"+p.manual.title()+" · "+a.locator()+"\n"+a.url;
            clipboard.setPrimaryClip(ClipData.newPlainText("Ответ из инструкции",text));
            message("Ответ и ссылка скопированы.");
        });
        appendSourceCard(card);
        if(p.topic==ManualQuestions.Topic.DATA||p.topic==ManualQuestions.Topic.FORWARD)
            list.addView(label("Инструкция не подтверждает наличие этой услуги у вашего оператора.",13,MUTED));
    }
    private void askCatalogs(String original){
        LinearLayout form=column();form.setPadding(px(20),0,px(20),0);
        EditText field=gallicaField(form,"Название книги или шифр",original,180);
        form.addView(label("Запрос уйдёт в Викитеку, Gallica, Internet Archive и каталог Немецкой национальной библиотеки. Gutenberg, подборка Библиотеки Конгресса и армянский каталог ищутся на телефоне. Книги не скачиваются автоматически.",13,MUTED));
        AlertDialog dialog=new AlertDialog.Builder(this).setTitle("Поиск книги по семи источникам").setView(form)
            .setNegativeButton("Отмена",null).setPositiveButton("Искать",null).create();
        dialog.setOnShowListener(v->dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(w->{
            String title;
            try{title=BookCatalogs.query(field.getText().toString());}
            catch(IllegalArgumentException e){field.setError(e.getMessage());return;}
            dialog.dismiss();runCatalogs(title);
        }));
        dialog.show();
    }
    private void runCatalogs(String title){
        final int gen=++viewGeneration;
        cancelWeb();list.removeAllViews();message("Ищу книгу в семи источниках…");
        list.addView(label(title,16,GOLD));
        Button edit=button("Изменить название",true);list.addView(edit);edit.setOnClickListener(v->askCatalogs(title));
        Button close=button("Отменить поиск",false);list.addView(close);
        close.setOnClickListener(v->{++viewGeneration;cancelWeb();list.removeAllViews();message("Поиск отменён.");});
        BookCatalogs.Source[] sources=BookCatalogs.Source.values();
        int[] status={0,0,0};
        for(BookCatalogs.Source source:sources){
            LinearLayout group=column();list.addView(group);
            group.addView(label(source.label+" · ищу…",15,MUTED));
            Future<?> task=catalogs.submit(()->{
                BookCatalogs.Result report=BookCatalogs.get(source,title,name->getAssets().open(name));
                ui(()->{
                    if(gen!=viewGeneration||report.status==BookCatalogs.Status.CANCELLED)return;
                    drawCatalog(group,report,title);
                    status[0]++;status[1]+=report.hits.size();
                    if(report.status==BookCatalogs.Status.UNAVAILABLE)status[2]++;
                    if(status[0]<sources.length)message("Проверено источников: "+status[0]+" из "+sources.length+" · карточек: "+status[1]);
                    else{
                        message("Карточек показано: "+status[1]+(status[2]>0?" · источников недоступно: "+status[2]:""));
                        close.setText("К выбору источников");close.setOnClickListener(v->fetchInternet(title,null));
                    }
                });
            });
            catalogJobs.add(task);
        }
    }
    private void drawCatalog(LinearLayout group,BookCatalogs.Result r,String title){
        group.removeAllViews();group.addView(label(r.source.label,16,GOLD));
        if(r.status==BookCatalogs.Status.EMPTY){group.addView(label("Совпадений по названию нет.",14,MUTED));return;}
        if(r.status==BookCatalogs.Status.UNAVAILABLE){group.addView(label("Источник не ответил. Другие каталоги проверены независимо.",14,MUTED));return;}
        for(BookCatalogs.Hit h:r.hits){
            LinearLayout card=sourceCard();card.addView(label(h.title,16,TEXT));card.addView(label(h.note,13,MUTED));
            switch(r.source){
                case GUTENBERG:
                    Button g=button("Искать внутри издания",false);card.addView(g);
                    g.setOnClickListener(v->{GutenbergBooks.Book b=(GutenbergBooks.Book)h.item;askPhrase(b.title,p->insideGutenberg(b,p,title));});
                    break;
                case WIKISOURCE:
                    Button w=button("Искать внутри произведения",false);card.addView(w);
                    w.setOnClickListener(v->askBookPhrase((WikisourceBooks.Work)h.item,title));
                    break;
                case ARCHIVE:
                    Button a=button("Проверить открытые PDF и EPUB",false);card.addView(a);
                    a.setOnClickListener(v->archiveDetail((InternetArchiveBooks.Item)h.item,title));
                    break;
                case GALLICA:
                    Button bnf=button("Искать фразу в индексе Gallica",false);card.addView(bnf);
                    bnf.setOnClickListener(v->askGallica(title,"",""));
                    break;
                case LOC:
                    Button loc=button("Открыть издание в подборке",false);card.addView(loc);
                    loc.setOnClickListener(v->showLoc(((LocBooks.Item)h.item).id));
                    break;
                case DNB:
                case ARMENIAN:break;
            }
            if(h.url!=null&&!h.url.isEmpty())browserButton(card,"Открыть карточку источника",h.url);
            group.addView(card);
        }
        if(r.more){
            Button more=button("Больше результатов в этом источнике",false);group.addView(more);
            more.setOnClickListener(v->{
                switch(r.source){
                    case GUTENBERG:fetchInternet(title,GlobalSearch.Mode.GUTENBERG);break;
                    case WIKISOURCE:fetchInternet(title,GlobalSearch.Mode.BOOKS);break;
                    case ARCHIVE:archiveResults(title);break;
                    case GALLICA:askGallica(title,"","");break;
                    case LOC:showLoc(title);break;
                    case ARMENIAN:showArmenian(title);break;
                    case DNB:openPublicLink(DnbBooks.browserSearch(title));break;
                }
            });
        }
    }
    private void showLoc(String initial){
        ++viewGeneration;cancelWeb();list.removeAllViews();message("Избранные армянские издания Библиотеки Конгресса");
        EditText input=gallicaField(list,"Название или шифр издания",initial,180);
        LinearLayout result=column();
        Button go=button("Искать в подборке",true);list.addView(go);
        go.setOnClickListener(v->{
            InputMethodManager im=(InputMethodManager)getSystemService(INPUT_METHOD_SERVICE);
            if(im!=null)im.hideSoftInputFromWindow(input.getWindowToken(),0);
            drawLoc(result,input.getText().toString());
        });
        Button all=button("Показать все издания подборки",false);list.addView(all);
        all.setOnClickListener(v->{input.setText("");drawLoc(result,"");});
        list.addView(result);
        browserButton(list,"Открыть всю коллекцию Armenian Rarities в браузере",LocBooks.FULL_CATALOG);
        drawLoc(result,initial);
    }
    private void drawLoc(LinearLayout result,String q){
        result.removeAllViews();
        List<LocBooks.Item> cards=LocBooks.search(q);
        result.addView(label(cards.isEmpty()?"В этой подборке совпадений нет. Полная коллекция доступна в браузере.":"Записей в подборке: "+cards.size(),14,MUTED));
        for(LocBooks.Item i:cards){
            LinearLayout card=sourceCard();
            card.addView(label(i.title,16,TEXT));
            card.addView(label(i.shortInfo,14,MUTED));
            browserButton(card,"Открыть карточку Библиотеки Конгресса",i.catalog());
            if(i.downloadable()){
                if(!i.mirror.isEmpty())browserButton(card,"Права и источник PDF · Wikimedia Commons",i.mirror);
                Button save=button("Скачать PDF · "+String.format(Locale.ROOT,"%.1f МБ",i.bytes/1_000_000.0),true);
                card.addView(save);save.setOnClickListener(v->{
                    if(busy){message("Дождитесь завершения текущего импорта.");return;}
                    if(i.ocr&&PdfCheckpoint.exists(pdfRoot())){message("Сначала продолжите предыдущий PDF или удалите его черновик.");return;}
                    new AlertDialog.Builder(this).setTitle(i.title)
                        .setMessage("Источник PDF: "+i.delivery()+". "+(i.ocr?"Это исторический скан. Запустить армянский OCR после скачивания? Результат может содержать ошибки.":"Скачать и добавить в офлайн-библиотеку?"))
                        .setNegativeButton("Отмена",null).setPositiveButton("Скачать",(d,w)->saveLoc(i,save)).show();
                });
            }
            result.addView(card);
        }
    }
    private void saveLoc(LocBooks.Item i,Button save){
        if(busy)return;
        if(i.ocr&&PdfCheckpoint.exists(pdfRoot())){message("Есть незавершённый PDF. Сначала продолжите его.");return;}
        final int gen=viewGeneration;
        save.setEnabled(false);cancelImport.set(false);cancel.setText(i.ocr?"Приостановить OCR":"Отменить добавление");
        cancel.setEnabled(true);cancel.setVisibility(View.VISIBLE);
        setBusy(true,"Скачиваю проверенный PDF…");
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        worker.execute(()->{
            File tmp=null;
            try{
                tmp=File.createTempFile("loc-book-", ".tmp",getCacheDir());
                LocBooks.download(i,tmp,cancelImport::get);
                if(i.ocr){
                    PdfCheckpoint job=PdfCheckpoint.stage(pdfRoot(),tmp,i.title,"hye",i.catalog(),cancelImport::get);
                    tmp.delete();tmp=null;completePdf(job,gen);return;
                }
                ReaderCore.Book b=PdfBook.read(this,tmp,i.title,"",(p,n)->ui(()->{
                    if(!cancelImport.get())state.setText("Читаю PDF · страница "+p+" из "+n);
                }),cancelImport::get);
                ReaderCore.Book indexed=new ReaderCore.Book(i.title,b.format,i.catalog(),b.pieces,b.totalPages);
                int coverage=locations(indexed).size();
                String id=ReaderCore.digest(tmp);
                boolean added=db.add(id,indexed,cancelImport::get);
                ui(()->{
                    setBusy(false,added?"PDF сохранён. Страниц с текстом: "+coverage+" из "+indexed.totalPages+".":"Этот PDF уже в библиотеке.");
                    if(gen==viewGeneration)addBookSearchButton(id,indexed.title);
                });
            }catch(Exception e){
                if(i.ocr&&PdfCheckpoint.exists(pdfRoot())){showPdfError(e);return;}
                String error=e instanceof IOException?ReaderCore.clip(e.getMessage(),200):"Не удалось разобрать PDF.";
                ui(()->setBusy(false,error));
            }finally{
                if(tmp!=null)tmp.delete();
                ui(()->{if(gen==viewGeneration)save.setEnabled(true);getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);});
            }
        });
    }
    private void showInternetArchive(String initial){
        ++viewGeneration;cancelWeb();list.removeAllViews();message("Открытые книги Internet Archive");
        EditText field=gallicaField(list,"Название книги",initial,180);
        list.addView(label("Internet Archive получает название только после нажатия «Найти». Доступ к файлу проверяется отдельно.",14,MUTED));
        Button find=button("Найти по названию",true);list.addView(find);
        find.setOnClickListener(v->{
            String q=field.getText().toString().trim();
            if(ReaderCore.terms(q,1).isEmpty()){field.setError("Введите название книги");return;}
            archiveResults(q);
        });
        Button demo=button("Пример: Алиса в Стране чудес (PDF)",false);list.addView(demo);
        demo.setOnClickListener(v->archiveDetail(new InternetArchiveBooks.Item(InternetArchiveBooks.DEMO,"Alice’s Adventures In Wonderland","Lewis Carroll"),initial));
    }
    private void archiveResults(String q){
        InputMethodManager im=(InputMethodManager)getSystemService(INPUT_METHOD_SERVICE);
        if(im!=null)im.hideSoftInputFromWindow(query.getWindowToken(),0);
        int gen=++viewGeneration;cancelWeb();list.removeAllViews();message("Ищу издания в Internet Archive…");
        Button back=button("Изменить название",false);list.addView(back);
        back.setOnClickListener(v->showInternetArchive(q));
        webJob=network.submit(()->{
            try{
                List<InternetArchiveBooks.Item> books=InternetArchiveBooks.search(q);
                ui(()->{
                    if(gen!=viewGeneration)return;
                    message(books.isEmpty()?"Карточки не найдены. Попробуйте название на языке издания.":"Карточек Internet Archive: "+books.size());
                    for(InternetArchiveBooks.Item book:books){
                        LinearLayout card=sourceCard();
                        card.addView(label(book.title,16,TEXT));
                        if(!book.author.isEmpty())card.addView(label(book.author,14,MUTED));
                        Button view=button("Проверить открытые файлы",true);card.addView(view);
                        view.setOnClickListener(v->archiveDetail(book,q));appendSourceCard(card);
                    }
                });
            }catch(Exception e){ui(()->{if(gen==viewGeneration)message("Каталог Internet Archive недоступен. Это не значит, что книги нет.");});}
        });
    }
    private void archiveDetail(InternetArchiveBooks.Item book,String q){
        archiveDetail(book,()->showInternetArchive(q));
    }
    private void archiveDetail(InternetArchiveBooks.Item book,Runnable returnToSearch){
        int gen=++viewGeneration;cancelWeb();list.removeAllViews();message("Проверяю лицензию и файлы издания…");
        list.addView(label(book.title,16,TEXT));
        browserButton(list,"Открыть карточку в Internet Archive",book.url());
        Button back=button("Назад к результатам",false);list.addView(back);back.setOnClickListener(v->returnToSearch.run());
        webJob=network.submit(()->{
            try{
                List<InternetArchiveBooks.Resource> options=InternetArchiveBooks.options(book);
                ui(()->{
                    if(gen!=viewGeneration)return;
                    if(options.isEmpty()){message("Открытый PDF или EPUB до 25 МБ не подтверждён. Доступна карточка издания.");return;}
                    message("Доступен открытый файл. Загрузка начнётся только после нажатия.");
                    for(InternetArchiveBooks.Resource file:options){
                        Button save=button("Скачать "+file.kind+" в библиотеку · "+String.format(Locale.ROOT,"%.1f МБ",file.bytes/1_000_000.0),true);
                        list.addView(save);
                        save.setOnClickListener(v->{
                            if(busy){message("Сейчас добавляется другая книга.");return;}
                            if("PDF".equals(file.kind)){
                                String[] modes={"PDF с текстом", "Скан · հայերեն", "Скан · русский", "Скан · English"};
                                String[] lang={"","hye","rus","eng"};
                                new AlertDialog.Builder(this).setTitle("Как прочитать PDF?")
                                    .setItems(modes,(d,n)->saveInternetArchive(book,file,lang[n],save))
                                    .setNegativeButton("Отмена",null).show();
                            }else saveInternetArchive(book,file,"",save);
                        });
                    }
                });
            }catch(Exception e){ui(()->{if(gen==viewGeneration)message("Права и наличие файла проверить не удалось. Откройте карточку в браузере.");});}
        });
    }
    private void saveInternetArchive(InternetArchiveBooks.Item item,InternetArchiveBooks.Resource file,String ocr,Button save){
        if(busy)return;
        final int gen=viewGeneration;
        if(!ocr.isEmpty()&&PdfCheckpoint.exists(pdfRoot())){message("Сначала продолжите сохранённый PDF или удалите его черновик.");return;}
        save.setEnabled(false);cancelImport.set(false);cancel.setText(ocr.isEmpty()?"Отменить добавление":"Приостановить OCR");cancel.setEnabled(true);cancel.setVisibility(View.VISIBLE);
        setBusy(true,"Проверяю файл и загружаю из Internet Archive…");
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        worker.execute(()->{
            File tmp=null;
            try{
                tmp=File.createTempFile("archive-book-", ".tmp",getCacheDir());
                InternetArchiveBooks.download(item,file,tmp,cancelImport::get);
                ReaderCore.checkCancelled(cancelImport::get);
                // The selected PDF link names the same licensed file that was indexed.
                String source="PDF".equals(file.kind)?file.url().toExternalForm():item.url();
                if("PDF".equals(file.kind)&&!ocr.isEmpty()){
                    PdfCheckpoint job=PdfCheckpoint.stage(pdfRoot(),tmp,item.title,ocr,source,cancelImport::get);
                    tmp.delete();tmp=null;completePdf(job,gen);return;
                }
                ReaderCore.Book parsed="PDF".equals(file.kind)?
                    PdfBook.read(this,tmp,item.title,ocr,(p,total)->ui(()->{if(!cancelImport.get())state.setText("Читаю PDF · страница "+p+" из "+total);}),cancelImport::get):
                    ReaderCore.epub(tmp,item.title);
                ReaderCore.Book local=new ReaderCore.Book(item.title,parsed.format,source,parsed.pieces,parsed.totalPages);
                int coverage=locations(local).size();
                String id=ReaderCore.digest(tmp);
                boolean added=db.add(id,local,cancelImport::get);
                ui(()->{
                    setBusy(false,added?"Книга сохранена для поиска без интернета."+(local.totalPages>0?" Страниц с текстом: "+coverage+" из "+local.totalPages+".":""):"Этот файл уже есть в библиотеке.");
                    if(gen==viewGeneration)addBookSearchButton(id,local.title);
                });
            }catch(Exception e){
                if(!ocr.isEmpty()&&PdfCheckpoint.exists(pdfRoot())){showPdfError(e);return;}
                String error=e instanceof IOException?ReaderCore.clip(e.getMessage(),200):"Не удалось прочитать файл.";
                ui(()->setBusy(false,error));
            }finally{
                if(tmp!=null)tmp.delete();
                ui(()->{if(gen==viewGeneration)save.setEnabled(true);getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);});
            }
        });
    }
    private void showArmenian(String searchText){
        int gen=++viewGeneration;cancelWeb();list.removeAllViews();
        message("Армянские книги и рукописи");
        EditText field=gallicaField(list,"Название рукописи или шифр",searchText,200);
        Button submit=button("Искать в офлайн-каталоге рукописей",true);
        submit.setOnClickListener(v->{
            String value=field.getText().toString().trim();
            if(ReaderCore.terms(value,1).isEmpty()){field.setError("Введите название или шифр");return;}
            InputMethodManager im=(InputMethodManager)getSystemService(INPUT_METHOD_SERVICE);
            if(im!=null)im.hideSoftInputFromWindow(field.getWindowToken(),0);
            showArmenian(value);
        });
        list.addView(submit);
        Button example=button("Проверить на примере: Ուրբաթագիրք",false);
        example.setOnClickListener(v->showArmenian("Ուրբաթագիրք"));list.addView(example);
        boolean run=!ReaderCore.terms(searchText,1).isEmpty();
        LinearLayout results=column();list.addView(results);
        list.addView(label("Если библиотека даёт скачать PDF, его можно добавить для поиска по тексту.",14,MUTED));
        addDownloadedPdfButton(list);
        browserButton(list,"Հայ գիրք · Национальная библиотека Армении",ArmenianArchive.HAYGIRK);
        browserButton(list,"Համահայկական թվային գրադարան · коллекция книг",ArmenianArchive.ARAR);
        browserButton(list,"DIGILIB · классическая армянская литература",ArmenianArchive.DIGILIB);
        browserButton(list,"Источник каталога рукописей · авторы и лицензия",ArmenianArchive.CREDIT);
        if(!run)return;
        reader.execute(()->{
            try(InputStream in=getAssets().open(ArmenianArchive.ASSET)){
                List<ArmenianArchive.Card> cards=ArmenianArchive.search(in,searchText);
                ui(()->{
                    if(gen!=viewGeneration)return;
                    message(cards.isEmpty()?"В офлайн-каталоге рукописей совпадений нет. Ниже можно открыть библиотеки.":"Карточки рукописей: "+cards.size()+(cards.size()==12?" (первые 12)":""));
                    for(ArmenianArchive.Card c:cards){
                        LinearLayout card=sourceCard();card.addView(label(c.title.isEmpty()?c.mark:c.title,16,TEXT));
                        String details=c.mark+(c.location.isEmpty()?"":" · "+c.location)+(c.date.isEmpty()?"":" · "+c.date);
                        card.addView(label(details,13,GOLD));
                        if(!c.library.isEmpty())card.addView(label(c.library,13,MUTED));
                        if(!c.url.isEmpty())browserButton(card,"Открыть карточку или скан в браузере",c.url);
                        else card.addView(label("Проверьте шифр в каталоге библиотеки.",13,MUTED));
                        results.addView(card);
                    }
                });
            }catch(Exception e){ui(()->{if(gen==viewGeneration)message("Не удалось открыть офлайн-каталог.");});}
        });
    }
    private void browserButton(LinearLayout group,String label,String url){
        Button button=button(label,false);button.setOnClickListener(v->openPublicLink(url));group.addView(button);
    }
    private void askGallica(String title,String author,String phrase){
        LinearLayout form=column();form.setPadding(px(20),0,px(20),0);
        EditText name=gallicaField(form,"Название книги",title,200);
        EditText creator=gallicaField(form,"Автор (необязательно)",author,100);
        EditText words=gallicaField(form,"Фраза внутри книги (необязательно)",phrase,150);
        form.addView(label("Эти поля отправляются в Gallica. Совпадение по OCR ведёт к скану, а не к проверенной цитате.",13,MUTED));
        AlertDialog dialog=new AlertDialog.Builder(this).setTitle("Gallica · Национальная библиотека Франции").setView(form)
            .setNegativeButton("Отмена",null).setPositiveButton("Искать",null).create();
        dialog.setOnShowListener(v->dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(w->{
            if(ReaderCore.terms(name.getText().toString(),1).isEmpty()){name.setError("Введите название книги");return;}
            GallicaBooks.Query q=new GallicaBooks.Query(name.getText().toString(),creator.getText().toString(),words.getText().toString());
            dialog.dismiss();fetchGallica(q);
        }));
        dialog.show();
    }
    private EditText gallicaField(LinearLayout group,String hint,String initial,int limit){
        EditText f=new EditText(this);f.setSingleLine(true);f.setHint(hint);
        f.setFilters(new android.text.InputFilter[]{new android.text.InputFilter.LengthFilter(limit)});
        f.setText(ReaderCore.clip(initial,limit));group.addView(f);return f;
    }
    private void fetchGallica(GallicaBooks.Query q){
        int gen=++viewGeneration;cancelWeb();list.removeAllViews();
        message(q.inText()?"Ищу по распознанному тексту Gallica…":"Ищу в каталоге Gallica…");
        Button edit=button("Изменить запрос Gallica",true);list.addView(edit);
        addDownloadedPdfButton(list);
        edit.setOnClickListener(v->askGallica(q.title,q.author,q.phrase));
        Button cancel=button("Отменить поиск",false);list.addView(cancel);
        cancel.setOnClickListener(v->fetchInternet(q.title,null));
        webJob=network.submit(()->{
            try{
                GallicaBooks.Result r=GallicaBooks.search(q);
                ui(()->{
                    if(gen!=viewGeneration)return;
                    cancel.setText("К выбору источников");
                    if(r.books.isEmpty())message(q.inText()?"По этой фразе Gallica не показала изданий. Это не доказывает, что фразы нет в скане.":"Каталог Gallica не показал изданий по этому названию.");
                    else message((q.inText()?"Совпадения в индексе OCR (не цитаты): ":"Карточки из каталога Gallica: ")+r.books.size());
                    for(GallicaBooks.Book b:r.books){
                        LinearLayout card=sourceCard();card.addView(label(b.title,16,TEXT));
                        String meta=(b.author.isEmpty()?"":b.author)+(b.date.isEmpty()?"":" · "+b.date);
                        if(!meta.isEmpty())card.addView(label(meta,14,MUTED));
                        card.addView(label(q.inText()?"Gallica · совпадение по распознанному тексту":"Gallica · библиографическая запись",13,GOLD));
                        Button open=button("Открыть издание и проверить скан",false);card.addView(open);
                        open.setOnClickListener(v->openPublicLink(b.url()));appendSourceCard(card);
                    }
                    if(q.inText()){
                        Button catalog=button("Искать только по названию и автору",false);list.addView(catalog);
                        catalog.setOnClickListener(v->fetchGallica(new GallicaBooks.Query(q.title,q.author,"")));
                    }
                });
            }catch(GallicaBooks.SlowDown e){ui(()->{if(gen==viewGeneration)message(e.getMessage());});}
            catch(Exception e){ui(()->{if(gen==viewGeneration)message("Gallica не ответила. Это не означает, что книги нет.");});}
        });
    }
    private void askUnified(String title,String phrase){
        LinearLayout form=column();form.setPadding(px(20),0,px(20),0);
        EditText name=new EditText(this),sentence=new EditText(this);
        name.setHint("Название книги");name.setSingleLine(true);name.setText(ReaderCore.clip(title,200));
        sentence.setHint("Слово или фраза из книги");sentence.setSingleLine(true);sentence.setText(phrase);
        name.setFilters(new android.text.InputFilter[]{new android.text.InputFilter.LengthFilter(200)});
        sentence.setFilters(new android.text.InputFilter[]{new android.text.InputFilter.LengthFilter(150)});
        form.addView(name);form.addView(sentence);
        form.addView(label("Викитека получает название и фразу. Для Gutenberg запрос остаётся на телефоне; загружается только текст выбранных изданий.",13,MUTED));
        AlertDialog dialog=new AlertDialog.Builder(this).setTitle("Поиск фразы в книге").setView(form)
            .setNegativeButton("Отмена",null).setPositiveButton("Искать",null).create();
        dialog.setOnShowListener(v->dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(w->{
            String n=name.getText().toString(),p=sentence.getText().toString();
            if(ReaderCore.terms(n,1).isEmpty()){name.setError("Введите название книги");return;}
            if(ReaderCore.terms(p,1).isEmpty()){sentence.setError("Введите слово или фразу");return;}
            UnifiedBooks.Request q=new UnifiedBooks.Request(n,p);
            dialog.dismiss();searchUnified(q);
        }));
        dialog.show();
    }
    private void searchUnified(UnifiedBooks.Request q){
        int generation=++viewGeneration;
        cancelWeb();list.removeAllViews();message("Проверяю две библиотеки…");
        list.addView(label(q.title,16,GOLD));
        Button another=button("Изменить название или фразу",true);list.addView(another);
        another.setOnClickListener(v->askUnified(q.title,q.phrase));
        Button close=button("Отменить поиск",false);list.addView(close);
        close.setOnClickListener(v->{++viewGeneration;cancelWeb();list.removeAllViews();message("Поиск отменён.");});
        LinearLayout wiki=column(),gutenberg=column();
        wiki.addView(label("Викитека · ищу…",15,MUTED));list.addView(wiki);
        gutenberg.addView(label("Project Gutenberg · ищу…",15,MUTED));list.addView(gutenberg);
        int[] result={0,0};
        unifiedWiki=unified.submit(()->{
            try{UnifiedBooks.Report r=UnifiedBooks.wiki(q);ui(()->showUnified(generation,wiki,r,result,close,q));}
            catch(InterruptedIOException ignored){}
        });
        unifiedGutenberg=unified.submit(()->{
            try{UnifiedBooks.Report r=UnifiedBooks.gutenberg(q,()->getAssets().open(GutenbergBooks.INDEX));ui(()->showUnified(generation,gutenberg,r,result,close,q));}
            catch(InterruptedIOException ignored){}
        });
    }
    private void showUnified(int generation,LinearLayout area,UnifiedBooks.Report report,int[] result,Button cancel,UnifiedBooks.Request q){
        if(generation!=viewGeneration||isFinishing()||isDestroyed())return;
        area.removeAllViews();area.addView(label(report.source.label,16,GOLD));
        if(report.discoveryFailed)area.addView(label("Источник недоступен. Другой источник проверяется отдельно.",15,MUTED));
        else if(report.entries.isEmpty())area.addView(label("Не найдено издание по этому названию.",15,MUTED));
        else for(UnifiedBooks.Entry e:report.entries){
            LinearLayout card=sourceCard();
            card.addView(label(e.title,16,TEXT));
            if(!e.where.isEmpty())card.addView(label(e.where,13,GOLD));
            switch(e.kind){
                case QUOTE: card.addView(label(e.quote,16,TEXT));break;
                case NO_MATCH: card.addView(label("В проверенном тексте фраза не найдена.",14,MUTED));break;
                case UNAVAILABLE: card.addView(label("Есть карточка издания; текст не удалось проверить.",14,MUTED));break;
            }
            Button open=button(e.kind==UnifiedBooks.Kind.QUOTE?"Открыть цитату или издание":"Открыть карточку издания",false);
            open.setOnClickListener(v->openPublicLink(e.url));card.addView(open);
            if(e.offline!=null)addOfflineButton(card,e.offline);
            area.addView(card);
        }
        if(report.limited)area.addView(label("В быстром поиске проверены первые два издания.",13,MUTED));
        result[0]++;result[1]+=report.quotes();
        if(result[0]<2)message(result[1]>0?"Уже найдено отрывков: "+result[1]+". Проверяю второй источник…":"Один источник проверен. Ищу во втором…");
        else{
            cancel.setText("К выбору источников");
            cancel.setOnClickListener(v->fetchInternet(q.title,null));
            message(result[1]>0?"Найдено отрывков: "+result[1]:"Подтверждённых отрывков нет. Проверьте статусы источников ниже.");
        }
    }
    private void showGutenbergCatalog(String q,int gen){
        webJob=network.submit(()->{
            try(InputStream in=getAssets().open(GutenbergBooks.INDEX)){
                List<GutenbergBooks.Book> hits=GutenbergBooks.discover(in,q);
                ui(()->{
                    if(gen!=viewGeneration)return;
                    message(hits.isEmpty()?"Нет совпадений в каталоге. Введите название или автора на языке издания.":"Project Gutenberg · найдено: "+hits.size());
                    for(GutenbergBooks.Book b:hits){
                        LinearLayout card=sourceCard();
                        card.addView(label(b.title,16,GOLD));
                        card.addView(label("Project Gutenberg · №"+b.id+" · "+b.language,13,MUTED));
                        if(!b.author.isEmpty())card.addView(label(b.author,15,TEXT));
                        Button inside=button("Искать внутри книги",true);card.addView(inside);
                        inside.setOnClickListener(v->askPhrase(b.title,p->insideGutenberg(b,p,q)));
                        Button open=button("Открыть карточку издания",false);card.addView(open);
                        open.setOnClickListener(v->openPublicLink(b.url()));addOfflineButton(card,b);appendSourceCard(card);
                    }
                });
            }catch(Exception e){ui(()->{if(gen==viewGeneration)message("Не удалось открыть каталог Project Gutenberg.");});}
        });
    }
    private void addOfflineButton(LinearLayout parent,GutenbergBooks.Book b){
        Button save=button("Сохранить книгу для офлайн-поиска",false);
        save.setOnClickListener(v->saveGutenberg(b,save));parent.addView(save);
    }
    private void saveGutenberg(GutenbergBooks.Book book,Button save){
        if(busy){message("Дождитесь завершения текущего добавления книги.");return;}
        save.setEnabled(false);
        final int gen=viewGeneration;
        cancelImport.set(false);cancel.setEnabled(true);cancel.setVisibility(View.VISIBLE);
        setBusy(true,"Загружаю открытый текст для офлайн-библиотеки…");
        worker.execute(()->{
            try{
                String text=GutenbergBooks.download(book);
                ReaderCore.Book edition=GutenbergBooks.forOffline(book,text);
                boolean added=db.add(GutenbergBooks.offlineId(book),edition,cancelImport::get);
                ui(()->{
                    setBusy(false,added?"Книга сохранена для поиска без сети.":"Это издание уже сохранено.");
                    if(gen!=viewGeneration)return;
                    save.setText("Искать в сохранённой книге");
                    save.setOnClickListener(v->{
                        only=GutenbergBooks.offlineId(book);filter.setText("Книга: "+edition.title);
                        query.setText("");query.requestFocus();message("Введите фразу. Интернет не нужен.");
                    });
                    save.setEnabled(true);
                });
            }catch(Exception e){
                String detail=e instanceof GutenbergBooks.Unavailable||cancelImport.get()?e.getMessage():"Книгу не удалось сохранить. Проверьте сеть и лимит библиотеки.";
                ui(()->{setBusy(false,detail);if(gen==viewGeneration)save.setEnabled(true);});
            }
        });
    }
    private LinearLayout sourceCard(){
        LinearLayout card=column();card.setBackground(background(CARD));card.setPadding(px(12),px(8),px(12),px(8));return card;
    }
    private void appendSourceCard(LinearLayout card){
        LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,-2);lp.topMargin=px(8);list.addView(card,lp);
    }
    private void insideGutenberg(GutenbergBooks.Book book,String phrase,String q){
        final int gen=++viewGeneration;
        cancelWeb();
        list.removeAllViews();message("Загружаю выбранный текст и ищу фразу…");
        list.addView(label(book.title,16,TEXT));
        Button again=button("Другая фраза в этой книге",true);list.addView(again);
        again.setOnClickListener(v->askPhrase(book.title,p->insideGutenberg(book,p,q)));
        Button back=button("К списку книг",false);list.addView(back);
        back.setOnClickListener(v->fetchInternet(q,GlobalSearch.Mode.GUTENBERG));
        Button open=button("Открыть книгу в Project Gutenberg",false);list.addView(open);
        open.setOnClickListener(v->openPublicLink(book.url()));
        addOfflineButton(list,book);
        webJob=network.submit(()->{
            try{
                if(cachedGutenbergText==null||cachedGutenbergId!=book.id){
                    String body=GutenbergBooks.download(book);
                    cachedGutenbergText=body;cachedGutenbergId=book.id;
                }
                List<GutenbergBooks.Passage> hits=GutenbergBooks.search(cachedGutenbergText,phrase);
                ui(()->{
                    if(gen!=viewGeneration)return;
                    message(hits.isEmpty()?"Фраза не найдена в тексте выбранного издания. Попробуйте более короткую фразу.":"Абзацев с совпадениями: "+hits.size()+(hits.size()==10?" (первые 10)":""));
                    for(GutenbergBooks.Passage h:hits){
                        LinearLayout card=sourceCard();
                        card.addView(label("Абзац "+h.paragraph+" в электронной версии · без номера страницы",13,GOLD));
                        card.addView(label(h.text,16,TEXT));appendSourceCard(card);
                    }
                });
            }catch(GutenbergBooks.Unavailable e){ui(()->{if(gen==viewGeneration)message(e.getMessage());});}
            catch(Exception e){ui(()->{if(gen==viewGeneration)message("Не удалось загрузить текст. Попробуйте ещё раз или откройте источник.");});}
        });
    }
    private void askBookPhrase(WikisourceBooks.Work book,String originalQuery){
        askPhrase(book.title,p->insideBook(book,p,originalQuery));
    }
    private void askPhrase(String title,java.util.function.Consumer<String> onSearch){
        EditText field=new EditText(this);field.setSingleLine(true);field.setHint("Слово или фраза");
        field.setFilters(new android.text.InputFilter[]{new android.text.InputFilter.LengthFilter(150)});
        field.setInputType(InputType.TYPE_CLASS_TEXT);
        AlertDialog dialog=new AlertDialog.Builder(this).setTitle("Искать в книге").setMessage(title)
            .setView(field).setNegativeButton("Отмена",null).setPositiveButton("Найти",null).create();
        dialog.setOnShowListener(v->{
            dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(w->{
                String phrase=field.getText().toString().trim();
                if(ReaderCore.terms(phrase,1).isEmpty()){field.setError("Введите слово или фразу");return;}
                dialog.dismiss();onSearch.accept(phrase);
            });
            field.requestFocus();
            if(dialog.getWindow()!=null)dialog.getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_VISIBLE);
        });
        dialog.show();
    }
    private void insideBook(WikisourceBooks.Work book,String phrase,String originalQuery){
        final int gen=++viewGeneration;
        cancelWeb();
        list.removeAllViews();message("Ищу фразу только в выбранном издании…");
        list.addView(label(book.title,16,TEXT));
        Button again=button("Другая фраза в этой книге",true);
        again.setOnClickListener(v->askBookPhrase(book,originalQuery));list.addView(again);
        Button back=button("К списку книг",false);
        back.setOnClickListener(v->fetchInternet(originalQuery,GlobalSearch.Mode.BOOKS));list.addView(back);
        Button original=button("Открыть книгу в Викитеке",false);
        original.setOnClickListener(v->openPublicLink(book.url()));list.addView(original);
        webJob=network.submit(()->{
            try{
                List<WikisourceBooks.Passage> hits=WikisourceBooks.searchInside(book,phrase);
                ui(()->{
                    if(gen!=viewGeneration)return;
                    if(hits.isEmpty()){message("В просмотренных разделах фраза не найдена. Попробуйте короче или откройте книгу.");return;}
                    message("Совпадений в выбранном издании: "+hits.size());
                    for(WikisourceBooks.Passage p:hits){
                        LinearLayout card=column();card.setBackground(background(CARD));card.setPadding(px(12),px(8),px(12),px(8));
                        card.addView(label(p.chapter,16,GOLD));card.addView(label(p.text,16,TEXT));
                        Button b=button("Открыть фрагмент в источнике",false);b.setOnClickListener(v->openPublicLink(p.url));card.addView(b);
                        LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,-2);lp.topMargin=px(8);list.addView(card,lp);
                    }
                });
            }catch(Exception e){ui(()->{if(gen==viewGeneration)message("Викитека не ответила. Попробуйте снова или откройте источник.");});}
        });
    }
    private String snippet(String body,String q){
        int at=body.toLowerCase(Locale.ROOT).indexOf(q.toLowerCase(Locale.ROOT));
        if(at<0){
            for(String t:ReaderCore.terms(q,15)){at=body.toLowerCase(Locale.ROOT).indexOf(t);if(at>=0)break;}
        }
        int start=Math.max(0,at-75),end=Math.min(body.length(),start+430);
        return (start>0?"…":"")+body.substring(start,end)+(end<body.length()?"…":"");
    }
    private void showHit(LibraryStore.Hit h,String q){
        LinearLayout box=column();box.setPadding(px(13),px(11),px(13),px(9));box.setBackground(background(CARD));
        TextView t=label(h.title,16,TEXT);t.setTypeface(null,Typeface.BOLD);box.addView(t);
        TextView place=label(h.location()+(h.method.isEmpty()?"":" · "+h.method),13,GOLD);box.addView(place);
        String excerpt=snippet(h.body,q);
        box.addView(label(excerpt,15,TEXT));
        Button mark=button("Сохранить закладку",false);box.addView(mark);
        mark.setOnClickListener(v->{
            mark.setEnabled(false);
            worker.execute(()->{
                try{boolean saved=db.bookmark(h,excerpt);ui(()->mark.setText(saved?"Закладка сохранена":"Уже в закладках"));}
                catch(Exception e){ui(()->{mark.setEnabled(true);message("Не удалось сохранить закладку.");});}
            });
        });
        Button translate=button("page".equals(h.type)?"Перевести страницу":"Перевести раздел",false);box.addView(translate);
        translate.setOnClickListener(v->readTranslation(h,translate));
        Button open=button("Открыть фрагмент",false);box.addView(open);
        open.setOnClickListener(v->{
            AlertDialog.Builder dlg=new AlertDialog.Builder(this).setTitle(h.title).setMessage(h.location()+"\n\n"+h.body).setPositiveButton("Закрыть",null);
            if(!h.source.isEmpty()){
                String pageSource="page".equals(h.type)?InternetArchiveBooks.pdfPageSource(h.source,h.number):"";
                dlg.setNeutralButton(pageSource.isEmpty()?"Источник":"Страница PDF",
                        (d,w)->openPublicLink(pageSource.isEmpty()?h.source:pageSource));
            }
            dlg.show();
        });
        LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,-2);lp.bottomMargin=px(9);list.addView(box,lp);
    }
    private static final String OFFLINE_TRANSLATOR="org.retrophone.translate.offline.TranslatorActivity";
    private static final int OFFLINE_INPUT_LIMIT=16000;
    private boolean offlineTranslatorAvailable(){
        try{getPackageManager().getActivityInfo(new ComponentName(getPackageName(),OFFLINE_TRANSLATOR),0);return true;}
        catch(android.content.pm.PackageManager.NameNotFoundException e){return false;}
    }
    private void openOfflineTranslator(String original,String location){
        Intent intent=new Intent().setClassName(getPackageName(),OFFLINE_TRANSLATOR);
        intent.putExtra("org.retrophone.translate.INPUT",original);
        intent.putExtra("org.retrophone.translate.LOCATION",location);
        try{startActivity(intent);}
        catch(ActivityNotFoundException e){message("Офлайн-переводчик недоступен в этой сборке.");}
    }
    private void translateExtractedLocation(String location,String original){
        if(original.trim().isEmpty()){message("Здесь нет распознанного текста для перевода.");return;}
        if(!offlineTranslatorAvailable()){showTranslation(location,PageTranslation.split(original));return;}
        if(original.length()<=OFFLINE_INPUT_LIMIT){openOfflineTranslator(original,location);return;}
        List<String> parts=PageTranslation.split(original);
        String[] names=new String[parts.size()];
        for(int i=0;i<names.length;i++)names[i]="Часть "+(i+1)+" из "+parts.size();
        new AlertDialog.Builder(this).setTitle("Длинный текст · выбери часть")
                .setItems(names,(d,w)->openOfflineTranslator(parts.get(w),location+" · "+names[w]))
                .setNegativeButton("Отмена",null).show();
    }
    private void readTranslation(LibraryStore.Hit hit,Button button){
        final int gen=viewGeneration;button.setEnabled(false);
        reader.execute(()->{
            try{
                String original=db.indexedLocation(hit);
                ui(()->{
                    button.setEnabled(true);
                    if(gen!=viewGeneration)return;
                    translateExtractedLocation(hit.title+" · "+hit.location(),original);
                });
            }catch(Exception e){ui(()->{
                button.setEnabled(true);
                if(gen==viewGeneration)message("Не удалось прочитать текст для перевода.");
            });}
        });
    }
    private void askTranslateText(){
        LinearLayout form=column();form.setPadding(px(16),px(8),px(16),px(10));
        EditText input=new EditText(this);
        input.setHint("Введи или вставь текст");
        input.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_FLAG_MULTI_LINE);
        input.setMaxLines(5);input.setFilters(new android.text.InputFilter[]{new android.text.InputFilter.LengthFilter(18_000)});
        form.addView(input);
        Button dictionary=button("Словарь и правописание",false);form.addView(dictionary);
        dictionary.setOnClickListener(v->showLexicon(input.getText().toString()));
        form.addView(label("Короткие фразы из словаря переводятся без интернета. Для произвольного текста можно отдельно подключить Google Cloud.",14,MUTED));
        AlertDialog dialog=new AlertDialog.Builder(this).setTitle("Переводчик").setView(form)
                .setNegativeButton("Отмена",null).setPositiveButton("Выбрать язык",null).create();
        dialog.setOnShowListener(v->dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(w->{
            List<String> parts=PageTranslation.split(input.getText().toString());
            if(parts.isEmpty()){input.setError("Введите текст");return;}
            dialog.dismiss();showTranslation("Введённый текст",parts);
        }));
        dialog.show();
    }
    private void showTranslation(String location,List<String> parts){
        LinearLayout form=column();form.setPadding(px(16),px(8),px(16),px(10));
        ScrollView scroll=new ScrollView(this);scroll.addView(form);
        form.addView(label(location,15,GOLD));
        form.addView(label("Без интернета доступны только фразы из словаря. Полный перевод показывает результат здесь же при подключении Google Cloud.",14,MUTED));
        int[] index={0}, generation={0};
        TextView part=label("",14,GOLD), text=label("",15,TEXT), result=label("",15,TEXT);
        text.setTextIsSelectable(true);result.setTextIsSelectable(true);
        form.addView(part);
        Button previous=button("Предыдущая часть",false),next=button("Следующая часть",false);
        Runnable render=()->{
            generation[0]++;
            part.setText("Оригинал · часть "+(index[0]+1)+" из "+parts.size());
            text.setText(parts.get(index[0]));result.setText("");previous.setEnabled(index[0]>0);next.setEnabled(index[0]+1<parts.size());
        };
        if(parts.size()>1){
            form.addView(previous);form.addView(next);
            previous.setOnClickListener(v->{index[0]--;render.run();});
            next.setOnClickListener(v->{index[0]++;render.run();});
        }
        for(PageTranslation.Language lang:PageTranslation.Language.values()){
            Button go=button(lang.label,false);form.addView(go);
            go.setOnClickListener(v->{
                String original=parts.get(index[0]);
                int request=++generation[0];
                String local=PageTranslation.offline(original,lang);
                if(!local.isEmpty()){result.setText(lang.label+" · офлайн-словарь\n"+local);return;}
                String source=BookLexicon.language(BookLexicon.key(original));
                if(original.length()<=64&&!source.isEmpty()&&!source.equals(lang.code)){
                    result.setText("Проверяю офлайн-словарь…");
                    reader.execute(()->{
                        String found="";
                        try{
                            if(lexicon==null)lexicon=BookLexicon.load(name->getAssets().open(name));
                            List<String> options=lexicon.lookup(original,lang);
                            if(!options.isEmpty())found=("en".equals(source)||lang==PageTranslation.Language.ENGLISH?
                                "Словарные значения":"Варианты через английский. Сверь с контекстом")+"\n• "+String.join("\n• ",options);
                        }catch(IOException ignored){}
                        final String answer=found;
                        ui(()->{if(generation[0]!=request)return;
                            if(!answer.isEmpty())result.setText(answer);
                            else offerCloudTranslation(original,lang,result,generation,request);
                        });
                    });
                }else offerCloudTranslation(original,lang,result,generation,request);
            });
        }
        Button settings=button("Подключить или отключить онлайн-перевод",false);
        settings.setOnClickListener(v->askTranslationKey());form.addView(settings);
        Button dictionary=button("Словарь и правописание",false);form.addView(dictionary);
        dictionary.setOnClickListener(v->showLexicon(parts.get(index[0])));
        form.addView(result);form.addView(text);render.run();
        AlertDialog dialog=new AlertDialog.Builder(this).setTitle("Переводчик").setView(scroll)
                .setPositiveButton("Закрыть",null).create();
        dialog.setOnDismissListener(v->generation[0]++);
        dialog.show();
    }
    private void offerCloudTranslation(String original,PageTranslation.Language lang,TextView result,int[] generation,int request){
        result.setText("Офлайн-словарь не переводит этот текст.");
        if(translationKey.isEmpty())askTranslationKey();
        else confirmTranslation(original,lang,result,generation,request);
    }
    private void showLexicon(String initial){
        LinearLayout form=column();form.setPadding(px(14),px(8),px(14),px(12));
        ScrollView scroll=new ScrollView(this);scroll.addView(form);
        EditText word=gallicaField(form,"Одно слово или короткий термин",initial.length()<=42?initial:"",64);
        TextView result=label("",15,TEXT);result.setTextIsSelectable(true);
        form.addView(label("Подсказки словаря не меняют исходный текст. Слово, которого нет в словаре, не обязательно ошибочно.",14,MUTED));
        AlertDialog dialog=new AlertDialog.Builder(this).setTitle("Офлайн-словарь").setView(scroll).setPositiveButton("Закрыть",null).create();
        for(PageTranslation.Language lang:PageTranslation.Language.values()){
            Button to=button(lang.label+" · значение",false);form.addView(to);
            to.setOnClickListener(v->findLexicon(word,result,lang,dialog));
        }
        Button spelling=button("Подсказать написание",true);form.addView(spelling);
        spelling.setOnClickListener(v->findLexicon(word,result,null,dialog));
        form.addView(result);
        browserButton(form,"Источник словаря и лицензия", "https://github.com/Vuizur/Wiktionary-Dictionaries");
        dialog.show();
    }
    private void findLexicon(EditText field,TextView display,PageTranslation.Language lang,AlertDialog dialog){
        final String input=field.getText().toString().trim();
        final String source=BookLexicon.language(BookLexicon.key(input));
        if(source.isEmpty()){field.setError("Введите слово или короткий термин на одном языке");return;}
        display.setText("Ищу в словаре…");
        reader.execute(()->{
            String found;
            try{
                if(lexicon==null)lexicon=BookLexicon.load(name->getAssets().open(name));
                if(lang==null){
                    List<String> candidates=lexicon.suggest(input);
                    found=lexicon.contains(input)?"Такое написание есть в словаре.":candidates.isEmpty()?
                        "Словарь не знает это слово. Возможны имена, термины и словоформы.":
                        "Возможные написания:\n• "+String.join("\n• ",candidates);
                }else if(source.equals(lang.code))found="Выбери другой язык.";
                else{
                    List<String> senses=lexicon.lookup(input,lang);
                    boolean pivot=!"en".equals(source)&&lang!=PageTranslation.Language.ENGLISH;
                    found=senses.isEmpty()?"Подходящего значения в словаре нет.":
                        (pivot?"Варианты через английский. Сверь с контекстом.":"Словарные значения:")+"\n• "+String.join("\n• ",senses);
                }
            }catch(Exception e){found="Не удалось открыть встроенный словарь.";}
            final String answer=found;ui(()->{if(dialog.isShowing()&&input.equals(field.getText().toString().trim()))display.setText(answer);});
        });
    }
    private void askTranslationKey(){
        EditText input=new EditText(this);
        input.setHint("Ключ Google Cloud (не присылай в чат)");
        input.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_PASSWORD);
        input.setSingleLine(true);
        AlertDialog dialog=new AlertDialog.Builder(this).setTitle("Подключение онлайн-перевода")
            .setMessage("Нужен ключ проекта с включённым Cloud Translation API. Запросы могут оплачиваться по тарифу проекта. Ключ действует до закрытия приложения. Сам по себе он ничего не отправляет.")
            .setView(input).setNegativeButton("Отмена",null)
            .setNeutralButton("Отключить",(d,w)->translationKey="")
            .setPositiveButton("Подключить",null).create();
        dialog.setOnShowListener(v->dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(w->{
            String key=input.getText().toString().trim();
            if(!TranslationCloud.validKey(key)){input.setError("Проверь формат ключа");return;}
            translationKey=key;dialog.dismiss();
        }));
        dialog.show();
    }
    private void confirmTranslation(String original,PageTranslation.Language lang,TextView result,int[] generation,int gen){
        new AlertDialog.Builder(this).setTitle("Отправить текст в Google Cloud?")
            .setMessage("Будет отправлена только выбранная часть, без имени книги и ссылки. Перевод на "+lang.label+" появится в приложении. Возможна оплата по тарифу твоего проекта.")
            .setNegativeButton("Отмена",null)
            .setPositiveButton("Перевести",(d,w)->{
                String key=translationKey;
                if(!TranslationCloud.validKey(key))return;
                result.setText("Перевожу…");
                network.execute(()->{
                    String output;
                    try{output=lang.label+" · машинный перевод\n"+TranslationCloud.translate(original,lang,key);}
                    catch(IOException e){output=e.getMessage();}
                    catch(Exception e){output="Не удалось получить перевод.";}
                    final String answer=output;
                    ui(()->{if(gen==generation[0])result.setText(answer);});
                });
            }).show();
    }
    private void backupOptions(){
        if(busy)return;
        LinearLayout choices=column();
        choices.setPadding(px(20),px(8),px(20),px(4));
        choices.addView(label("Архив содержит индексированный текст, страницы, ссылки и закладки. Исходные файлы и незаконченный OCR не включены. Архив не зашифрован: храните его в личном месте.",14,MUTED));
        Button export=button("Сохранить резервную копию",true);
        Button restore=button("Восстановить книги и закладки",false);
        Button check=button("Проверить перенос на тестовых книгах",false);
        choices.addView(export);choices.addView(restore);choices.addView(check);
        AlertDialog dialog=new AlertDialog.Builder(this).setTitle("Перенос библиотеки")
            .setView(choices).setNegativeButton("Закрыть",null).create();
        export.setOnClickListener(v->{dialog.dismiss();chooseTransfer(true);});
        restore.setOnClickListener(v->{dialog.dismiss();chooseTransfer(false);});
        check.setOnClickListener(v->{dialog.dismiss();checkTransfer();});
        dialog.show();
    }
    private void checkTransfer(){
        if(busy)return;
        cancelImport.set(false);cancel.setText("Отменить");cancel.setEnabled(true);cancel.setVisibility(View.VISIBLE);
        setBusy(true,"Проверяю перенос на отдельных тестовых книгах…");
        worker.execute(()->{
            try{
                List<String> passed=TransferSelfCheck.run(this,cancelImport::get);
                ui(()->{
                    setBusy(false,"Самопроверка переноса прошла.");
                    new AlertDialog.Builder(this).setTitle("Самопроверка: "+passed.size()+" из 4")
                        .setMessage(String.join("\n\n",passed)+"\n\nЛичная библиотека не открывалась. Выбор файла Android проверяется отдельно.")
                        .setPositiveButton("Закрыть",null).show();
                });
            }catch(Exception e){
                String desc=e instanceof IOException&&e.getMessage()!=null?ReaderCore.clip(e.getMessage(),120):"Ошибка тестовой базы.";
                ui(()->setBusy(false,"Самопроверка остановилась: "+desc));
            }
        });
    }
    private void chooseTransfer(boolean export){
        Intent i=new Intent(export?Intent.ACTION_CREATE_DOCUMENT:Intent.ACTION_OPEN_DOCUMENT);
        i.addCategory(Intent.CATEGORY_OPENABLE);
        i.setType(export?"application/gzip":"*/*");
        if(export)i.putExtra(Intent.EXTRA_TITLE,"RetroPhone-Библиотека"+LibraryTransfer.EXT);
        try{startActivityForResult(i,export?72:73);}
        catch(ActivityNotFoundException e){message("На этом устройстве не удалось открыть выбор файла.");}
    }
    private void transferLibrary(Uri uri,boolean export){
        if(busy)return;
        cancelImport.set(false);cancel.setText("Отменить");cancel.setEnabled(true);cancel.setVisibility(View.VISIBLE);
        setBusy(true,export?"Готовлю резервную копию…":"Проверяю и объединяю архив с библиотекой…");
        worker.execute(()->{
            File temp=null;
            try{
                LibraryStore.TransferStats stats;
                if(export){
                    temp=File.createTempFile("library-export-", ".tmp",getCacheDir());
                    try(OutputStream out=new FileOutputStream(temp)){stats=db.exportCopy(out,cancelImport::get);}
                    ReaderCore.checkCancelled(cancelImport::get);
                    try(InputStream in=new FileInputStream(temp);OutputStream out=getContentResolver().openOutputStream(uri,"wt")){
                        if(out==null)throw new IOException("Не удалось открыть выбранное место.");
                        byte[] buffer=new byte[32768];
                        while(true){
                            ReaderCore.checkCancelled(cancelImport::get);
                            int n=in.read(buffer);if(n<0)break;out.write(buffer,0,n);
                        }
                        out.flush();
                    }
                }else{
                    try(InputStream in=getContentResolver().openInputStream(uri)){
                        if(in==null)throw new IOException("Не удалось открыть архив.");
                        stats=db.restoreCopy(in,cancelImport::get);
                    }
                }
                String detail=export?"Архив сохранён. Книг: "+stats.addedBooks+" · закладок: "+stats.marks:
                    "Добавлено книг: "+stats.addedBooks+" · закладок: "+stats.marks+" · уже были: "+stats.skippedBooks+".";
                ui(()->{setBusy(false,detail);message(detail);});
            }catch(Exception e){
                String error=export?"Архив не сохранён полностью. Если создан пустой файл, его можно удалить.":"Архив не восстановлен. Библиотека не изменена.";
                if(e instanceof IOException&&e.getMessage()!=null)error+=" "+ReaderCore.clip(e.getMessage(),145);
                final String detail=error;ui(()->{setBusy(false,detail);message(detail);});
            }finally{if(temp!=null)temp.delete();}
        });
    }
    private void showMarks(int offset){
        if(busy)return;
        final int gen=++viewGeneration;cancelWeb();list.removeAllViews();message("Открываю закладки…");
        Button back=button("Назад в библиотеку",false);list.addView(back);back.setOnClickListener(v->showBooks());
        reader.execute(()->{
            try{
                List<LibraryStore.Mark> items=db.marks();
                ui(()->{
                    if(gen!=viewGeneration)return;
                    message(items.isEmpty()?"Закладок пока нет. Откройте фрагмент в результатах поиска и сохраните его.":"Закладок: "+items.size());
                    for(int n=offset;n<Math.min(items.size(),offset+60);n++){
                        LibraryStore.Mark m=items.get(n);
                        LinearLayout card=sourceCard();card.addView(label(m.title,16,TEXT));
                        card.addView(label(m.location(),13,GOLD));card.addView(label(m.body,15,TEXT));
                        if(!m.source.isEmpty())browserButton(card,"Открыть источник",m.source);
                        Button remove=button("Убрать закладку",false);card.addView(remove);
                        remove.setOnClickListener(v->new AlertDialog.Builder(this).setTitle("Убрать закладку?")
                            .setMessage("Книга и её текст останутся на месте.").setNegativeButton("Отмена",null).setPositiveButton("Убрать",(d,w)->{
                                worker.execute(()->{
                                    try{db.removeMark(m.id);ui(()->{if(gen==viewGeneration)showMarks(0);});}
                                    catch(Exception e){ui(()->{if(gen==viewGeneration)message("Не удалось убрать закладку.");});}
                                });
                            }).show());
                        appendSourceCard(card);
                    }
                    if(offset+60<items.size()){
                        Button next=button("Следующие 60 закладок",false);list.addView(next);next.setOnClickListener(v->showMarks(offset+60));
                    }
                });
            }catch(Exception e){ui(()->{if(gen==viewGeneration)message("Не удалось открыть закладки.");});}
        });
    }
    private void showBooks(){
        if(busy)return;
        ++viewGeneration;cancelWeb();message("");list.removeAllViews();setBusy(true,"Открываю библиотеку…");
        worker.execute(()->{
            try{
                List<LibraryStore.Summary> items=db.books();
                ui(()->{setBusy(false,"Книг в библиотеке: "+items.size());
                    Button marks=button("Закладки",true);list.addView(marks);marks.setOnClickListener(v->showMarks(0));
                    Button transfer=button("Перенос библиотеки",false);list.addView(transfer);transfer.setOnClickListener(v->backupOptions());
                    Button all=button("Искать во всех книгах",false);list.addView(all);
                    all.setOnClickListener(v->{only=null;filter.setText("Все книги · офлайн");list.removeAllViews();state.setText("Введите запрос.");query.requestFocus();});
                    for(LibraryStore.Summary b:items){
                        LinearLayout row=column();row.setPadding(px(12),px(9),px(12),px(9));row.setBackground(background(CARD));
                        row.addView(label(b.title,16,TEXT));
                        row.addView(label(b.format+" · найдено текста в "+b.sections+(b.pages>0?" из "+b.pages+" страниц":" разделах/страницах"),13,MUTED));
                        Button select=button("Искать в этой книге",true);row.addView(select);
                        select.setOnClickListener(v->{only=b.id;filter.setText("Книга: "+b.title);list.removeAllViews();state.setText("Введите запрос для выбранной книги.");query.requestFocus();});
                        Button del=button("Удалить из приложения",false);row.addView(del);
                        del.setOnClickListener(v->new AlertDialog.Builder(this).setTitle("Удалить книгу из приложения?")
                            .setMessage("Исходный файл на телефоне не удалится.").setNegativeButton("Отмена",null).setPositiveButton("Удалить",(di,w)->{
                                setBusy(true,"Удаляю запись…");worker.execute(()->{
                                    try{db.remove(b.id);ui(()->{if(b.id.equals(only)){only=null;filter.setText("Все книги · офлайн");}setBusy(false,"Запись удалена.");showBooks();});}
                                    catch(Exception e){ui(()->setBusy(false,"Не удалось удалить книгу."));}
                                });
                            }).show());
                        LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,-2);lp.bottomMargin=px(9);list.addView(row,lp);
                    }
                });
            }catch(Exception e){ui(()->setBusy(false,"Не удалось открыть список книг."));}
        });
    }
    private void help(){
        new AlertDialog.Builder(this).setTitle("Как пользоваться").setMessage(
            "1. Для проверки введите Curiouser and curiouser: откроется страница 6 примера «Алиса».\n\n"+
            "2. Нажмите «Добавить книгу» и выберите PDF с текстом, EPUB, FB2 или TXT. Поддерживается и JSON из команды export настольного поисковика.\n\n"+
            "3. Введите слово или фразу и нажмите «Найти в книгах». Результат покажет фрагмент и место в книге.\n\n"+
            "Интернет не нужен. Для PDF-скана при добавлении выберите язык OCR. DjVu и результаты полного распознавания с компьютера добавляются через JSON. Кнопка «В интернете» ищет в открытых источниках. Для Gutenberg телефон загружает выбранный текст и ищет в нём на устройстве. Файлы до 25 МБ.")
            .setPositiveButton("Понятно",null).show();
    }
    @Override protected void onDestroy(){cancelImport.set(true);cancelWeb();unified.shutdownNow();catalogs.shutdownNow();network.shutdownNow();reader.shutdown();worker.shutdown();super.onDestroy();}
}
