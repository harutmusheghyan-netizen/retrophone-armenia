package org.retrophone.research;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;
import java.util.zip.*;
import android.content.Context;
public final class ReaderCoreCheck {
 static void ok(boolean b,String message){if(!b)throw new AssertionError(message);}
 static void zip(ZipOutputStream z,String name,String s)throws Exception{
  z.putNextEntry(new ZipEntry(name));z.write(s.getBytes(StandardCharsets.UTF_8));z.closeEntry();
 }
 static File write(Path root,String name,String s)throws Exception{return Files.writeString(root.resolve(name),s).toFile();}
 public static void main(String[] a)throws Exception{
  Path root=Paths.get(a[0]);
  File fb=write(root,"story.fb2","<?xml version='1.0'?><FictionBook><description><title-info><book-title>Три языка</book-title></title-info></description><body><section><title>Заголовок</title><p>Русский текст</p><section><p>Քշում է տանում</p></section></section></body></FictionBook>");
  ReaderCore.Book v=ReaderCore.fb2(fb,"story");
  ok(v.title.equals("Три языка"),"FB2 title");ok(v.pieces.size()==2,"FB2 split");
  ok(!v.pieces.get(0).text.contains("Քշում"),"No duplicate nested content");
  ok(ReaderCore.folded(v.pieces.get(1).text).contains(" քշում "),"Armenian fold");
  try{ReaderCore.fb2(write(root,"bad.fb2","<!DOCTYPE FictionBook [<!ENTITY x SYSTEM 'https://example.invalid/x'>]><FictionBook><body>&x;</body></FictionBook>"),"bad");throw new AssertionError("XML declarations must be rejected");}catch(IOException expected){}
  File epub=root.resolve("book.epub").toFile();
  try(ZipOutputStream z=new ZipOutputStream(new FileOutputStream(epub))){
   zip(z,"META-INF/container.xml","<container><rootfiles><rootfile full-path='OPS/book.opf'/></rootfiles></container>");
   zip(z,"OPS/book.opf","<package><metadata><title>Example EPUB</title></metadata><manifest><item id='i' href='ch.xhtml' media-type='application/xhtml+xml'/></manifest><spine><itemref idref='i'/></spine></package>");
   zip(z,"OPS/ch.xhtml","<!DOCTYPE html><html><head><title>Ignore navigation</title></head><body><h1>Alice</h1><p>Curiouser and curiouser!</p><script>ignore()</script></body></html>");
  }
  ReaderCore.Book e=ReaderCore.epub(epub,"book");
  ok(e.pieces.get(0).text.contains("Curiouser"),"EPUB chapter");
  ok(!e.pieces.get(0).text.contains("ignore"),"EPUB inert text");
  ReaderCore.Book actual=ReaderCore.epub(new File(a[3]),"Alice");
  ok(actual.pieces.stream().anyMatch(p->p.text.toLowerCase(Locale.ROOT).contains("curiouser and curiouser")),"Original Gutenberg EPUB");
  ReaderCore.Book j=ReaderCore.exported(write(root,"book.json","{\"document\":{\"title\":\"Book\",\"format\":\"djvu\",\"source\":\"https://example.org/book\"},\"chunks\":[{\"locator\":{\"type\":\"page\",\"number\":39},\"body\":\"Improve his shining tail\",\"extraction_method\":\"ocr\",\"ocr_languages\":\"eng+hye\"}]}"));
  ok(j.pieces.get(0).number==39&&j.pieces.get(0).method.equals("OCR · eng+hye"),"Original page and OCR metadata");
  ok(ReaderCore.safeSource("javascript:alert(1)").isEmpty(),"Untrusted link scheme");
  ok(ReaderCore.chunks("long words ".repeat(340)).size()>2,"Long pages become searchable passages");
  if(a.length>4){
   ReaderCore.Book full=ReaderCore.exported(new File(a[4]));
   ok(full.pieces.stream().anyMatch(p->p.number==60&&p.method.startsWith("OCR")&&p.text.toLowerCase(Locale.ROOT).contains("tinkling sheep")),"Actual OCR export from the project");
  }
  Context c=new Context(root.toFile(),new File(a[1]));
  ReaderCore.Book pdf=PdfBook.read(c,new File(a[2]),"Alice",p->{});
  ok(pdf.totalPages==69,"PDF physical page count");
  ok(pdf.pieces.stream().anyMatch(x->x.number==6&&x.text.toLowerCase(Locale.ROOT).contains("curiouser and curiouser")),"Actual PDFBox Android extraction at page 6");
  try{PdfBook.read(c,new File(a[5]),"Scan",p->{});throw new AssertionError("A raster-only PDF must not claim text");}
  catch(IOException expected){ok(expected.getMessage().contains("язык OCR"),"Raster fallback explains OCR");}
  java.util.concurrent.atomic.AtomicBoolean cancelled=new java.util.concurrent.atomic.AtomicBoolean(false);
  try{PdfBook.read(c,new File(a[2]),"Cancel","",(page,total)->cancelled.set(true),cancelled::get);throw new AssertionError("Cancellation ignored");}
  catch(InterruptedIOException expected){ok(cancelled.get(),"Cancellation checked between pages");}
  SearchQuery plan=SearchQuery.build("shining tail","A");
  ok(plan!=null&&plan.args[0].equals(" shining tail ")&&plan.args.length==4,"Query values bound");
  Files.writeString(root.resolve("search-query.json"),new org.json.JSONObject().put("sql",plan.sql).put("args",plan.args).toString());
  System.out.println("PASS: real local readers, existing OCR JSON, safe links and import cancellation");
 }
}
