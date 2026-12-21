package org.retrophone.research;

import java.util.*;
import java.util.regex.*;

/** Small multilingual vocabulary for technical manuals; not a generative answer. */
final class RelatedTerms {
    private static final String[][] GROUPS={
        {"интернет","интернету","интернета","internet","ինտերնետ","համացանց","gprs","wap","apn","access point","access points","data connection","точка доступа","точки доступа","մուտքի կետ"},
        {"переадресация","переадресацию","переадресовать","call forwarding","call divert","forward calls","divert calls","перенаправление вызовов","զանգերի վերահասցեավորում"},
        {"сброс настроек","заводские настройки","factory reset","restore settings","restore factory settings","վերականգնել գործարանային կարգավորումները"},
        {"автономность","время работы от батареи","battery life","standby time","talk time","время ожидания","время разговора","մարտկոցի աշխատանք"}
    };
    private static final Pattern MODEL=Pattern.compile("(?iu)\\b(nokia|siemens|motorola|samsung|sony ericsson|lg|alcatel|philips)\\s+([a-z]*[0-9][a-z0-9-]{1,14})\\b");
    static final class Plan {
        final List<String> keys;
        final String brand,model;
        Plan(List<String> keys,String brand,String model){this.keys=keys;this.brand=brand;this.model=model;}
    }
    static Plan forQuery(String question){
        String fold=ReaderCore.folded(question);Set<String> keys=new LinkedHashSet<>();
        for(String[] group:GROUPS){
            boolean present=false;
            for(String alias:group)if(fold.contains(ReaderCore.folded(alias))){present=true;break;}
            if(present)for(String alias:group)keys.add(ReaderCore.folded(alias));
        }
        Matcher m=MODEL.matcher(question);
        if(!m.find())return new Plan(new ArrayList<>(keys),"","");
        return new Plan(new ArrayList<>(keys),m.group(1).toLowerCase(Locale.ROOT),m.group(2).toLowerCase(Locale.ROOT));
    }
}
