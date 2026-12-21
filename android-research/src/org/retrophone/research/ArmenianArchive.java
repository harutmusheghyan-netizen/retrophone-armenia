package org.retrophone.research;

import java.io.*;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.*;

/** Bundled CC BY data; local metadata search never fetches any manuscript. */
final class ArmenianArchive {
    static final String ASSET="armenian-manuscripts.tsv";
    static final String CREDIT="https://doi.org/10.5281/zenodo.6894290";
    static final String HAYGIRK="https://haygirk.nla.am/cgi-bin/koha/opac-main.pl";
    static final String ARAR="https://arar.sci.am/dlibra/collectiondescription/9?language=en";
    static final String DIGILIB="https://www.digilib.am/en/about/site";
    static final class Card{
        final String mark,title,location,date,library,url;
        Card(String[] c){mark=c[0];title=c[1];location=c[2];date=c[3];library=c[4];url=checkedUrl(c[5]);}
    }
    static String checkedUrl(String s){
        if(s==null||s.isEmpty()||s.length()>700)return "";
        try{
            URI u=new URI(s);
            if(!"https".equals(u.getScheme())||u.getHost()==null||u.getRawUserInfo()!=null||u.getPort()!=-1)return "";
            String host=u.getHost().toLowerCase(Locale.ROOT);
            if(!host.contains(".")||host.matches("[0-9.]+")||host.endsWith(".local")||host.endsWith(".localhost"))return "";
            return u.toASCIIString();
        }catch(Exception e){return "";}
    }
    static List<Card> search(InputStream input,String query)throws IOException{
        List<String> terms=ReaderCore.terms(query,21);
        if(terms.isEmpty()||terms.size()>20)return Collections.emptyList();
        String phrase=ReaderCore.folded(query);
        List<Card> hits=new ArrayList<>();
        List<Integer> scores=new ArrayList<>();
        try(BufferedReader b=new BufferedReader(new InputStreamReader(input,StandardCharsets.UTF_8))){
            int n=0;
            for(String line;(line=b.readLine())!=null&&n++<1800;){
                if(Thread.currentThread().isInterrupted())throw new InterruptedIOException();
                String[] c=line.split("\t",-1);if(c.length!=6)continue;
                String mark=ReaderCore.folded(c[0]),title=ReaderCore.folded(c[1]);
                String all=mark+" "+title+" "+ReaderCore.folded(c[2]+" "+c[3]+" "+c[4]);
                int score=0;
                if(mark.equals(phrase))score+=100;
                if(title.equals(phrase))score+=50;
                else if(title.contains(phrase))score+=30;
                for(String t:terms){
                    String term=" "+t+" ";
                    if(!all.contains(term)){score=-1;break;}
                    score+=title.contains(term)?5:mark.contains(term)?4:1;
                }
                if(score<0)continue;
                Card card=new Card(c);
                if(!card.url.isEmpty())score+=2;
                int at=0;while(at<scores.size()&&scores.get(at)>=score)at++;
                if(at>=12)continue;
                scores.add(at,score);hits.add(at,card);
                if(hits.size()>12){hits.remove(12);scores.remove(12);}
            }
        }
        return hits;
    }
}
