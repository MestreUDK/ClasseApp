package com.mestreudk.classeapp;

import android.app.Activity;
import android.os.Bundle;
import android.net.Uri;
import android.net.ConnectivityManager;
import android.net.NetworkCapabilities;
import android.content.Intent;
import android.webkit.*;
import android.widget.*;
import android.view.ViewGroup;
import java.io.IOException;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

public final class MainActivity extends Activity {
    private static final String HOST = "classeapp.discloud.app";
    private static final String ORIGIN = "https://" + HOST;
    private static final Set<String> CORE = new HashSet<>(Arrays.asList(
        "/static/styles.css", "/static/password_visibility.css", "/static/js/password_visibility.js",
        "/static/js/db.js", "/static/js/vault.js", "/static/js/offline_frequencia.js",
        "/static/js/offline_access.js", "/static/js/frequencia.js", "/static/js/offline_workspace.js",
        "/static/js/offline_academico.js", "/static/js/offline_relatorios.js"));
    private WebView web;
    private volatile boolean offline;
    private boolean trusted(Uri u) { return "https".equals(u.getScheme()) && HOST.equals(u.getHost()) && (u.getPort()==-1 || u.getPort()==443) && u.getUserInfo()==null; }
    private boolean connected() {
        ConnectivityManager cm = getSystemService(ConnectivityManager.class);
        NetworkCapabilities c = cm.getNetworkCapabilities(cm.getActiveNetwork());
        return c != null && c.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED);
    }
    private void open(boolean local) {
        offline = local;
        web.stopLoading();
        web.loadUrl(ORIGIN + (local ? "/offline" : "/"));
    }
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        LinearLayout layout = new LinearLayout(this); layout.setOrientation(LinearLayout.VERTICAL);
        LinearLayout bar = new LinearLayout(this);
        Button online = new Button(this); online.setText("Online"); online.setOnClickListener(v -> open(false));
        Button local = new Button(this); local.setText("Offline"); local.setOnClickListener(v -> open(true));
        bar.addView(online,new LinearLayout.LayoutParams(0,-2,1)); bar.addView(local,new LinearLayout.LayoutParams(0,-2,1));
        layout.addView(bar); web = new WebView(this); layout.addView(web,new LinearLayout.LayoutParams(-1,0,1)); setContentView(layout);
        WebSettings settings = web.getSettings(); settings.setJavaScriptEnabled(true); settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false); settings.setAllowContentAccess(false); settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        CookieManager.getInstance().setAcceptCookie(true); CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                Uri u=req.getUrl(); if (trusted(u)) {
                    if (req.isForMainFrame()) offline = "/offline".equals(u.getPath());
                    return false;
                }
                if (req.isForMainFrame() && "https".equals(u.getScheme())) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW,u)); } catch (Exception ignored) {}
                }
                return true;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                Uri u=req.getUrl(); if (!trusted(u) || !"GET".equals(req.getMethod())) return null;
                String p=u.getPath();
                if (!"/offline".equals(p) && !(offline && CORE.contains(p))) return null;
                try {
                    String file="/offline".equals(p)?"offline/offline.html":"offline"+p;
                    String mime="/offline".equals(p)?"text/html":p.endsWith(".js")?"application/javascript":"text/css";
                    return new WebResourceResponse(mime,"UTF-8",getAssets().open(file));
                } catch(IOException e) { return null; }
            }
            @Override public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError err) {
                if (req.isForMainFrame() && trusted(req.getUrl()) && !"/offline".equals(req.getUrl().getPath())) open(true);
            }
        });
        web.setWebChromeClient(new WebChromeClient());
        open(!connected());
    }
    @Override protected void onPause() { CookieManager.getInstance().flush(); super.onPause(); }
    @Override public void onBackPressed() { if(web.canGoBack()) web.goBack(); else super.onBackPressed(); }
}
