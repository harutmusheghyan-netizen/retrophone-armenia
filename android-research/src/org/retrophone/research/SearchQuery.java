package org.retrophone.research;

import java.util.*;

final class SearchQuery {
    final String sql;
    final String[] args;
    private SearchQuery(String sql,List<String> args){this.sql=sql;this.args=args.toArray(new String[0]);}
    static boolean uniquePage(Set<String> seen,String bookId,String type,int page){
        return seen.add(bookId+"|"+type+"|"+page);
    }
    static boolean matchesTitle(String query,String title,String aliases){
        List<String> terms=ReaderCore.terms(query,15);if(terms.isEmpty())return false;
        String words=ReaderCore.folded(title+" "+aliases);
        for(String t:terms)if(!words.contains(" "+t+" "))return false;
        return true;
    }
    static SearchQuery build(String q,String only){
        List<String> terms=ReaderCore.terms(q,15);
        if(terms.isEmpty())return null;
        String hits=String.join("+",Collections.nCopies(terms.size(),"(instr(p.folded,?)>0)"));
        List<String> args=new ArrayList<>();
        args.add(ReaderCore.folded(q));
        for(String t:terms)args.add(" "+t+" ");
        if(only!=null)args.add(only);
        // A top-level SELECT also works with older Android SQLite cursor handling.
        String sql="SELECT title,source,type,label,body,method,number,book_id FROM ("+
            "SELECT b.title,b.source,p.type,p.label,p.body,p.method,p.number,p.book_id,p.id,"+
            "(instr(p.folded,?)>0) AS exact_phrase,"+hits+" AS hit_count FROM passages p JOIN books b ON b.id=p.book_id"+
            (only==null?"":" WHERE p.book_id=?")+
            ") WHERE hit_count>0 ORDER BY exact_phrase DESC,hit_count DESC,number,id LIMIT 400";
        return new SearchQuery(sql,args);
    }
}
