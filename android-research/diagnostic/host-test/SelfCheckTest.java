package org.retrophone.research;
import android.content.Context;
import java.nio.file.*;
import java.util.*;
public final class SelfCheckTest {
 static void ok(boolean b,String why){if(!b)throw new AssertionError(why);}
 public static void main(String[] args)throws Exception{
  Class.forName("org.sqlite.JDBC");
  Path dir=Files.createTempDirectory(Paths.get(args[0]),"test-");
  Context ctx=new Context(dir.toFile());
  Files.write(dir.resolve("books.db"),new byte[]{1,2,3,4});
  byte[] sentinel=Files.readAllBytes(dir.resolve("books.db"));
  List<String> steps=TransferSelfCheck.run(ctx,()->false);
  ok(steps.size()==4,"Four checks");
  ok(TransferSelfCheck.run(ctx,()->false).size()==4,"Repeated test isolation");
  ok(Arrays.equals(sentinel,Files.readAllBytes(dir.resolve("books.db"))),"Private database never opened");
  ok(Arrays.equals(ctx.databaseList(),new String[]{"books.db"}),"No temporary databases left");
  try{TransferSelfCheck.run(ctx,()->true);throw new AssertionError("cancellation ignored");}catch(java.io.InterruptedIOException expected){}
  ok(Arrays.equals(ctx.databaseList(),new String[]{"books.db"}),"No temporary databases left after cancellation");
  System.out.println(steps);System.out.println("PASS: production self-check repeated, private DB sentinel untouched, cleanup on cancel");
 }
}
