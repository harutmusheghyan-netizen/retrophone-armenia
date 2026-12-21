package org.retrophone.research;

import android.content.Context;
import com.tom_roush.pdfbox.android.PDFBoxResourceLoader;
import com.tom_roush.pdfbox.io.MemoryUsageSetting;
import com.tom_roush.pdfbox.pdmodel.PDDocument;
import com.tom_roush.pdfbox.pdmodel.encryption.InvalidPasswordException;
import com.tom_roush.pdfbox.text.PDFTextStripper;
import java.io.*;
import java.util.*;

final class PdfBook {
    static ReaderCore.Book read(Context ctx,File file,String title,java.util.function.IntConsumer progress)throws Exception{return read(ctx,file,title,"",(p,n)->progress.accept(p),()->false);}
    static ReaderCore.Book read(Context ctx,File file,String title,String ocr,java.util.function.BiConsumer<Integer,Integer> progress,java.util.function.BooleanSupplier cancelled)throws Exception{
        return read(ctx,file,title,ocr,progress,cancelled,null);
    }
    static ReaderCore.Book resume(Context ctx,PdfCheckpoint job,java.util.function.BiConsumer<Integer,Integer> progress,java.util.function.BooleanSupplier cancelled)throws Exception{
        return read(ctx,job.pdf,job.title,job.language,progress,cancelled,job);
    }
    private static ReaderCore.Book read(Context ctx,File file,String title,String ocr,java.util.function.BiConsumer<Integer,Integer> progress,java.util.function.BooleanSupplier cancelled,PdfCheckpoint job)throws Exception{
        ReaderCore.checkCancelled(cancelled);
        PDFBoxResourceLoader.init(ctx.getApplicationContext());
        try(InputStream in=new FileInputStream(file)){
            if(!PdfIntake.header(in))throw new IOException("Это не PDF.");
        }
        MemoryUsageSetting memory=MemoryUsageSetting.setupMixed(8_000_000L,80_000_000L).setTempDir(ctx.getCacheDir());
        try(PDDocument doc=PDDocument.load(file,memory)){
            if(doc.isEncrypted())throw new IOException("Защищённый PDF не поддерживается.");
            int pages=doc.getNumberOfPages();if(pages<1||pages>ReaderCore.MAX_PAGES)throw new IOException("Слишком много страниц PDF.");
            String name=doc.getDocumentInformation().getTitle();
            if(name!=null&&!name.trim().isEmpty())title=name.trim();
            List<ReaderCore.Piece> pieces=new ArrayList<>();int total=0;
            PDFTextStripper reader=new PDFTextStripper();reader.setSortByPosition(true);
            PhoneOcr device=null;int attempted=0;boolean firstNew=true;
            try{for(int p=1;p<=pages;p++){
                ReaderCore.checkCancelled(cancelled);
                PdfCheckpoint.Page prior=job==null?null:job.get(p);
                String s,method;
                if(prior!=null){s=prior.text;method=prior.method;}
                else{
                    if(firstNew||p%4==0||p==pages)progress.accept(p,pages);
                    firstNew=false;
                    reader.setStartPage(p);reader.setEndPage(p);
                    s=reader.getText(doc).trim();method="";
                    if(s.isEmpty()&&!ocr.isEmpty()){
                        if(attempted>=PdfCheckpoint.OCR_PER_RUN&&job!=null)
                            throw new PdfCheckpoint.Paused("Распознавание приостановлено на странице "+p+". Нажмите «Продолжить OCR»."); 
                        if(attempted<PdfCheckpoint.OCR_PER_RUN){
                            if(device==null)device=new PhoneOcr(ctx,file,ocr);
                            attempted++;s=device.readPage(p-1);method="OCR · "+ocr;
                        }
                    }
                    if(job!=null)job.page(p,s,!method.isEmpty());
                }
                total+=s.length();
                if(total>ReaderCore.MAX_TEXT)throw new IOException("Слишком много текста в одном PDF.");
                if(!s.isEmpty())pieces.add(new ReaderCore.Piece(p,"page","",s,method));
                ReaderCore.checkCancelled(cancelled);
            }}finally{if(device!=null)device.close();}
            if(pieces.isEmpty())throw new IOException("В PDF не найден текст. При добавлении выберите язык OCR. Если OCR уже включён, проверьте язык или качество скана.");
            return new ReaderCore.Book(title,"PDF",job==null?"":job.source,pieces,pages);
        }catch(InvalidPasswordException e){throw new IOException("PDF защищён паролем.");}
    }
}
