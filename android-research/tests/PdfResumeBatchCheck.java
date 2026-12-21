package org.retrophone.research;
import android.content.Context;
import java.io.*;

public final class PdfResumeBatchCheck {
 public static void main(String[] a)throws Exception{
  File dir=new File(a[0]),root=new File(dir,"pending");
  Context c=new Context(dir,dir);
  PdfCheckpoint job=PdfCheckpoint.stage(root,new File(a[1]),"Batch","hye","",()->false);
  try{
   PdfBook.resume(c,job,(p,n)->{},()->false);
   throw new AssertionError("Expected OCR to stop at its per-run budget");
  }catch(PdfCheckpoint.Paused expected){
   if(job.doneCount()!=200||job.get(201)!=null)throw new AssertionError("Expected exactly 200 persisted pages");
  }
  ReaderCore.Book b=PdfBook.resume(c,PdfCheckpoint.open(root),(p,n)->{},()->false);
  if(b.totalPages!=205||b.pieces.size()!=205||b.pieces.get(204).number!=205)
   throw new AssertionError("Expected complete indexing after continuation");
  PdfCheckpoint.remove(root);
  System.out.println("PASS: OCR batch limit 200 is resumable; finished all 205 pages.");
 }
}
