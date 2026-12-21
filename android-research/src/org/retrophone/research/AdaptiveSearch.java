package org.retrophone.research;

import java.util.*;
import java.util.regex.*;

/** Explicit online lookup. Flat list of providers, at most two fallbacks, no downloads. */
final class AdaptiveSearch {
    enum Source {
        REFERENCE("Википедия","Справочная статья"),
        TEXT("Викитека","Произведение или раздел · можно искать внутри"),
        DNB("Немецкая национальная библиотека","Карточка каталога · не полный текст"),
        BOOK_CARD("Open Library","Карточка книги · не полный текст"),
        PAPER("Crossref","Запись о статье · не полный текст"),
        SCAN("Gallica (BnF)","Карточка издания · текст и скан не проверены"),
        ARCHIVE("Internet Archive","Карточка издания · доступ к файлам не проверен");

        final String label, kind;
        Source(String label,String kind){this.label=label;this.kind=kind;}
    }
    enum Status { FOUND, EMPTY, UNAVAILABLE }
    static final class Step {
        final Source source;
        final String query;
        final boolean exactTitle;
        Step(Source source,String query){this(source,query,false);}
        Step(Source source,String query,boolean exactTitle){this.source=source;this.query=query;this.exactTitle=exactTitle;}
    }
    static final class Attempt {
        final Step step;
        final Status status;
        final List<GlobalSearch.Hit> hits;
        Attempt(Step step,Status status,List<GlobalSearch.Hit> hits){
            this.step=step;this.status=status;this.hits=Collections.unmodifiableList(new ArrayList<>(hits));
        }
    }
    interface Lookup { List<GlobalSearch.Hit> search(Step step)throws Exception; }
    private static final Pattern DOI=Pattern.compile("(?i)(?<![0-9])10\\.[0-9]{4,9}/[^\\s]+");
    private static final Pattern ISBN=Pattern.compile("(?iu)^ISBN(?:-1[03])?\\s*[: ]\\s*([0-9Xx-]{10,18})$");
    private static final Pattern TITLE=Pattern.compile("«([^»]{1,200})»|\"([^\"\\n]{1,200})\"");
    private static final String SCI="doi|scientific\\s+(?:study|paper|article)|research\\s+(?:study|paper|article)|journal\\s+article|научн(?:ая|ую|ой|ые)\\s+стать[яиюе]|исследовани[ея]|գիտական\\s+հոդված(?:ը|ներ)?|հետազոտություն";
    private static final String OLD="archive|archival|scan|scans|manuscript|facsimile|архив|архиве|скан|сканы|рукопись|факсимиле|արխիվ|ձեռագիր|սկան";
    private static final String BOOK="book|books|ebook|novel|isbn|книга|книгу|книги|книге|роман|գիրք|գրքի|գիրքը|վեպ";
    private static final String ASK="please|find(?:\\s+me)?|search\\s+for|show\\s+me|найди(?:те)?|найти|покажи(?:те)?|пожалуйста|գտիր|գտնել|ցույց\\s+տուր";
    private static final String ASK_QUESTION="когда\\s+вышел|когда\\s+вышла|когда\\s+выпущен|где\\s+находится|кто\\s+такой|что\\s+такое|when\\s+was|what\\s+is|where\\s+is|who\\s+is|ինչ\\s+է|որտեղ\\s+է|երբ\\s+է";
    private static final String ARTICLES="(?:a|an|the|про|об|о|about|for)";
    private static Pattern words(String terms){
        return Pattern.compile("(?iu)(?<![\\p{L}\\p{M}\\p{N}])(?:"+terms+")(?![\\p{L}\\p{M}\\p{N}])");
    }
    private static boolean has(String regex,String s){return words(regex).matcher(s).find();}
    static List<Step> plan(String input){
        if(input==null||input.length()>320)throw new IllegalArgumentException("Введите запрос до 320 символов.");
        String q=input.replaceAll("[՞՜՛՟]","").trim().replaceAll("[\\s\\p{Z}]+"," ");
        if(ReaderCore.terms(q,1).isEmpty())throw new IllegalArgumentException("Введите название или вопрос.");
        Matcher quoted=TITLE.matcher(q);
        // A cue inside a quoted title must not select another source.
        String unquoted=quoted.replaceAll(" ");
        Matcher doi=DOI.matcher(unquoted);
        String requestTerms=ASK+"|"+ARTICLES;
        if(doi.find())return Collections.singletonList(new Step(Source.PAPER,doi.group().replaceFirst("[.,;!?]+$","")));
        if(has(SCI,unquoted)){
            String topic=leading(q,requestTerms+"|"+SCI);
            return steps(Source.PAPER,topic,Source.REFERENCE,topic);
        }
        if(has(OLD,unquoted)){
            String title=subject(q,requestTerms+"|"+OLD+"|"+BOOK);
            boolean exact=quoted.reset().find()&&title.length()<=180;
            return Arrays.asList(new Step(Source.SCAN,ReaderCore.clip(title,180),exact),
                    new Step(Source.ARCHIVE,ReaderCore.clip(title,180),exact));
        }
        if(has(BOOK,unquoted)||unquoted.trim().isEmpty()){
            Matcher isbn=ISBN.matcher(q);
            if(isbn.matches())return Collections.singletonList(new Step(Source.BOOK_CARD,isbn.group(1)));
            String title=subject(q,requestTerms+"|"+BOOK);
            String catalogTitle=ReaderCore.clip(title,180);
            boolean exact=quoted.reset().find()&&title.length()<=180;
            return Arrays.asList(new Step(Source.TEXT,title),new Step(Source.ARCHIVE,catalogTitle,exact),
                    new Step(Source.DNB,catalogTitle,exact));
        }
        String shorter=leading(q,requestTerms+"|"+ASK_QUESTION).replaceFirst("[?？՞]+$","").trim();
        return q.equals(shorter)||ReaderCore.terms(shorter,1).isEmpty()?
                Collections.singletonList(new Step(Source.REFERENCE,q)):
                steps(Source.REFERENCE,q,Source.REFERENCE,shorter);
    }
    private static String leading(String q,String fillers){
        String cut=q.replaceFirst("(?iu)^(?:(?:"+fillers+")(?:[\\p{Z}\\s,:]+|$))+","").trim();
        return ReaderCore.terms(cut,1).isEmpty()?q:cut;
    }
    private static String subject(String q,String fillers){
        Matcher match=TITLE.matcher(q);
        if(match.find()){
            String title=(match.group(1)!=null?match.group(1):match.group(2)).trim();
            if(!ReaderCore.terms(title,1).isEmpty())return title;
        }
        return leading(q,fillers);
    }
    private static List<Step> steps(Source first,String q,Source fallback,String alt){
        return Arrays.asList(new Step(first,q),new Step(fallback,alt));
    }
    static List<Attempt> search(String q)throws Exception{return search(q,AdaptiveSearch::lookup);}
    static List<Attempt> search(String q,Lookup lookup)throws Exception{
        List<Attempt> attempts=new ArrayList<>(3);
        for(Step step:plan(q)){
            ReaderCore.checkCancelled(()->Thread.currentThread().isInterrupted());
            try{
                List<GlobalSearch.Hit> hits=lookup.search(step);
                ReaderCore.checkCancelled(()->Thread.currentThread().isInterrupted());
                if(step.exactTitle){
                    List<GlobalSearch.Hit> exact=new ArrayList<>();
                    for(GlobalSearch.Hit hit:hits)if(sameArchiveTitle(hit.title,step.query))exact.add(hit);
                    hits=exact;
                }
                attempts.add(new Attempt(step,hits.isEmpty()?Status.EMPTY:Status.FOUND,hits));
                if(!hits.isEmpty())break;
            }catch(InterruptedException | java.io.InterruptedIOException e){
                // Socket timeouts are also InterruptedIOException, but are not cancellation.
                if(!(e instanceof java.net.SocketTimeoutException)||Thread.currentThread().isInterrupted())throw e;
                attempts.add(new Attempt(step,Status.UNAVAILABLE,Collections.emptyList()));
            }catch(java.io.IOException | org.json.JSONException e){
                attempts.add(new Attempt(step,Status.UNAVAILABLE,Collections.emptyList()));
            }
        }
        return Collections.unmodifiableList(attempts);
    }
    private static String titleKey(String title){
        return java.text.Normalizer.normalize(title,java.text.Normalizer.Form.NFKD)
                .replaceAll("\\p{M}","").toLowerCase(Locale.ROOT)
                .replaceAll("[^\\p{L}\\p{N}]+"," ").trim();
    }
    static boolean sameArchiveTitle(String candidate,String expected){
        String want=titleKey(expected);
        if(titleKey(candidate).equals(want))return true;
        String heading=candidate.replaceFirst("\\s+[/：:]\\s*.*$","")
                .replaceFirst("\\s*\\([0-9]{4}\\)$","");
        return titleKey(heading).equals(want);
    }
    private static List<GlobalSearch.Hit> lookup(Step step)throws Exception{
        switch(step.source){
            case REFERENCE:return GlobalSearch.search(step.query,GlobalSearch.Mode.WIKI);
            case TEXT:return GlobalSearch.search(step.query,GlobalSearch.Mode.BOOKS);
            case BOOK_CARD:return GlobalSearch.search(step.query,GlobalSearch.Mode.LIBRARY);
            case PAPER:return GlobalSearch.search(step.query,GlobalSearch.Mode.PAPER);
            case SCAN:
            case ARCHIVE:
            case DNB:
                BookCatalogs.Source catalog=step.source==Source.SCAN?BookCatalogs.Source.GALLICA:step.source==Source.DNB?BookCatalogs.Source.DNB:BookCatalogs.Source.ARCHIVE;
                BookCatalogs.Result result=BookCatalogs.get(catalog,step.query,name->{throw new java.io.IOException("Unexpected local source");});
                if(result.status==BookCatalogs.Status.CANCELLED)throw new InterruptedException();
                if(result.status==BookCatalogs.Status.UNAVAILABLE)throw new java.io.IOException("Источник не ответил.");
                List<GlobalSearch.Hit> out=new ArrayList<>();
                for(BookCatalogs.Hit h:result.hits){
                    if(h.item instanceof InternetArchiveBooks.Item)
                        out.add(GlobalSearch.Hit.archive((InternetArchiveBooks.Item)h.item,h.note,out.size()));
                    else out.add(new GlobalSearch.Hit(h.title,h.note,h.url,out.size()));
                }
                return out;
            default:throw new IllegalStateException("Unconfigured source");
        }
    }
}
