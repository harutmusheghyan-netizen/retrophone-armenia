package org.retrophone.research;

import java.util.*;
import java.util.regex.*;

/** Reviewed short excerpts linked to publicly readable manufacturer guide pages. */
final class ManualQuestions {
    enum Topic{
        DATA("Интернет и GPRS",new String[]{"gprs","apn","internet","интернет","интернета","интернету","точка доступа","точку доступа","ինտերնետ","ինտերնետը","համացանց","համացանցը","մուտքի կետ"}),
        FORWARD("Переадресация",new String[]{"переадресация","переадресацию","переадресовать","переадресации","call divert","call forwarding","forward calls","զանգերի վերահասցեավորում"}),
        ALARM("Установка будильника",new String[]{"будильник","будильника","alarm","alarm clock","զարթուցիչ","զարթուցիչը","զարթուցիչի"}),
        RESET("Заводские настройки",new String[]{"сброс настроек","заводские настройки","заводских настроек","factory reset","restore factory settings","գործարանային կարգավորումներ"});
        final String label;final String[] terms;
        Topic(String label,String[] terms){this.label=label;this.terms=terms;}
    }
    static final class Evidence{
        final int page,pdfPage;
        final String url,quote,summary,section;
        Evidence(int page,String url,String quote,String summary,String section){
            this(page,0,url,quote,summary,section);
        }
        Evidence(int page,int pdfPage,String url,String quote,String summary,String section){
            this.page=page;this.pdfPage=pdfPage;this.url=url;this.quote=quote;this.summary=summary;this.section=section;
        }
        String locator(){return "страница "+page+(pdfPage>0&&pdfPage!=page?" (лист PDF "+pdfPage+")":"");}
    }
    static final class Manual{
        final String model;
        final Map<Topic,Evidence> sections;
        Manual(String model,Map<Topic,Evidence> sections){this.model=model;this.sections=Collections.unmodifiableMap(sections);}
        String title(){return "Nokia "+model+" User’s Guide (2004)";}
    }
    private static final Map<String,Manual> MANUALS;
    static {
        Map<String,Manual> m=new HashMap<>();
        Map<Topic,Evidence> a=new EnumMap<>(Topic.class);
        a.put(Topic.DATA,new Evidence(109,
            "https://www.telefonguru.hu/manuals/nokia_6600_en.pdf#page=109",
            "Go to Settings→ Connection→ Access points and select Options→ New access point→ Use default settings.",
            "В настройках соединения откройте «Точки доступа» и создайте новую. В поле типа передачи данных выберите GPRS, а имя точки доступа (APN) уточните у оператора.",
            "Creating an access point"));
        a.put(Topic.FORWARD,new Evidence(30,
            "https://cellphone.manualsonline.com/manuals/mfg/nokia/nokia_6600_nokia6600.html?p=30",
            "Go to Menu→ Tools→ Settings→ Call divert.",
            "Откройте меню «Инструменты» → «Настройки» → «Переадресация». Выберите условие переадресации входящих вызовов.",
            "Settings for call diverting"));
        a.put(Topic.ALARM,new Evidence(88,101,
            "https://www.instructionsmanuals.com/sites/default/files/2019-05/Nokia-6600-en.pdf#page=101",
            "To set a new alarm, select Options → Set alarm.",
            "Откройте «Меню» → «Дополнительно» → «Часы». Выберите «Функции» → «Установить будильник», введите время и подтвердите.",
            "Setting an alarm"));
        m.put("6600",new Manual("6600",a));
        Map<Topic,Evidence> b=new EnumMap<>(Topic.class);
        b.put(Topic.DATA,new Evidence(106,
            "https://manualsdump.com/en/manuals/nokia-6230model/219852/106",
            "Select GPRS access point. Key in the Access Point Name (APN)",
            "В настройках GPRS выберите точку доступа и введите APN, который даёт ваш оператор. Этот раздел руководства описывает параметры GPRS-модема.",
            "GPRS modem settings"));
        b.put(Topic.FORWARD,new Evidence(106,
            "https://manualsdump.com/en/manuals/nokia-6230model/219852/106",
            "Press Menu, and select Settings and Call settings.",
            "Откройте «Настройки вызовов», затем пункт «Переадресация». Набор доступных условий зависит от оператора.",
            "Call settings"));
        b.put(Topic.RESET,new Evidence(100,
            "https://nokia.manymanuals.com/mobile-phones/6230/users-guide-32998/113",
            "From the menus, select Settings > Restore factory settings.",
            "В меню «Настройки» есть пункт восстановления заводских параметров. Руководство отличает этот сброс настроек от удаления контактов или загруженных данных.",
            "Restore factory settings"));
        b.put(Topic.ALARM,new Evidence(125,
            "https://manualsdump.com/en/manuals/nokia-6230model/219852/125",
            "Select Alarm time, key in the alarm time and press OK.",
            "Откройте «Меню» → «Органайзер» → «Будильник». Выберите «Время сигнала», введите время и нажмите OK.",
            "Alarm clock"));
        m.put("6230",new Manual("6230",b));
        MANUALS=Collections.unmodifiableMap(m);
    }
    private static final Pattern MODEL=Pattern.compile("(?iu)(?<![\\p{L}\\p{N}])(?:nokia|нокиа|նոկիա)\\s*([0-9]{4}[\\p{L}\\p{N}]*)(?![\\p{L}\\p{N}])");
    private static final Pattern CLASH=Pattern.compile("(?iu)(?<![\\p{L}\\p{N}])(?:siemens|motorola|samsung|sony\\s*ericsson|lg|alcatel|philips|сименс|самсунг)\\s+[a-z]*[0-9]");
    private static final Pattern SEPARATE_VARIANT=Pattern.compile("(?iu)(?<![\\p{L}\\p{N}])(?:nokia|нокиа|նոկիա)\\s*(?:6600|6230)[\\s_-]+(?:slide|fold|i|слайд|фолд|այ)(?![\\p{L}\\p{N}])");
    private static final Pattern SECOND_NUMBER=Pattern.compile("(?iu)(?<![\\p{L}\\p{N}])(?:nokia|нокиа|նոկիա)\\s*(?:6600|6230)\\s*(?:[/,]|(?:и|или|or|and|vs|և|կամ)\\s+)\\s*[0-9]{4}(?![0-9])");
    private static final String[] OTHER_ALARM={"почему","выключить","выключил","отключить","отключается","удалить","отменить","не звонит","не работает","при выключенном","cancel","remove","disable","turn off","why","not working","անջատել","չի աշխատում"};
    enum Status{READY,MODEL,TOPIC,AMBIGUOUS,UNSUPPORTED}
    static final class Plan{
        final Manual manual;final Topic topic;final Status status;
        Plan(Manual m,Topic t,Status s){manual=m;topic=t;status=s;}
        Evidence evidence(){return status==Status.READY?manual.sections.get(topic):null;}
    }
    static Plan plan(String question){
        if(question==null||question.length()>240)return new Plan(null,null,Status.MODEL);
        String normalized=java.text.Normalizer.normalize(question,java.text.Normalizer.Form.NFKC).replaceAll("[՞՜՛՟]","");
        if(SECOND_NUMBER.matcher(normalized).find())return new Plan(null,null,Status.AMBIGUOUS);
        if(SEPARATE_VARIANT.matcher(normalized).find())return new Plan(null,null,Status.UNSUPPORTED);
        Matcher model=MODEL.matcher(normalized);
        Set<String> models=new LinkedHashSet<>();
        while(model.find())models.add(model.group(1));
        if(models.size()>1||(!models.isEmpty()&&CLASH.matcher(question).find()))return new Plan(null,null,Status.AMBIGUOUS);
        if(models.size()!=1)return new Plan(null,null,Status.MODEL);
        Manual m=MANUALS.get(models.iterator().next());
        if(m==null)return new Plan(null,null,Status.UNSUPPORTED);
        EnumSet<Topic> topics=EnumSet.noneOf(Topic.class);
        String fold=ReaderCore.folded(normalized);
        for(Topic t:Topic.values())for(String term:t.terms)if(fold.contains(ReaderCore.folded(term))){topics.add(t);break;}
        if(topics.size()>1)return new Plan(m,null,Status.AMBIGUOUS);
        if(topics.isEmpty())return new Plan(m,null,Status.TOPIC);
        Topic t=topics.iterator().next();
        if(t==Topic.ALARM)for(String other:OTHER_ALARM)
            if(fold.contains(ReaderCore.folded(other)))return new Plan(m,t,Status.UNSUPPORTED);
        return new Plan(m,t,m.sections.containsKey(t)?Status.READY:Status.UNSUPPORTED);
    }
}
