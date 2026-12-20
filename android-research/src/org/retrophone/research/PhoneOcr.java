package org.retrophone.research;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Matrix;
import android.graphics.pdf.PdfRenderer;
import android.os.ParcelFileDescriptor;
import com.googlecode.tesseract.android.TessBaseAPI;
import java.io.*;

final class PhoneOcr implements AutoCloseable {
    private final PdfRenderer renderer;
    private final TessBaseAPI tess;
    PhoneOcr(Context ctx,File book,String lang)throws IOException {
        if(!"eng".equals(lang)&&!"rus".equals(lang)&&!"hye".equals(lang))throw new IOException("Неподдерживаемый язык OCR.");
        File root=new File(ctx.getFilesDir(),"ocr"), data=new File(root,"tessdata");
        if(!data.isDirectory()&&!data.mkdirs())throw new IOException("Недоступно хранилище моделей OCR.");
        File model=new File(data,lang+".traineddata");
        if(!model.isFile()||model.length()<1_000_000){
            File tmp=File.createTempFile(lang,".tmp",data);
            try {
                try(InputStream in=ctx.getAssets().open("tessdata/"+lang+".traineddata");OutputStream out=new FileOutputStream(tmp)){
                    byte[] b=new byte[32768];int n,t=0;
                    while((n=in.read(b))!=-1){t+=n;if(t>16_000_000)throw new IOException("Повреждена модель OCR.");out.write(b,0,n);}
                }
                if(tmp.length()<1_000_000||!tmp.renameTo(model))throw new IOException("Не удалось сохранить модель OCR.");
            }finally{tmp.delete();}
        }
        TessBaseAPI engine=null;PdfRenderer render=null;ParcelFileDescriptor fd=null;
        boolean success=false;
        try {
            engine=new TessBaseAPI();
            if(!engine.init(root.getAbsolutePath(),lang))throw new IOException("Не удалось запустить выбранный язык OCR.");
            engine.setPageSegMode(TessBaseAPI.PageSegMode.PSM_AUTO);
            fd=ParcelFileDescriptor.open(book,ParcelFileDescriptor.MODE_READ_ONLY);
            render=new PdfRenderer(fd);
            fd=null; // PdfRenderer owns the descriptor.
            success=true;
        }catch(UnsatisfiedLinkError e){throw new IOException("OCR недоступен на архитектуре этого телефона.");}
        finally{if(!success){if(render!=null)render.close();if(fd!=null)fd.close();if(engine!=null)engine.recycle();}}
        renderer=render;tess=engine;
    }
    String readPage(int index){
        try(PdfRenderer.Page page=renderer.openPage(index)){
            int width=page.getWidth(),height=page.getHeight();
            if(width<1||height<1)return "";
            float scale=Math.min(4.0f,2300f/Math.max(width,height));
            int w=Math.max(1,Math.round(width*scale)),h=Math.max(1,Math.round(height*scale));
            Bitmap bmp=Bitmap.createBitmap(w,h,Bitmap.Config.ARGB_8888);
            try{
                bmp.eraseColor(Color.WHITE);Matrix m=new Matrix();m.setScale(scale,scale);
                page.render(bmp,null,m,PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);
                tess.setImage(bmp);String text=tess.getUTF8Text();
                return text==null?"":text.trim();
            }finally{tess.clear();bmp.recycle();}
        }
    }
    @Override public void close(){try{renderer.close();}finally{tess.recycle();}}
}
