package org.retrophone.research;
import java.io.*;
import java.util.Arrays;

public final class ArchiveInspectionTest {
    interface Case { void run() throws Exception; }
    static void rejected(Case test, Class<? extends Exception> error) throws Exception {
        try { test.run(); } catch (Exception expected) {
            if (error.isInstance(expected)) return;
            throw expected;
        }
        throw new AssertionError("Should have rejected " + error.getSimpleName());
    }
    public static void main(String[] args) throws Exception {
        String id=String.format("%064d",1), title="Հայերեն · Тестовая книга";
        ByteArrayOutputStream output=new ByteArrayOutputStream();
        try(LibraryTransfer.Writer archive=new LibraryTransfer.Writer(output)){
            archive.put(LibraryTransfer.row("book","book",id,"title",title,"format","PDF","source","","pages",24));
            archive.put(LibraryTransfer.row("passage","book",id,"number",24,"type","page","label","","body","Վերջին փորձնական էջը","method","OCR"));
            archive.put(LibraryTransfer.row("bookmark","book",id,"number",24,"type","page","label","","body","Վերջին փորձնական էջը","title",title,"source","","created",1));
            archive.finish();
        }
        byte[] valid=output.toByteArray();
        ArchiveInspection result=ArchiveInspection.scan(new ByteArrayInputStream(valid),()->false);
        if(!result.titles.equals(Arrays.asList(title)) || result.passages!=1 || result.bookmarks!=1)
            throw new AssertionError(result.describe());
        rejected(() -> ArchiveInspection.scan(new ByteArrayInputStream(new byte[]{1,2,3}),()->false), IOException.class);
        rejected(() -> ArchiveInspection.scan(new ByteArrayInputStream(Arrays.copyOf(valid,valid.length-8)),()->false), IOException.class);
        byte[] corrupt=valid.clone();corrupt[corrupt.length-8]^=1;
        rejected(() -> ArchiveInspection.scan(new ByteArrayInputStream(corrupt),()->false), IOException.class);
        rejected(() -> ArchiveInspection.scan(new ByteArrayInputStream(valid),()->true), InterruptedIOException.class);
        System.out.println("PASS: valid multilingual archive, non-archive, truncation, CRC mismatch, cancellation.");
    }
}
