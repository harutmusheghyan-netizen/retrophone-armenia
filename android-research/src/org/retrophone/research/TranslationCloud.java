package org.retrophone.research;

import java.io.*;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import javax.net.ssl.HttpsURLConnection;
import org.json.*;

/** Optional Google Cloud Translation. The user's key stays in memory and never goes in the URL. */
final class TranslationCloud {
    private static final String ENDPOINT="https://translation.googleapis.com/language/translate/v2";
    interface Transport { JSONObject post(String key,JSONObject request)throws IOException,JSONException; }
    static boolean validKey(String key){return key!=null&&key.matches("[A-Za-z0-9_-]{30,120}");}
    static String translate(String text,PageTranslation.Language target,String key)throws IOException,JSONException{
        return translate(text,target,key,TranslationCloud::post);
    }
    static String translate(String text,PageTranslation.Language target,String key,Transport transport)throws IOException,JSONException{
        if(!validKey(key)||text.trim().isEmpty()||text.length()>PageTranslation.PART)throw new IllegalArgumentException("Неверные параметры.");
        JSONObject request=new JSONObject().put("q",new JSONArray().put(text)).put("target",target.code).put("format","text");
        JSONObject response=transport.post(key,request);
        JSONObject data=response.optJSONObject("data");
        JSONArray result=data==null?null:data.optJSONArray("translations");
        JSONObject line=result!=null&&result.length()==1?result.optJSONObject(0):null;
        String translated=line==null?"":line.optString("translatedText");
        if(translated.trim().isEmpty()||translated.length()>45_000)throw new IOException("Переводчик вернул неполный ответ.");
        return translated;
    }
    private static JSONObject post(String key,JSONObject request)throws IOException,JSONException{
        HttpsURLConnection c=(HttpsURLConnection)new URL(ENDPOINT).openConnection();
        c.setRequestMethod("POST");c.setDoOutput(true);c.setUseCaches(false);c.setInstanceFollowRedirects(false);
        c.setConnectTimeout(7000);c.setReadTimeout(12000);
        c.setRequestProperty("X-Goog-Api-Key",key);
        c.setRequestProperty("Content-Type","application/json; charset=UTF-8");
        c.setRequestProperty("Accept","application/json");
        byte[] body=request.toString().getBytes(StandardCharsets.UTF_8);
        c.setFixedLengthStreamingMode(body.length);
        try{
            try(OutputStream out=c.getOutputStream()){out.write(body);}
            int status=c.getResponseCode();
            if(status==400||status==401||status==403)throw new IOException("Google Cloud отклонил запрос. Проверь подключение Translation API и ограничения ключа.");
            if(status==429)throw new IOException("Достигнут лимит Google Cloud. Повтора не было.");
            if(status!=200)throw new IOException("Онлайн-переводчик не ответил. Повтора не было.");
            try(InputStream in=c.getInputStream()){
                return new JSONObject(new String(ReaderCore.bounded(in,192_000),StandardCharsets.UTF_8));
            }
        }finally{c.disconnect();}
    }
}
