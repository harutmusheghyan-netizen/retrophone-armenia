package org.retrophone.research;

import java.io.*;
import java.nio.file.*;
import java.nio.charset.StandardCharsets;
import org.json.*;

public final class PdfIntakeCheck{
    static void ok(boolean p,String why){if(!p)throw new AssertionError(why);}
    public static void main(String[] a)throws Exception{
        String view="android.intent.action.VIEW",send="android.intent.action.SEND",pdf="application/pdf";
        ok(PdfIntake.eligible(view,pdf,"content",true),"file-manager view");
        ok(PdfIntake.eligible(send,pdf,"content",true),"single shared PDF");
        ok(!PdfIntake.eligible(send,pdf,"file",true),"external file path refused");
        ok(!PdfIntake.eligible(send,pdf,"https",true),"remote URL refused");
        ok(!PdfIntake.eligible(send,"text/plain","content",true),"shared web link refused");
        ok(!PdfIntake.eligible(send,pdf,"content",false),"multi-file refused");
        ok(!PdfIntake.eligible("android.intent.action.SEND_MULTIPLE",pdf,"content",true),"multi-action refused");
        ok(!PdfIntake.header(new ByteArrayInputStream("%PD".getBytes(StandardCharsets.US_ASCII))),"short PDF refused");
        ok(!PdfIntake.header(new ByteArrayInputStream("<html>".getBytes(StandardCharsets.US_ASCII))),"HTML HTML response refused");
        ok(PdfIntake.title("sample.PDF").equals("sample.PDF"),"extension preserved");
        ok(!PdfIntake.title("../a").contains("/"),"untrusted name is not a path");
        try(InputStream f=Files.newInputStream(Paths.get(a[0]))){ok(PdfIntake.header(f),"actual sample PDF header");}
        String query="Հայկական գրադարան";
        String raw=new String(Files.readAllBytes(Paths.get(a[1])),StandardCharsets.UTF_8);
        ok(ReaderCore.folded(raw).contains(ReaderCore.folded(query)),"OCR text is searchable in Armenian");
        SearchQuery p=SearchQuery.build(query,"shared-pdf");
        System.out.println(new JSONObject().put("sql",p.sql).put("args",p.args).put("body",raw).put("folded",ReaderCore.folded(raw)));
    }
}
