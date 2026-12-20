package org.retrophone.research;

import java.util.*;

final class SearchQuery {
    final String sql;
    final String[] args;
    private SearchQuery(String sql,List<String> args){this.sql=sql;this.args=args.toArray(new String[0]);}
    static SearchQuery build(String q,String only){
        List<String> terms=ReaderCore.terms(q,15);
        if(terms.isEmpty())return null;
        String hits=String.join("+",Collections.nCopies(terms.size(),"(instr(p.folded,?)>0)"));
        List<String> args=new ArrayList<>();
        args.add(ReaderCore.folded(q));
        for(String t:terms)args.add(" "+t+" ");
        if(only!=null)args.add(only);
        // Older Android's SQLite need not support window functions. Match a physical
        // page first, then retain one deterministic passage from that page.
        String sql="WITH scores AS (SELECT p.id,p.book_id,p.number,p.type,"+
            "(instr(p.folded,?)>0) AS exact_phrase,"+hits+" AS hit_count FROM passages p"+
            (only==null?"":" WHERE p.book_id=?")+
            "), matches AS (SELECT *, exact_phrase*32+hit_count AS priority FROM scores WHERE hit_count>0), "+
            "page_scores AS (SELECT book_id,number,type,max(priority) AS best_score FROM matches GROUP BY book_id,number,type), "+
            "picked AS (SELECT min(m.id) AS id FROM matches m JOIN page_scores s ON m.book_id=s.book_id AND m.number=s.number AND m.type=s.type AND m.priority=s.best_score GROUP BY m.book_id,m.number,m.type) "+
            "SELECT b.title,b.source,p.type,p.label,p.body,p.method,p.number FROM picked x JOIN matches m ON m.id=x.id JOIN passages p ON p.id=m.id JOIN books b ON b.id=p.book_id "+
            "ORDER BY m.priority DESC,p.number,p.id LIMIT 40";
        return new SearchQuery(sql,args);
    }
}
