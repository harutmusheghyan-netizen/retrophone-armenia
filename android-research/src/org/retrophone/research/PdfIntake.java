package org.retrophone.research;

import java.io.*;
import java.util.Locale;

final class PdfIntake {
    static final String PDF_MIME="application/pdf";
    static boolean eligible(String action,String mime,String scheme,boolean exactlyOne){
        return exactlyOne&&PDF_MIME.equalsIgnoreCase(mime)&&"content".equalsIgnoreCase(scheme)&&
            ("android.intent.action.VIEW".equals(action)||"android.intent.action.SEND".equals(action));
    }
    static boolean header(InputStream in)throws IOException{
        byte[] magic={'%','P','D','F','-'};
        for(byte b:magic)if(in.read()!=(b&255))return false;
        return true;
    }
    static String title(String name){
        String normalized=ReaderCore.clip(name,190).replaceAll("[\\p{Cntrl}\\p{Cf}\\\\/]"," ").trim();
        if(normalized.isEmpty()||normalized.equalsIgnoreCase(".pdf"))return "PDF из другого приложения.pdf";
        return normalized.toLowerCase(Locale.ROOT).endsWith(".pdf")?normalized:normalized+".pdf";
    }
}
