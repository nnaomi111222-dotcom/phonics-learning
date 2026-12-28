package com.youmiyinbiao.app;
import android.app.Activity;
import android.os.Bundle;
import android.net.Uri;
import android.content.Intent;
import android.webkit.*;
import android.widget.Toast;
import java.io.IOException;

public final class MainActivity extends Activity {
 private static final String HOST="nnaomi111222-dotcom.github.io", ROOT="/phonics-learning/";
 private WebView web;
 private boolean local(Uri uri) {
  return "https".equals(uri.getScheme()) && HOST.equals(uri.getAuthority()) &&
   uri.getPath()!=null && uri.getPath().startsWith(ROOT) && !uri.getPath().contains("..");
 }
 @Override public void onCreate(Bundle state) {
  super.onCreate(state);
  web=new WebView(this);
  WebSettings settings=web.getSettings();
  settings.setJavaScriptEnabled(true);
  settings.setDomStorageEnabled(true);
  settings.setAllowFileAccess(false);
  settings.setAllowContentAccess(false);
  settings.setUserAgentString(settings.getUserAgentString()+" YoumiAndroid/1.0");
  web.setWebChromeClient(new WebChromeClient());
  web.setWebViewClient(new WebViewClient(){
   @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
    Uri url=r.getUrl();
    if(local(url)&&!url.getPath().matches(".*/(teacher_portal|word_library|pdf_import)\\.html"))return false;
    if(r.isForMainFrame()&&"https".equals(url.getScheme())){
     try{startActivity(new Intent(Intent.ACTION_VIEW,url));}
     catch(android.content.ActivityNotFoundException e){Toast.makeText(MainActivity.this,"请安装浏览器",Toast.LENGTH_SHORT).show();}
    }
    return true;
   }
   @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){
    if(!local(r.getUrl())||!"GET".equals(r.getMethod()))return null;
    String path=r.getUrl().getPath().substring(ROOT.length());
    if(path.isEmpty())path="index.html";
    String type=path.endsWith(".js")?"application/javascript":path.endsWith(".html")?"text/html":
     path.endsWith(".css")?"text/css":path.endsWith(".mp3")?"audio/mpeg":path.endsWith(".webp")?"image/webp":
     path.endsWith(".png")?"image/png":"application/manifest+json";
    try{return new WebResourceResponse(type,type.startsWith("audio")||type.startsWith("image")?null:"UTF-8",getAssets().open("site/"+path));}
    catch(IOException e){return null;}
   }
  });
  setContentView(web);
  if(state==null||web.restoreState(state)==null)web.loadUrl("https://"+HOST+ROOT+"index.html");
 }
 @Override protected void onSaveInstanceState(Bundle b){super.onSaveInstanceState(b);web.saveState(b);}
 @Override public void onBackPressed(){if(web.canGoBack())web.goBack();else super.onBackPressed();}
 @Override protected void onDestroy(){web.destroy();super.onDestroy();}
}
