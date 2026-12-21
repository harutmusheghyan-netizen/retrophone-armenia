package org.retrophone.research;

import org.json.*;

public final class RelatedTermsCheck {
    static void ok(boolean b,String why){if(!b)throw new AssertionError(why);}
    public static void main(String[] args)throws Exception{
        String q="как настроить интернет на Nokia 6600";
        RelatedTerms.Plan p=RelatedTerms.forQuery(q);
        ok(p.keys.contains(" access points ")&&p.keys.contains(" gprs ")&&p.model.equals("6600"),"Manual concepts and model");
        ok(RelatedTerms.forQuery("Ինչպես կարգավորել ինտերնետ Nokia 6600").keys.contains(" access points "),"Armenian alias");
        ok(RelatedTerms.forQuery("call forwarding").keys.contains(" переадресация "),"English to Russian concept");
        ok(SearchQuery.related("unrelated question",null)==null,"No speculation on unsupported concepts");
        SearchQuery sql=SearchQuery.related(q,null);
        System.out.println(new JSONObject().put("sql",sql.sql).put("args",sql.args));
    }
}
