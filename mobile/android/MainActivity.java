package com.yang.aerofield;

import android.app.Activity;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.TextView;
import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;

/** Hosts only the bundled simulation. No native JS bridge or device access. */
public final class MainActivity extends Activity {
    private WebView web;

    private void immersive() {
        getWindow().getDecorView().setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN |
            View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION |
            View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        immersive();
        try {
            StringBuilder html = new StringBuilder(4800000);
            try (BufferedReader reader = new BufferedReader(new InputStreamReader(
                    getAssets().open("index.html"), StandardCharsets.UTF_8))) {
                char[] buf = new char[32768];
                int n;
                while ((n=reader.read(buf))!=-1) html.append(buf,0,n);
            }
            web = new WebView(this);
            web.setBackgroundColor(0xff0b1822);
            web.setOverScrollMode(View.OVER_SCROLL_NEVER);
            web.setLongClickable(false);
            WebSettings settings = web.getSettings();
            settings.setJavaScriptEnabled(true);
            settings.setDomStorageEnabled(true);
            settings.setAllowFileAccess(false);
            settings.setAllowContentAccess(false);
            settings.setSupportZoom(false);
            settings.setBlockNetworkLoads(true);
            settings.setUserAgentString(settings.getUserAgentString()+" AeroFieldApp/1");
            web.setWebViewClient(new WebViewClient(){
                @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                    return true;
                }
            });
            setContentView(web);
            web.loadDataWithBaseURL("https://appassets.androidplatform.net/",html.toString(),
                "text/html","UTF-8",null);
        } catch (IOException | RuntimeException e) {
            TextView message=new TextView(this);
            message.setText("凌空 · Aero Field\n请检查 Android 系统 WebView 是否可用，并确认安装包完整。");
            message.setPadding(48,48,48,48);
            setContentView(message);
        }
    }
    @Override public void onBackPressed() {
        if (web==null) { finish(); return; }
        web.evaluateJavascript("(function(){var h=document.getElementById('home'),m=document.getElementById('modal');"+
            "if(!h||!m||(!h.hidden&&m.hidden))return false;"+
            "document.dispatchEvent(new KeyboardEvent('keydown',{code:'Escape',key:'Escape',bubbles:true}));return true;})()",
            handled->{ if(!"true".equals(handled)) finish(); });
    }
    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if(focused) immersive();
    }
    @Override public void onPause() {
        if(web!=null){web.evaluateJavascript("window.dispatchEvent(new Event('blur'))",null);web.onPause();}
        super.onPause();
    }
    @Override public void onResume() {super.onResume();if(web!=null)web.onResume();}
    @Override public void onDestroy() {if(web!=null){web.destroy();web=null;}super.onDestroy();}
}
