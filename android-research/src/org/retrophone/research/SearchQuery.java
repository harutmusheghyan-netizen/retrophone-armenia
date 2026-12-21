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
    static SearchQuery related(String q,String only){
        RelatedTerms.Plan p=RelatedTerms.forQuery(q);
        if(p.keys.isEmpty())return null;
        List<String> args=new ArrayList<>(p.keys);
        String scores=String.join("+",Collections.nCopies(p.keys.size(),"(instr(p.folded,?)>0)"));
        String where="";
        if(only!=null){where=" WHERE p.book_id=?";args.add(only);}
        if(!p.model.isEmpty()){
            // Match the model in the book title, not random text on the same page.
            where+=(where.isEmpty()?" WHERE ":" AND ")+"instr(lower(b.title),?)>0 AND "+
                "instr(' '||replace(replace(replace(replace(lower(b.title),'-',' '),'.',' '),'_',' '),'/',' ')||' ',?)>0";
            args.add(p.brand);args.add(" "+p.model+" ");
        }
        return new SearchQuery("SELECT title,source,type,label,body,method,number,book_id FROM ("+
            "SELECT b.title,b.source,p.type,p.label,p.body,p.method,p.number,p.book_id,p.id,"+
            scores+" AS concept_hits FROM passages p JOIN books b ON b.id=p.book_id"+where+
            ") WHERE concept_hits>0 ORDER BY concept_hits DESC,number,id LIMIT 120",args);
    }
    /** No synonyms, word reordering or matches from another edition. */
    static SearchQuery phrase(String q,String bookId){
        if(q==null||q.length()>150||bookId==null||bookId.isEmpty())return null;
        String folded=ReaderCore.folded(q);
        if(folded.length()<3)return null;
        return new SearchQuery("SELECT b.title,b.source,p.type,p.label,p.body,p.method,p.number,p.book_id "+
                "FROM passages p JOIN books b ON b.id=p.book_id WHERE p.book_id=? AND instr(p.folded,?)>0 "+
                "ORDER BY p.number,p.id LIMIT 400",Arrays.asList(bookId,folded));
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
