package org.retrophone.research;

import java.io.*;
import java.net.URI;
import java.nio.ByteBuffer;
import java.nio.charset.*;
import java.security.MessageDigest;
import java.text.Normalizer;
import java.util.*;
import java.util.regex.*;
import java.util.zip.*;
import javax.xml.parsers.*;
import org.w3c.dom.*;
import org.xml.sax.InputSource;
import org.json.*;

final class ReaderCore {
    static final int MAX_FILE = 25_000_000, MAX_TEXT = 2_000_000, MAX_PAGES = 2000;
    private static final Pattern TOKEN = Pattern.compile("[\\p{L}\\p{M}\\p{N}]+");
    private static final Pattern MARKUP_DECL = Pattern.compile("<!\\s*(?:DOCTYPE|ENTITY)", Pattern.CASE_INSENSITIVE);
    private static final Pattern BARE_HTML = Pattern.compile("(?is)\\A(\\s*(?:<\\?xml[^?]*\\?>\\s*)?)<!doctype\\s+html\\s*>");
    private static final Set<String> BLOCK = new HashSet<>(Arrays.asList("p","div","br","section","h1","h2","h3","h4","li","title","v","stanza","subtitle","blockquote","tr"));
    static final class Piece {
        final int number; final String type,label,text,method; 
        Piece(int number,String type,String label,String text,String method){
            this.number=number;this.type=type;this.label=label;this.text=text.trim();this.method=method;
        }
    }
    static final class Book {
        final String title,format,source; final List<Piece> pieces; final int totalPages;
        Book(String title,String format,String source,List<Piece> pieces,int pages) throws IOException {
            this.title=clip(title,240);this.format=format;this.source=safeSource(source);
            List<Piece> body=new ArrayList<>();int size=0;
            for(Piece p:pieces){
                if(p.number<1||p.number>MAX_PAGES)throw new IOException("Неверный номер страницы или раздела.");
                if(!p.text.isEmpty()){size+=p.text.length();body.add(p);}
                if(size>MAX_TEXT||body.size()>4000)throw new IOException("Слишком много текста для одной книги.");
            }
            if(body.isEmpty())throw new IOException("Из файла не удалось извлечь текст.");
            this.pieces=Collections.unmodifiableList(body);this.totalPages=pages;
        }
    }
    static void checkCancelled(java.util.function.BooleanSupplier cancelled)throws InterruptedIOException{
        if(cancelled.getAsBoolean())throw new InterruptedIOException("Импорт отменён. Библиотека не изменена.");
    }
    static String clip(String s,int max){return s==null?"":s.length()>max?s.substring(0,max):s;}
    static String safeSource(String s){
        if(s==null||s.length()>2048)return "";
        try {URI u=new URI(s);return "https".equalsIgnoreCase(u.getScheme())&&u.getHost()!=null&&u.getUserInfo()==null?s:"";}
        catch(Exception e){return "";}
    }
    static List<String> terms(String value,int max){
        Matcher m=TOKEN.matcher(Normalizer.normalize(value,Normalizer.Form.NFKC).toLowerCase(Locale.ROOT));
        LinkedHashSet<String> out=new LinkedHashSet<>();
        while(m.find()&&out.size()<max)out.add(m.group());
        return new ArrayList<>(out);
    }
    static String folded(String value){
        Matcher m=TOKEN.matcher(Normalizer.normalize(value,Normalizer.Form.NFKC).toLowerCase(Locale.ROOT));
        StringBuilder b=new StringBuilder(" ");
        while(m.find())b.append(m.group()).append(' ');
        return b.toString();
    }
    static List<String> chunks(String text){
        List<String> out=new ArrayList<>();
        for(int i=0;i<text.length();){
            int end=Math.min(i+1350,text.length());
            if(end<text.length()&&Character.isHighSurrogate(text.charAt(end-1)))end--;
            String next=text.substring(i,end).trim();if(!next.isEmpty())out.add(next);
            if(end==text.length())break;
            i=end-180;if(Character.isLowSurrogate(text.charAt(i)))i--;
        }
        return out;
    }
    static byte[] bounded(InputStream in,int max) throws IOException {
        ByteArrayOutputStream out=new ByteArrayOutputStream();
        byte[] buf=new byte[16384];int n,total=0;
        while((n=in.read(buf))!=-1){total+=n;if(total>max)throw new IOException("Файл или раздел слишком большой.");out.write(buf,0,n);}
        return out.toByteArray();
    }
    static String digest(File f) throws Exception{
        MessageDigest d=MessageDigest.getInstance("SHA-256");
        try(InputStream in=new FileInputStream(f)){byte[] b=new byte[32768];int n;while((n=in.read(b))!=-1)d.update(b,0,n);}
        StringBuilder hex=new StringBuilder();for(byte x:d.digest())hex.append(String.format(Locale.ROOT,"%02x",x&255));return hex.toString();
    }
    private static String decode(byte[] b,boolean legacy) throws IOException {
        try{
            if(b.length>1&&((b[0]==(byte)0xff&&b[1]==(byte)0xfe)||(b[0]==(byte)0xfe&&b[1]==(byte)0xff)))return StandardCharsets.UTF_16.newDecoder().decode(ByteBuffer.wrap(b)).toString();
            String s=StandardCharsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(b)).toString();
            return s.startsWith("\ufeff")?s.substring(1):s;
        }catch(CharacterCodingException err){if(legacy)return Charset.forName("windows-1251").decode(ByteBuffer.wrap(b)).toString();throw new IOException("Нужна кодировка UTF-8 или UTF-16.");}
    }
    private static Document xml(byte[] bytes,boolean html) throws Exception{
        String s=decode(bytes,false);
        if(html)s=BARE_HTML.matcher(s).replaceFirst("$1");
        if(MARKUP_DECL.matcher(s).find()||s.indexOf('\0')>=0)throw new IOException("DTD, внешние сущности и двоичные документы не поддерживаются.");
        DocumentBuilderFactory f=DocumentBuilderFactory.newInstance();
        f.setNamespaceAware(true);f.setExpandEntityReferences(false);
        DocumentBuilder p=f.newDocumentBuilder();
        p.setEntityResolver((id,uri)->{throw new org.xml.sax.SAXException("Внешние сущности отключены.");});
        return p.parse(new InputSource(new StringReader(s)));
    }
    private static String name(Node n){String l=n.getLocalName();return (l==null?n.getNodeName():l).toLowerCase(Locale.ROOT);}
    private static List<Element> nodes(Element e,String tag){
        NodeList ns=e.getElementsByTagNameNS("*",tag);List<Element> out=new ArrayList<>();
        for(int i=0;i<ns.getLength();i++)out.add((Element)ns.item(i));return out;
    }
    private static void walk(Node node,StringBuilder out,boolean skipNested,int depth) throws IOException{
        if(depth>130||out.length()>MAX_TEXT)throw new IOException("Книга слишком сложная или большая.");
        short t=node.getNodeType();
        if(t==Node.TEXT_NODE||t==Node.CDATA_SECTION_NODE){out.append(node.getNodeValue());return;}
        String n=name(node);
        if(n.equals("script")||n.equals("style")||n.equals("head")||n.equals("binary")||(skipNested&&depth>0&&n.equals("section")))return;
        if(BLOCK.contains(n))out.append('\n');
        for(Node c=node.getFirstChild();c!=null;c=c.getNextSibling())walk(c,out,skipNested,depth+1);
        if(BLOCK.contains(n))out.append('\n');
    }
    private static String text(Node e,boolean skipNested)throws IOException{
        StringBuilder b=new StringBuilder();walk(e,b,skipNested,0);
        return b.toString().replaceAll("[\\t\\r ]+"," ").replaceAll(" *\\n *","\n").replaceAll("\\n{3,}","\n\n").trim();
    }
    static Book txt(File file,String title)throws Exception{
        String content;try(InputStream in=new FileInputStream(file)){content=decode(bounded(in,4_000_000),true);}
        if(content.indexOf('\0')>=0)throw new IOException("Это не текстовый файл.");
        return new Book(title,"TXT","",Collections.singletonList(new Piece(1,"section","Текст",content,"")),0);
    }
    static Book fb2(File file,String title)throws Exception{
        Document d;try(InputStream in=new FileInputStream(file)){d=xml(bounded(in,MAX_FILE),false);}
        Element root=d.getDocumentElement();if(!"fictionbook".equals(name(root)))throw new IOException("Это не FB2.");
        List<Element> labels=nodes(root,"book-title");if(!labels.isEmpty()&&!labels.get(0).getTextContent().trim().isEmpty())title=labels.get(0).getTextContent().trim();
        List<Piece> list=new ArrayList<>();int n=0;
        for(Element body:nodes(root,"body")){
            List<Element> secs=nodes(body,"section");
            if(secs.isEmpty())list.add(new Piece(++n,"section","",text(body,false),""));
            for(Element s:secs)list.add(new Piece(++n,"section","",text(s,true),""));
            if(n>MAX_PAGES)throw new IOException("Слишком много разделов.");
        }
        return new Book(title,"FB2","",list,0);
    }
    private static byte[] entry(ZipFile z,String path,int max)throws IOException{
        ZipEntry x=z.getEntry(path);if(x==null||x.isDirectory()||x.getSize()>max)throw new IOException("Не удалось открыть раздел EPUB.");
        try(InputStream in=z.getInputStream(x)){return bounded(in,max);}
    }
    private static String zipPath(String base,String link)throws IOException{
        try{
            URI ref=new URI(link);
            if(ref.isAbsolute()||ref.getRawAuthority()!=null||ref.getRawQuery()!=null||ref.getRawFragment()!=null)throw new IOException("Недопустимая ссылка EPUB.");
            String path=ref.getPath();
            if(path==null||path.isEmpty()||path.startsWith("/")||path.indexOf('\\')>=0||path.indexOf('\0')>=0)throw new IOException("Недопустимый путь EPUB.");
            Deque<String> parts=new ArrayDeque<>();
            for(String seg:(base+path).split("/")){
                if(seg.isEmpty()||seg.equals("."))continue;
                if(seg.equals("..")){if(parts.isEmpty())throw new IOException("Выход за границы EPUB.");parts.removeLast();}
                else parts.addLast(seg);
            }
            return String.join("/",parts);
        }catch(java.net.URISyntaxException e){throw new IOException("Ошибочная ссылка EPUB.");}
    }
    static Book epub(File file,String title)throws Exception{
        try(ZipFile z=new ZipFile(file)){
            if(z.size()>10000||z.getEntry("META-INF/encryption.xml")!=null)throw new IOException("Защищённый или слишком сложный EPUB не поддерживается.");
            Document c=xml(entry(z,"META-INF/container.xml",128000),false);
            List<Element> paths=nodes(c.getDocumentElement(),"rootfile");if(paths.isEmpty())throw new IOException("В EPUB нет оглавления.");
            String full=zipPath("",paths.get(0).getAttribute("full-path"));
            int at=full.lastIndexOf('/');String base=at<0?"":full.substring(0,at+1);
            Element opf=xml(entry(z,full,2_000_000),false).getDocumentElement();
            List<Element> labels=nodes(opf,"title");if(!labels.isEmpty())title=labels.get(0).getTextContent().trim();
            Map<String,String> links=new HashMap<>();
            for(Element e:nodes(opf,"item"))if("application/xhtml+xml".equals(e.getAttribute("media-type")))links.put(e.getAttribute("id"),e.getAttribute("href"));
            List<Piece> slices=new ArrayList<>();int p=0,total=0,raw=0;
            for(Element ref:nodes(opf,"itemref")){
                if(++p>MAX_PAGES)throw new IOException("Слишком много разделов EPUB.");
                String href=links.get(ref.getAttribute("idref"));if(href==null)continue;
                byte[] bytes=entry(z,zipPath(base,href),2_000_000);raw+=bytes.length;
                if(raw>20_000_000)throw new IOException("EPUB превышает лимит распакованного текста.");
                Document r=xml(bytes,true);
                String content=text(r.getDocumentElement(),false);total+=content.length();
                if(total>MAX_TEXT)throw new IOException("Слишком много текста в EPUB.");
                List<Element> heads=nodes(r.getDocumentElement(),"h1");
                slices.add(new Piece(p,"section",heads.isEmpty()?"":clip(heads.get(0).getTextContent().trim(),160),content,""));
            }
            return new Book(title,"EPUB","",slices,0);
        }
    }
    static Book exported(File file)throws Exception{
        byte[] bytes;try(InputStream in=new FileInputStream(file)){bytes=bounded(in,5_000_000);}
        JSONObject root=new JSONObject(decode(bytes,false));JSONObject doc=root.optJSONObject("document");
        JSONArray chunks=root.optJSONArray("chunks");
        if(doc==null||chunks==null||chunks.length()>4000)throw new IOException("Нужен JSON из команды export нашего поисковика.");
        List<Piece> list=new ArrayList<>();
        for(int i=0;i<chunks.length();i++){
            JSONObject c=chunks.optJSONObject(i);if(c==null)continue;
            JSONObject loc=c.optJSONObject("locator");int pos=loc==null?1:loc.optInt("number",1);
            String type=loc!=null&&"page".equals(loc.optString("type"))?"page":"section";
            String method="ocr".equals(c.optString("extraction_method"))?"OCR"+(c.optString("ocr_languages").matches("[a-z]{3}(\\+[a-z]{3}){0,4}")?" · "+c.optString("ocr_languages"):""):"";
            list.add(new Piece(pos,type,loc==null?"":clip(loc.optString("label"),160),c.optString("body"),method));
        }
        return new Book(doc.optString("title","Экспорт книги"),"JSON · "+clip(doc.optString("format"),12),doc.optString("source"),list,0);
    }
}
