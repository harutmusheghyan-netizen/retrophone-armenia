package org.retrophone.research;

import java.io.*;
import java.net.URL;
import java.nio.ByteBuffer;
import java.nio.charset.*;
import java.util.*;
import java.util.regex.*;
import java.util.zip.GZIPInputStream;
import javax.net.ssl.HttpsURLConnection;
import org.jsoup.Jsoup;
import org.jsoup.nodes.Element;
import org.jsoup.parser.Parser;

final class GutenbergBooks {
    static final String INDEX="gutenberg-titles.tsv.gz";
    private static final String MIRROR="https://mirror.cs.odu.edu/gutenberg/";
    private static final String FALLBACK="https://mirror.csclub.uwaterloo.ca/gutenberg/";
    private static final String PG="https://www.gutenberg.org";
    private static final String RIGHT="Public domain in the USA.";
    private static final int MAX_TEXT=5_000_000;
    private static final Pattern START=Pattern.compile("(?im)^\\s*\\*{3} START OF (?:THE|THIS) PROJECT GUTENBERG EBOOK[^\\r\\n]*\\*{3}[ \\t]*\\r?$");
    private static final Pattern END=Pattern.compile("(?im)^\\s*\\*{3} END OF (?:THE|THIS) PROJECT GUTENBERG EBOOK[^\\r\\n]*\\*{3}[ \\t]*\\r?$");
    static final class Book {
        final int id;
        final String title,author,language;
        Book(int id,String title,String author,String language){
            if(id<1||id>9_999_999)throw new IllegalArgumentException("Invalid Gutenberg ID");
            this.id=id;this.title=title;this.author=author;this.language=language;
        }
        String url(){return PG+"/ebooks/"+id;}
        String rightsUrl(){return PG+"/cache/epub/"+id+"/pg"+id+".rdf";}
        String file(String mirror,String suffix){
            String code=Integer.toString(id);StringBuilder b=new StringBuilder(mirror);
            if(code.length()==1)b.append("0/");
            else for(int i=0;i<code.length()-1;i++)b.append(code.charAt(i)).append('/');
            return b.append(code).append('/').append(code).append(suffix).toString();
        }
    }
    static final class Passage {
        final int paragraph;final String text;
        Passage(int p,String t){paragraph=p;text=t;}
    }
    static final class Unavailable extends IOException {
        Unavailable(String message){super(message);}
    }
    static List<Book> discover(InputStream index,String query)throws IOException{
        List<String> qs=ReaderCore.terms(query,21);
        if(qs.isEmpty()||qs.size()>20)return Collections.emptyList();
        String exact=ReaderCore.folded(query);
        int limit=10;
        List<Book> hits=new ArrayList<>();
        List<Integer> scores=new ArrayList<>();
        try(BufferedReader input=new BufferedReader(new InputStreamReader(new GZIPInputStream(index),StandardCharsets.UTF_8))){
            for(String line;(line=input.readLine())!=null;){
                if(Thread.currentThread().isInterrupted())throw new InterruptedIOException();
                String[] row=line.split("\t",-1);
                if(row.length!=4||!row[0].matches("[1-9][0-9]{0,6}"))continue;
                String title=ReaderCore.folded(row[1]), sum=title+ReaderCore.folded(row[2]);
                int matched=0;boolean all=true;
                for(String q:qs){
                    String term=" "+q+" ";
                    if(!sum.contains(term)){all=false;break;}
                    if(title.contains(term))matched++;
                }
                if(!all)continue;
                int score=matched*3+(title.equals(exact)?30:title.contains(exact)?18:0);
                int at=0;while(at<scores.size()&&scores.get(at)>=score)at++;
                if(at>=limit)continue;
                hits.add(at,new Book(Integer.parseInt(row[0]),row[1],row[2],row[3]));scores.add(at,score);
                if(hits.size()>limit){hits.remove(limit);scores.remove(limit);}
            }
        }
        return hits;
    }
    interface Transport{byte[] get(String url,int max)throws IOException;}
    static String download(Book b)throws IOException{return download(b,GutenbergBooks::fetch);}
    static String download(Book b,Transport remote)throws IOException{
        interrupted();
        byte[] rdf=remote.get(b.rightsUrl(),512_000);
        if(rdf==null||!isPublicDomain(b,new String(rdf,StandardCharsets.UTF_8)))
            throw new Unavailable("Для этого издания не подтверждён открытый текст Project Gutenberg.");
        IOException last=null;
        for(String mirror:Arrays.asList(MIRROR,FALLBACK)){
            for(String suffix:Arrays.asList("-0.txt",".txt")){
                interrupted();
                byte[] bytes;
                try{bytes=remote.get(b.file(mirror,suffix),MAX_TEXT);}
                catch(Unavailable e){throw e;}
                catch(IOException e){last=e;break;}
                if(bytes==null)continue;
                String body=bookBody(decode(bytes));
                if(body!=null)return body;
            }
        }
        if(last!=null)throw last;
        throw new Unavailable("У издания не найден полный TXT. Откройте его карточку: там могут быть другие форматы.");
    }
    private static void interrupted()throws InterruptedIOException{
        if(Thread.currentThread().isInterrupted())throw new InterruptedIOException();
    }
    static boolean isPublicDomain(Book b,String xml){
        if(xml==null)return false;
        for(Element e:Jsoup.parse(xml,"",Parser.xmlParser()).getElementsByTag("pgterms:ebook")){
            if(!("ebooks/"+b.id).equals(e.attr("rdf:about")))continue;
            List<Element> rights=e.getElementsByTag("dcterms:rights");
            return rights.size()==1&&RIGHT.equals(rights.get(0).text().trim());
        }
        return false;
    }
    private static String decode(byte[] bytes)throws IOException{
        try{return StandardCharsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(bytes)).toString();}
        catch(CharacterCodingException e){throw new Unavailable("Текст этого издания не в UTF‑8. Откройте книгу в источнике.");}
    }
    static String bookBody(String s){
        Matcher a=START.matcher(s);
        if(!a.find())return null;
        Matcher z=END.matcher(s);
        if(!z.find(a.end()))return null;
        String out=s.substring(a.end(),z.start()).trim();
        return out.isEmpty()?null:out;
    }
    static String offlineId(Book b){return "gutenberg-v1-"+b.id;}
    static ReaderCore.Book forOffline(Book b,String text)throws IOException{
        if(text.isEmpty()||text.length()>ReaderCore.MAX_TEXT)throw new Unavailable("Текст превышает лимит офлайн-библиотеки.");
        List<ReaderCore.Piece> pieces=new ArrayList<>();
        for(int left=0;left<text.length();){
            int right=Math.min(left+2900,text.length());
            if(right<text.length()){
                int paragraph=text.lastIndexOf("\n\n",right);
                if(paragraph>left+1450)right=paragraph+2;
                else{
                    int space=text.lastIndexOf(' ',right);
                    if(space>left+1450)right=space+1;
                }
                if(right<text.length()&&Character.isLowSurrogate(text.charAt(right)))right--;
            }
            pieces.add(new ReaderCore.Piece(pieces.size()+1,"section","Текст Gutenberg №"+b.id,text.substring(left,right),""));
            left=right;
        }
        return new ReaderCore.Book(b.title+" · Gutenberg №"+b.id,"Gutenberg TXT",b.url(),pieces,0);
    }
    static List<Passage> search(String text,String phrase)throws IOException{
        String needle=ReaderCore.folded(phrase);
        if(needle.trim().isEmpty())return Collections.emptyList();
        String[] blocks=text.split("(?:\\r?\\n)[\\t ]*(?:\\r?\\n)+");
        List<Passage> out=new ArrayList<>();
        Pattern words=Pattern.compile("[\\p{L}\\p{N}\\p{M}]+");
        int tokens=needle.trim().split(" +").length;
        for(int i=0;i<blocks.length&&out.size()<10;i++){
            interrupted();
            String clean=blocks[i].trim().replaceAll("\\s+"," ");
            String fold=ReaderCore.folded(clean);
            int at=fold.indexOf(needle);
            if(at<0)continue;
            int before=0;
            for(int j=0;j<at;j++)if(fold.charAt(j)==' ')before++;
            Matcher m=words.matcher(clean);
            int start=0,end=Math.min(clean.length(),240);
            for(int j=0;m.find();j++){
                if(j==before)start=m.start();
                if(j==before+tokens-1){end=m.end();break;}
            }
            int left=Math.max(0,start-70),right=Math.min(clean.length(),Math.max(start+170,end+100));
            if(right<left){left=0;right=Math.min(clean.length(),240);}
            if(left>0&&Character.isLowSurrogate(clean.charAt(left)))left--;
            if(right<clean.length()&&Character.isLowSurrogate(clean.charAt(right)))right++;
            out.add(new Passage(i+1,(left>0?"…":"")+clean.substring(left,right)+(right<clean.length()?"…":"")));
        }
        return out;
    }
    private static byte[] fetch(String address,int max)throws IOException{
        URL u=new URL(address);
        String host=u.getHost();
        if(!"https".equals(u.getProtocol())||u.getUserInfo()!=null||u.getPort()!=-1||
            !("www.gutenberg.org".equals(host)||"mirror.cs.odu.edu".equals(host)||"mirror.csclub.uwaterloo.ca".equals(host)))
            throw new IOException("Неизвестный источник Project Gutenberg.");
        HttpsURLConnection c=(HttpsURLConnection)u.openConnection();
        c.setInstanceFollowRedirects(false);c.setConnectTimeout(5200);c.setReadTimeout(6700);
        c.setRequestProperty("Accept-Encoding","identity");
        c.setRequestProperty("User-Agent","RetroPhoneResearchAndroid/0.1.4 (https://github.com/harutmusheghyan-netizen/retrophone-armenia)");
        try{
            int status=c.getResponseCode();
            if(status==404||status==410)return null;
            if(status!=200)throw new IOException("Project Gutenberg не ответил.");
            if(c.getContentLengthLong()>max)throw new Unavailable("Текст слишком большой для поиска в приложении. Откройте книгу в источнике.");
            try(InputStream in=c.getInputStream()){return ReaderCore.bounded(in,max);}
        }finally{c.disconnect();}
    }
}
