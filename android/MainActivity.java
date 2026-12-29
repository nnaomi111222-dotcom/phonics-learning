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
 private PermissionRequest pending;
 private boolean allowed(PermissionRequest p){
  Uri u=Uri.parse(web.getUrl());
  return local(u)&&u.getPath().equals(ROOT+"student_learning.html")&&
   ("https://"+HOST).equals(p.getOrigin().toString().replaceFirst("/$",""))&&
   p.getResources().length==1&&PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(p.getResources()[0]);
 }
 @Override public void onRequestPermissionsResult(int code,String[] perms,int[] result){
  super.onRequestPermissionsResult(code,perms,result);
  if(code!=42||pending==null)return;
  PermissionRequest p=pending;pending=null;
  if(result.length==1&&result[0]==0&&allowed(p))p.grant(p.getResources());else p.deny();
 }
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
  web.setWebChromeClient(new WebChromeClient(){
   @Override public void onPermissionRequest(PermissionRequest p){
    if(pending!=null||!allowed(p)){p.deny();return;}
    String mic=android.Manifest.permission.RECORD_AUDIO;
    if(checkSelfPermission(mic)==0)p.grant(p.getResources());
    else{pending=p;requestPermissions(new String[]{mic},42);}
   }
   @Override public void onPermissionRequestCanceled(PermissionRequest p){if(p==pending)pending=null;}
  });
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
     path.endsWith(".css")?"text/css":path.endsWith(".mp4")?"video/mp4":path.endsWith(".mp3")?"audio/mpeg":path.endsWith(".webp")?"image/webp":
     path.endsWith(".json")?"application/json":path.endsWith(".png")?"image/png":"application/manifest+json";
    try{return new WebResourceResponse(type,type.startsWith("audio")||type.startsWith("video")||type.startsWith("image")?null:"UTF-8",getAssets().open("site/"+path));}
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
