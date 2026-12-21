package org.retrophone.research;
import android.content.Context;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.Locale;
// Host-only adapter. This replays separately rasterized Tesseract output.
// If not explicitly configured, all attempted OCR remains a test failure.
final class PhoneOcr implements AutoCloseable {
    private final Path input;
    PhoneOcr(Context c,File f,String l){
        String path=System.getenv("OCR_HOST_TEXT");
        if(path==null||!l.equals("hye"))throw new AssertionError("Unexpected Android OCR call");
        input=Paths.get(path);
    }
    String readPage(int i){
        try{
            String stem=String.format(Locale.ROOT,"ocr-%02d.txt",i+1);
            Files.write(input.resolve("seen.txt"),(i+1+"\n").getBytes(StandardCharsets.US_ASCII),StandardOpenOption.CREATE,StandardOpenOption.APPEND);
            return new String(Files.readAllBytes(input.resolve(stem)),StandardCharsets.UTF_8).trim();
        }catch(IOException e){throw new UncheckedIOException(e);}
    }
    public void close(){}
}
