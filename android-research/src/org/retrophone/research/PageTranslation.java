package org.retrophone.research;

import java.util.*;

/** Prepares local text only. Includes a small offline phrasebook. */
final class PageTranslation {
    static final int PART=4500;
    enum Language {
        ARMENIAN("Հայերեն","hy"),RUSSIAN("Русский","ru"),ENGLISH("English","en");
        final String label,code;
        Language(String label,String code){this.label=label;this.code=code;}
    }
    private static final String[][] PHRASES={
        {"Բարեւ","Привет","Hello"},
        {"Բարև ձեզ","Здравствуйте","Hello there"},
        {"Բարի լույս","Доброе утро","Good morning"},
        {"Բարի երեկո","Добрый вечер","Good evening"},
        {"Շնորհակալություն","Спасибо","Thank you"},
        {"Խնդրեմ","Пожалуйста","Please"},
        {"Այո","Да","Yes"},
        {"Ոչ","Нет","No"},
        {"Բացեք կարգավորումները","Откройте настройки","Open settings"},
        {"Ընտրեք լեզուն","Выберите язык","Select the language"},
        {"Սեղմեք OK","Нажмите OK","Press OK"},
        {"Լիցքավորեք մարտկոցը","Зарядите батарею","Charge the battery"},
        {"Միացրեք հեռախոսը","Включите телефон","Turn on the phone"},
        {"Անջատեք հեռախոսը","Выключите телефон","Turn off the phone"}
    };
    private static String key(String text){
        return ReaderCore.folded(text.replace("և","եւ"));
    }
    static String offline(String input,Language target){
        String match=key(input);
        if(match.length()<3)return "";
        for(String[] row:PHRASES)for(String value:row)if(key(value).equals(match))return row[target.ordinal()];
        return "";
    }
    static void appendPassage(StringBuilder text,String passage){
        if(passage.isEmpty())return;
        if(text.length()==0){text.append(passage);return;}
        // ReaderCore.chunks has a 180-character overlap. Trimming may shorten it,
        // or a supplementary character may extend it by one unit.
        for(int n=Math.min(181,Math.min(text.length(),passage.length()));n>=120;n--){
            if(text.substring(text.length()-n).equals(passage.substring(0,n))){
                text.append(passage,n,passage.length());return;
            }
        }
        text.append('\n').append(passage);
    }
    static List<String> split(String text){
        if(text.trim().isEmpty())return Collections.emptyList();
        List<String> parts=new ArrayList<>();
        for(int start=0;start<text.length();){
            int end=Math.min(start+PART,text.length());
            if(end<text.length()){
                if(Character.isLowSurrogate(text.charAt(end)))end--;
                for(int i=end-1;i>=Math.max(start+PART-450,start);i--)if(Character.isWhitespace(text.charAt(i))){
                    end=i+1;break;
                }
            }
            parts.add(text.substring(start,end));
            start=end;
        }
        return Collections.unmodifiableList(parts);
    }
}
