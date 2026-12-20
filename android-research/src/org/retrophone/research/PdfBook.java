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
        ReaderCore.checkCancelled(cancelled);
        PDFBoxResourceLoader.init(ctx.getApplicationContext());
        try(InputStream in=new FileInputStream(file)){
            byte[] magic=new byte[5];
            if(in.read(magic)!=5||!Arrays.equals(magic,new byte[]{'%', 'P','D','F','-'}))throw new IOException("Это не PDF.");
        }
        MemoryUsageSetting memory=MemoryUsageSetting.setupMixed(8_000_000L,80_000_000L).setTempDir(ctx.getCacheDir());
        try(PDDocument doc=PDDocument.load(file,memory)){
            if(doc.isEncrypted())throw new IOException("Защищённый PDF не поддерживается.");
            int pages=doc.getNumberOfPages();if(pages<1||pages>ReaderCore.MAX_PAGES)throw new IOException("Слишком много страниц PDF.");
            String name=doc.getDocumentInformation().getTitle();
            if(name!=null&&!name.trim().isEmpty())title=name.trim();
            List<ReaderCore.Piece> pieces=new ArrayList<>();int total=0;
            PDFTextStripper reader=new PDFTextStripper();reader.setSortByPosition(true);
            PhoneOcr device=null;int attempted=0;
            try{for(int p=1;p<=pages;p++){
                ReaderCore.checkCancelled(cancelled);
                if(p==1||p%4==0||p==pages)progress.accept(p,pages);
                reader.setStartPage(p);reader.setEndPage(p);
                String s=reader.getText(doc).trim();String method="";
                if(s.isEmpty()&&!ocr.isEmpty()&&attempted<200){
                    if(device==null)device=new PhoneOcr(ctx,file,ocr);
                    attempted++;
                    s=device.readPage(p-1);method="OCR · "+ocr;
                }
                total+=s.length();
                if(total>ReaderCore.MAX_TEXT)throw new IOException("Слишком много текста в одном PDF.");
                if(!s.isEmpty())pieces.add(new ReaderCore.Piece(p,"page","",s,method));
                ReaderCore.checkCancelled(cancelled);
            }}finally{if(device!=null)device.close();}
            if(pieces.isEmpty())throw new IOException("В PDF не найден текст. При добавлении выберите язык OCR. Если OCR уже включён, проверьте язык или качество скана.");
            return new ReaderCore.Book(title,"PDF","",pieces,pages);
        }catch(InvalidPasswordException e){throw new IOException("PDF защищён паролем.");}
    }
}
