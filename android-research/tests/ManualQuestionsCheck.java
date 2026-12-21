package org.retrophone.research;

public final class ManualQuestionsCheck{
    static void ok(boolean v,String why){if(!v)throw new AssertionError(why);}
    static void verify(String q,String model,int page,String phrase){
        ManualQuestions.Plan p=ManualQuestions.plan(q);
        ManualQuestions.Evidence e=p.evidence();
        ok(p.status==ManualQuestions.Status.READY&&e!=null,"Question supported: "+q);
        ok(p.manual.model.equals(model)&&e.page==page,"Correct model and source page");
        ok(e.url.startsWith("https://")&&e.quote.toLowerCase(java.util.Locale.ROOT).contains(phrase),"Exact cited guide");
        ok(e.quote.trim().split("\\s+").length<=24,"Keep quote short");
    }
    public static void main(String[] args){
        verify("Как настроить GPRS на Nokia 6600?","6600",109,"access points");
        verify("Как включить переадресацию на Нокиа 6600?","6600",30,"call divert");
        verify("How do I set up GPRS on Nokia 6230?","6230",106,"access point name");
        verify("Сброс настроек Nokia 6230","6230",100,"restore factory settings");
        verify("Ինչպես կարգավորել ինտերնետը Նոկիա 6600","6600",109,"access points");
        verify("Как поставить будильник на Nokia 6600?","6600",88,"set alarm");
        verify("How to set alarm on Nokia 6230?","6230",125,"alarm time");
        verify("Ինչպե՞ս դնել զարթուցիչը Նոկիա 6230","6230",125,"alarm time");
        ok(ManualQuestions.plan("Будильник Nokia 6600").evidence().locator().contains("лист PDF 101"),"Printed vs physical page");
        ok(ManualQuestions.plan("Будильник Nokia 6600 slide").evidence()==null,"Separate model suffix");
        ok(ManualQuestions.plan("Будильник Nokia 6230-i").evidence()==null,"Hyphenated variant");
        ok(ManualQuestions.plan("Будильник Nokia 6600 и 6230").evidence()==null,"Second model without repeated brand");
        ok(ManualQuestions.plan("Почему будильник Nokia 6600 не работает?").evidence()==null,"Setup does not answer troubleshooting");
        ok(ManualQuestions.plan("GPRS на Nokia 6230i").status==ManualQuestions.Status.UNSUPPORTED,"6230i is a different model");
        ok(ManualQuestions.plan("GPRS на Nokia 6600 или Nokia 6230").status==ManualQuestions.Status.AMBIGUOUS,"Do not mix models");
        ok(ManualQuestions.plan("Factory reset Nokia 6600").evidence()==null,"No unverified topic");
        ok(ManualQuestions.plan("Bluetooth Nokia 6600").evidence()==null,"No unrelated substitution");
        System.out.println("PASS: evidence routing and exact page references in RU/EN/HY; near model, mixed model and unsupported topics rejected");
    }
}
