package org.retrophone.research;

import android.content.Context;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;

public final class PdfResumeCheck {
    static void ok(boolean p,String why){if(!p)throw new AssertionError(why);}
    public static void main(String[] args)throws Exception{
        File root=new File(args[1]);File source=new File(args[2]);File tmp=new File(args[3]);
        Context c=new Context(tmp,tmp);
        Path seen=Paths.get(System.getenv("OCR_HOST_TEXT")).resolve("seen.txt");
        if(args[0].equals("interrupted")){
            ok(!PdfCheckpoint.exists(root),"New test");
            PdfCheckpoint job=PdfCheckpoint.stage(root,source,"Armenian OCR", "hye","https://example.org/pdf",()->false);
            PdfBook.resume(c,job,(page,total)->{
                // Simulate Android process death before the next page is written.
                if(page==4)Runtime.getRuntime().halt(73);
            },()->false);
            throw new AssertionError("Process was expected to be killed at page 4");
        }
        PdfCheckpoint job=PdfCheckpoint.open(root);
        ok(job!=null&&job.doneCount()==3&&job.get(4)==null,"Only pages successfully written before process exit survive");
        ok(job.get(1).text.contains("Հայկական գրադարան"),"Real OCR text on page 1");
        ok(job.get(1).method.equals("OCR · hye"),"Preserve OCR provenance");
        ok(job.source.equals("https://example.org/pdf"),"Preserve source URI across process boundary");
        try{
            PdfCheckpoint.stage(root,source,"This must not replace the draft","eng","",()->false);
            throw new AssertionError("Second PDF should not overwrite pending OCR");
        }catch(PdfCheckpoint.Paused expected){}
        Files.write(job.dir.toPath().resolve(".write-failed.tmp"),new byte[]{0,1,2,3});
        PdfCheckpoint.cleanupOrphans(root);
        ok(job.doneCount()==3&&!new File(job.dir,".write-failed.tmp").exists(),"Uncommitted page doesn't count");
        List<Integer> progress=new ArrayList<>();
        ReaderCore.Book b=PdfBook.resume(c,job,(p,n)->progress.add(p),()->false);
        ok(progress.get(0)==4&&b.pieces.size()==24&&b.totalPages==24,"Resume from page 4 and finish with all pages");
        ok(b.pieces.get(23).text.contains("Վերջին փորձնական էջը"),"Correct final page");
        List<String> calls=Files.readAllLines(seen,StandardCharsets.US_ASCII);
        ok(calls.size()==24,"No duplicate OCR calls across kill and restart");
        for(int i=1;i<=24;i++)ok(calls.get(i-1).equals(Integer.toString(i)),"Page order and identity");
        ok(PdfCheckpoint.open(root).doneCount()==24,"Retained until library transaction commits");
        PdfCheckpoint.remove(root);
        ok(PdfCheckpoint.open(root)==null&&source.isFile(),"Only draft removed; original was not changed");
        System.out.println("PASS: crash after page 3, resumed page 4, all 24 pages, no repeat, source retained, draft cleanup");
    }
}
