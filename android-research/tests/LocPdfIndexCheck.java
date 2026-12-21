package org.retrophone.research;

import android.content.Context;
import java.io.File;

public final class LocPdfIndexCheck{
    public static void main(String[] a)throws Exception{
        Context host=new Context(new File(a[1]),new File(a[1],"assets"));
        ReaderCore.Book b=PdfBook.read(host,new File(a[0]),"Country Studies",p->{});
        boolean found=false;
        for(ReaderCore.Piece p:b.pieces)if(ReaderCore.folded(p.text).contains(" mount ararat ")){
            System.out.println("Found Mount Ararat on physical PDF page "+p.number);found=true;break;
        }
        if(!found)throw new AssertionError("Verified phrase not found in PDF");
        System.out.println("PASS: production PDF text extraction, "+b.totalPages+" pages, "+b.pieces.size()+" with indexable text");
    }
}
