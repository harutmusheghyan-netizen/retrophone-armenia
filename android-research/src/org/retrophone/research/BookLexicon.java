package org.retrophone.research;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.util.*;
import java.util.regex.Pattern;
import java.util.zip.GZIPInputStream;

/** Dictionary senses and candidate spellings, not a sentence translator or grammar checker. */
final class BookLexicon {
    interface Assets { InputStream open(String path)throws IOException; }
    final Map<String,List<String>> hy=new HashMap<>(),ru=new HashMap<>();
    private final Map<String,LinkedHashSet<String>> hyByEn=new TreeMap<>(),ruByEn=new TreeMap<>();
    private static final Pattern ENGLISH=Pattern.compile("[a-z][a-z'-]*(?: [a-z][a-z'-]*){0,2}");
    static BookLexicon load(Assets assets)throws IOException{
        BookLexicon d=new BookLexicon();
        d.load(assets,"hy",d.hy,d.hyByEn);
        d.load(assets,"ru",d.ru,d.ruByEn);
        return d;
    }
    private void load(Assets assets,String name,Map<String,List<String>> dict,Map<String,LinkedHashSet<String>> inverse)throws IOException{
        try(InputStream raw=assets.open("lexicon-"+name+".tsv.gz");
                BufferedReader r=new BufferedReader(new InputStreamReader(new GZIPInputStream(raw),StandardCharsets.UTF_8))){
            int total=0;
            for(String line;(line=r.readLine())!=null;){
                if(++total>100_000||line.length()>550)throw new IOException("Не удалось загрузить словарь.");
                String[] p=line.split("\\t",-1);
                if(p.length<2||p.length>4)throw new IOException("Не удалось загрузить словарь.");
                List<String> senses=Arrays.asList(p).subList(1,p.length);
                dict.put(key(p[0]),senses);
                for(String sense:senses)for(String term:inverseTerms(sense)){
                    LinkedHashSet<String> words=inverse.computeIfAbsent(term,x->new LinkedHashSet<>());
                    if(words.size()<8)words.add(p[0]);
                }
            }
            if(dict.isEmpty())throw new IOException("Словарь пуст.");
        }
    }
    static String key(String s){
        return Normalizer.normalize(s.trim().toLowerCase(Locale.ROOT),Normalizer.Form.NFC)
                .replace("\u0301","").replaceAll("[՞՜՛՟]","").replaceAll("\\s+"," ");
    }
    private static List<String> inverseTerms(String s){
        List<String> out=new ArrayList<>();
        for(String piece:s.split(", ")){
            String k=key(piece);
            if(k.length()>2&&k.length()<=42&&ENGLISH.matcher(k).matches()&&
                    !k.startsWith("the ")&&!k.startsWith("a ")&&!k.startsWith("an ")&&!k.startsWith("of "))
                out.add(k);
        }
        return out;
    }
    static String language(String s){
        if(s.matches("[\u0531-\u0556\u0561-\u0587]+(?:[ -][\u0531-\u0556\u0561-\u0587]+){0,2}"))return "hy";
        if(s.matches("[а-яё]+(?:[ -][а-яё]+){0,2}"))return "ru";
        if(ENGLISH.matcher(s).matches())return "en";
        return "";
    }
    private static Collection<String> options(Map<String,LinkedHashSet<String>> map,String key){
        LinkedHashSet<String> value=map.get(key);return value==null?Collections.emptyList():value;
    }
    List<String> lookup(String input,PageTranslation.Language target){
        String q=key(input), source=language(q);
        if(source.isEmpty()||source.equals(target.code))return Collections.emptyList();
        Map<String,LinkedHashSet<String>> inverse=target==PageTranslation.Language.RUSSIAN?ruByEn:hyByEn;
        if("en".equals(source))return new ArrayList<>(options(inverse,q));
        List<String> found=("hy".equals(source)?hy:ru).getOrDefault(q,Collections.emptyList());
        if(target==PageTranslation.Language.ENGLISH)return found;
        LinkedHashSet<String> out=new LinkedHashSet<>();
        for(String sense:found)for(String english:inverseTerms(sense)){
            for(String value:options(inverse,english)){out.add(value);if(out.size()==8)return new ArrayList<>(out);}
        }
        return new ArrayList<>(out);
    }
    boolean contains(String input){
        String q=key(input);
        switch(language(q)){
            case "hy": return hy.containsKey(q);
            case "ru": return ru.containsKey(q);
            case "en": return hyByEn.containsKey(q)||ruByEn.containsKey(q);
            default:return false;
        }
    }
    List<String> suggest(String input){
        String q=key(input), lang=language(q);
        if(q.length()<4||q.length()>30||q.contains(" ")||lang.isEmpty()||contains(q))return Collections.emptyList();
        TreeSet<String> choices=new TreeSet<>();
        Collection<String> words="hy".equals(lang)?hy.keySet():"ru".equals(lang)?ru.keySet():new AbstractCollection<String>(){
            public int size(){return hyByEn.size()+ruByEn.size();}
            public Iterator<String> iterator(){
                Iterator<String> a=hyByEn.keySet().iterator(),b=ruByEn.keySet().iterator();
                return new Iterator<String>(){public boolean hasNext(){return a.hasNext()||b.hasNext();}
                    public String next(){return a.hasNext()?a.next():b.next();}};
            }
        };
        for(String word:words)if(!word.contains(" ")&&oneEdit(q,word)){choices.add(word);if(choices.size()>12)choices.pollLast();}
        return new ArrayList<>(choices);
    }
    static boolean oneEdit(String a,String b){
        int n=a.length(),m=b.length();
        if(Math.abs(n-m)>1||a.equals(b))return false;
        if(n>m)return oneEdit(b,a);
        int i=0;
        while(i<n&&a.charAt(i)==b.charAt(i))i++;
        if(n!=m)return a.substring(i).equals(b.substring(i+1));
        if(a.substring(i+1).equals(b.substring(i+1)))return true;
        return i+1<n&&a.charAt(i)==b.charAt(i+1)&&a.charAt(i+1)==b.charAt(i)&&a.substring(i+2).equals(b.substring(i+2));
    }
}
