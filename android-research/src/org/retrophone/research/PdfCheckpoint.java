package org.retrophone.research;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;
import java.util.function.BooleanSupplier;

/** Local crash-safe staging. Pages are not published to the library until the complete import commits. */
final class PdfCheckpoint {
    private static final int VERSION=1;
    static final String ROOT="pdf-ocr-progress";
    static final int OCR_PER_RUN=200;
    private static final String ACTIVE="active";
    final File dir,pdf;
    final String title,language,source;
    static final class Page{
        final String text,method;
        Page(String text,String method){this.text=text;this.method=method;}
    }
    static final class Paused extends InterruptedIOException{
        Paused(String message){super(message);}
    }
    private PdfCheckpoint(File dir,String title,String language,String source){
        this.dir=dir;this.pdf=new File(dir,"source.pdf");
        this.title=title;this.language=language;this.source=source;
    }
    static boolean exists(File root){return new File(root,ACTIVE).isDirectory();}
    private static boolean languageAllowed(String lang){return Arrays.asList("eng","rus","hye").contains(lang);}
    static synchronized PdfCheckpoint stage(File root,File selected,String title,String language,String source,BooleanSupplier stop)throws IOException{
        if(!languageAllowed(language)||selected.length()<5||selected.length()>LocBooks.checkpointLimit(source))throw new IOException("Некорректный PDF или язык OCR.");
        try(InputStream in=new FileInputStream(selected)){if(!PdfIntake.header(in))throw new IOException("Это не PDF.");}
        if(exists(root))throw new Paused("Сначала продолжите предыдущий PDF или удалите его черновик.");
        ReaderCore.checkCancelled(stop);
        Files.createDirectories(root.toPath());
        File staging=Files.createTempDirectory(root.toPath(),".stage-").toFile();
        try{
            File pdf=new File(staging,"source.pdf");
            try(InputStream in=new FileInputStream(selected);FileOutputStream out=new FileOutputStream(pdf)){
                byte[] buffer=new byte[32768];int n;long total=0;
                while((n=in.read(buffer))!=-1){
                    ReaderCore.checkCancelled(stop);total+=n;
                    if(total>LocBooks.checkpointLimit(source))throw new IOException("PDF превышает лимит импорта.");
                    out.write(buffer,0,n);
                }
                out.getFD().sync();
            }
            ReaderCore.checkCancelled(stop);
            String name=ReaderCore.clip(title,220),link=ReaderCore.safeSource(source);
            put(staging,"job",out->{out.writeInt(VERSION);out.writeUTF(name);out.writeUTF(language);out.writeUTF(link);});
            File target=new File(root,ACTIVE);
            Files.move(staging.toPath(),target.toPath(),StandardCopyOption.ATOMIC_MOVE);
            return new PdfCheckpoint(target,name,language,link);
        }finally{erase(staging);}
    }
    static synchronized PdfCheckpoint open(File root)throws IOException{
        File active=new File(root,ACTIVE);
        if(!active.isDirectory())return null;
        try(DataInputStream in=new DataInputStream(new FileInputStream(new File(active,"job")))){
            int v=in.readInt();String title=in.readUTF(),lang=in.readUTF(),url=in.readUTF();
            File source=new File(active,"source.pdf");
            if(v!=VERSION||!languageAllowed(lang)||source.length()<5||source.length()>LocBooks.checkpointLimit(url))
                throw new IOException("Не удалось открыть сохранённый черновик PDF.");
            return new PdfCheckpoint(active,title,lang,ReaderCore.safeSource(url));
        }catch(FileNotFoundException|EOFException e){throw new IOException("Черновик PDF повреждён. Можно удалить только черновик.",e);}
    }
    static synchronized void cleanupOrphans(File root){
        File[] files=root.listFiles((d,n)->n.startsWith(".stage-")||n.startsWith(".purge-"));
        if(files!=null)for(File f:files)erase(f);
        File active=new File(root,ACTIVE);
        File[] partial=active.listFiles((d,n)->n.startsWith(".write-"));
        if(partial!=null)for(File f:partial)erase(f);
    }
    int doneCount(){
        File[] f=dir.listFiles((d,n)->n.matches("p[0-9]{4}"));
        return f==null?0:f.length;
    }
    Page get(int p)throws IOException{
        File f=new File(dir,pageName(p));
        if(!f.isFile())return null;
        try(DataInputStream in=new DataInputStream(new FileInputStream(f))){
            int length=in.readInt();
            if(length<0||length>ReaderCore.MAX_TEXT*4)throw new IOException("Повреждена сохранённая страница "+p+".");
            byte[] bytes=new byte[length];in.readFully(bytes);
            boolean ocr=in.readBoolean();
            if(in.read()!=-1)throw new IOException("Повреждена сохранённая страница "+p+".");
            return new Page(new String(bytes,StandardCharsets.UTF_8),ocr?"OCR · "+language:"");
        }
    }
    void page(int p,String text,boolean ocr)throws IOException{
        if(text.length()>ReaderCore.MAX_TEXT)throw new IOException("Слишком много текста на странице.");
        byte[] bytes=text.getBytes(StandardCharsets.UTF_8);
        put(dir,pageName(p),out->{out.writeInt(bytes.length);out.write(bytes);out.writeBoolean(ocr);});
    }
    private static String pageName(int p){
        if(p<1||p>ReaderCore.MAX_PAGES)throw new IllegalArgumentException("Invalid page");
        return String.format(Locale.ROOT,"p%04d",p);
    }
    interface Write{void write(DataOutputStream stream)throws IOException;}
    private static void put(File dir,String name,Write op)throws IOException{
        File tmp=File.createTempFile(".write-",".tmp",dir);
        try{
            try(FileOutputStream bytes=new FileOutputStream(tmp);DataOutputStream data=new DataOutputStream(bytes)){
                op.write(data);data.flush();bytes.getFD().sync();
            }
            Files.move(tmp.toPath(),new File(dir,name).toPath(),StandardCopyOption.ATOMIC_MOVE,StandardCopyOption.REPLACE_EXISTING);
        }finally{tmp.delete();}
    }
    static synchronized void remove(File root)throws IOException{
        File target=new File(root,ACTIVE);
        if(!target.exists())return;
        File trash=new File(root,".purge-"+UUID.randomUUID());
        Files.move(target.toPath(),trash.toPath(),StandardCopyOption.ATOMIC_MOVE);
        erase(trash);
    }
    private static void erase(File file){
        File[] children=file.listFiles();
        if(children!=null)for(File f:children)erase(f);
        file.delete();
    }
}
