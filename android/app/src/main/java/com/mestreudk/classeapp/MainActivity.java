package com.mestreudk.classeapp;

import android.app.Activity;
import android.os.Bundle;
import android.net.Uri;
import android.net.ConnectivityManager;
import android.net.NetworkCapabilities;
import android.content.Intent;
import android.content.SharedPreferences;
import android.webkit.*;
import android.widget.*;
import android.graphics.Color;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

/** A origem HTTPS é compartilhada com o site somente dentro desta WebView.
 * O shell do APK usa caminhos exclusivos para nunca depender do cache da PWA. */
public final class MainActivity extends Activity {
    private static final String HOST = "classeapp.discloud.app";
    private static final String ORIGIN = "https://" + HOST;
    private static final String PREFIX = "/__classeapp_apk__";
    private static final String LOCAL = PREFIX + "/offline";
    private static final Set<String> CORE = new HashSet<>(Arrays.asList(
        "/static/styles.css", "/static/password_visibility.css", "/static/js/password_visibility.js",
        "/static/js/db.js", "/static/js/vault.js", "/static/js/offline_frequencia.js",
        "/static/js/offline_access.js", "/static/js/frequencia.js", "/static/js/offline_workspace.js",
        "/static/js/offline_contexto.js", "/static/js/offline_academico.js", "/static/js/offline_relatorios.js",
        "/static/aparencia.css", "/static/controles.css", "/static/js/aparencia.js",
        "/static/js/diario.js", "/static/js/local_academico_api.js", "/static/js/turma_detalhe.js", "/static/js/estatisticas.js",
        "/static/js/local_adapter.js", "/static/js/home.js", "/static/js/alunos.js",
        "/static/js/data_aniversario.js", "/static/js/disciplinas.js",
        "/static/offline_aparencia.css", "/static/js/offline_aparencia.js"));
    private WebView web;
    private TextView mode;
    private Button online, local;
    private SharedPreferences preferences;
    private volatile boolean offline;
    private boolean trusted(Uri u) {
        return "https".equals(u.getScheme()) && HOST.equals(u.getHost())
            && (u.getPort()==-1 || u.getPort()==443) && u.getUserInfo()==null;
    }
    private boolean localPath(String p) { return LOCAL.equals(p) || "/offline".equals(p); }
    private String localPage(String p) {
        if ((PREFIX + "/web/turmas").equals(p)) return "offline/web/turmas.html";
        if ((PREFIX + "/web/alunos").equals(p)) return "offline/web/alunos.html";
        if ((PREFIX + "/web/disciplinas").equals(p)) return "offline/web/disciplinas.html";
        if ((PREFIX + "/web/turma").equals(p)) return "offline/web/turma.html";
        if ((PREFIX + "/web/frequencia").equals(p)) return "offline/web/frequencia.html";
        if ((PREFIX + "/web/estatisticas").equals(p)) return "offline/web/estatisticas.html";
        if ((PREFIX + "/web/diario").equals(p)) return "offline/web/diario.html";
        return null;
    }
    private boolean connected() {
        ConnectivityManager cm = getSystemService(ConnectivityManager.class);
        if (cm == null) return false;
        NetworkCapabilities c = cm.getNetworkCapabilities(cm.getActiveNetwork());
        return c != null && c.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED);
    }
    private void updateBar() {
        mode.setText(offline ? "Neste dispositivo" : "Modo online");
        local.setSelected(offline);
        online.setSelected(!offline);
        local.setEnabled(!offline);
        online.setEnabled(offline);
    }
    private void open(boolean localMode) {
        if (!localMode && !connected()) {
            Toast.makeText(this, "Sem internet. Continue no modo offline.", Toast.LENGTH_SHORT).show();
            if (!offline) open(true);
            return;
        }
        offline = localMode;
        updateBar();
        web.stopLoading();
        web.loadUrl(ORIGIN + (localMode ? LOCAL : "/"));
    }
    private void fallback(String message) {
        if (offline) return;
        Toast.makeText(this, message, Toast.LENGTH_LONG).show();
        // Uma queda de rede não altera a preferência escolhida pelo professor.
        open(true);
    }
    private WebResourceResponse unavailable() {
        return new WebResourceResponse("text/plain", "UTF-8", 503, "Offline",
            java.util.Collections.singletonMap("Cache-Control", "no-store"),
            new ByteArrayInputStream("Recurso indisponível neste modo.".getBytes(java.nio.charset.StandardCharsets.UTF_8)));
    }
    private WebResourceResponse bundled(WebResourceRequest req) {
        Uri u = req.getUrl();
        if (trusted(u) && "GET".equals(req.getMethod())) {
            String p = u.getPath();
            boolean shell = LOCAL.equals(p);
            String asset = p != null && p.startsWith(PREFIX) ? p.substring(PREFIX.length()) : "";
            String page = offline ? localPage(p) : null;
            if (shell || page != null || CORE.contains(asset)) {
                try {
                    String file = shell ? "offline/offline.html" : page != null ? page : "offline" + asset;
                    String mime = (shell || page != null) ? "text/html" : asset.endsWith(".js") ? "application/javascript" : "text/css";
                    java.util.Map<String,String> headers = new java.util.HashMap<>();
                    headers.put("Cache-Control", "no-store");
                    headers.put("X-Content-Type-Options", "nosniff");
                    if (shell || page != null) headers.put("Content-Security-Policy",
                        "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
                    return new WebResourceResponse(mime, "UTF-8", 200, "OK", headers, getAssets().open(file));
                } catch (IOException e) { return unavailable(); }
            }
        }
        // No modo local não fazemos solicitações à rede nem servimos páginas autenticadas antigas.
        return offline ? unavailable() : null;
    }
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        preferences = getSharedPreferences("classeapp_mode", MODE_PRIVATE);
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        layout.setBackgroundColor(Color.rgb(16,24,39));
        // targetSdk 36: respeitar barras de sistema e teclado.
        layout.setOnApplyWindowInsetsListener((v, insets) -> {
            v.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            return insets.consumeSystemWindowInsets();
        });
        LinearLayout bar = new LinearLayout(this);
        mode = new TextView(this);
        mode.setTextColor(Color.WHITE);
        mode.setPadding(16, 12, 16, 4);
        layout.addView(mode);
        online = new Button(this); online.setText("Online");
        online.setOnClickListener(v -> {
            if (!connected()) { Toast.makeText(this, "Sem internet.", Toast.LENGTH_SHORT).show(); return; }
            preferences.edit().putBoolean("prefer_local", false).apply(); open(false);
        });
        local = new Button(this); local.setText("Offline");
        local.setOnClickListener(v -> { preferences.edit().putBoolean("prefer_local", true).apply(); open(true); });
        bar.addView(online,new LinearLayout.LayoutParams(0,-2,1));
        bar.addView(local,new LinearLayout.LayoutParams(0,-2,1));
        layout.addView(bar);
        web = new WebView(this);
        layout.addView(web,new LinearLayout.LayoutParams(-1,0,1));
        setContentView(layout);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setUserAgentString(settings.getUserAgentString() + " ClasseAppAndroid/2.3.4");
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);
        // Também intercepta fetches de workers antigos que possam existir antes da atualização.
        ServiceWorkerController.getInstance().setServiceWorkerClient(new ServiceWorkerClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebResourceRequest req) {
                return bundled(req);
            }
        });
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                Uri u = req.getUrl();
                if (!req.isForMainFrame()) return offline || !trusted(u);
                if (trusted(u)) {
                    if (offline && (LOCAL.equals(u.getPath()) || localPage(u.getPath()) != null)) return false;
                    if (localPath(u.getPath())) {
                        preferences.edit().putBoolean("prefer_local", true).apply();
                        open(true); return true;
                    }
                    if (offline) {
                        if (!connected()) {
                            Toast.makeText(MainActivity.this,"Sem internet. Dados locais preservados.",Toast.LENGTH_SHORT).show();
                            return true;
                        }
                        preferences.edit().putBoolean("prefer_local", false).apply();
                        offline = false; updateBar();
                    }
                    return false;
                }
                if ("https".equals(u.getScheme()) && !offline) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW,u)); } catch (Exception ignored) {}
                }
                return true;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                return bundled(req);
            }
            @Override public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError err) {
                if (req.isForMainFrame() && trusted(req.getUrl())) fallback("Conexão indisponível. Abrindo dados locais.");
            }
            @Override public void onReceivedHttpError(WebView view, WebResourceRequest req, WebResourceResponse res) {
                if (req.isForMainFrame() && trusted(req.getUrl()) && res.getStatusCode() >= 500)
                    fallback("Servidor indisponível. Abrindo dados locais.");
            }
            @Override public void onPageFinished(WebView view, String url) {
                if (!trusted(Uri.parse(url))) return;
                if (offline && LOCAL.equals(Uri.parse(url).getPath())) {
                    // Não voltar a uma página online antiga usando o botão físico.
                    view.clearHistory();
                } else if (!offline) {
                    // Um worker anterior pode ter entregue o shell PWA em vez da página online.
                    view.evaluateJavascript("!!document.getElementById('offline-desbloqueio')", result -> {
                        if ("true".equals(result) && url.equals(web.getUrl()))
                            fallback("Abrindo a interface local do APK.");
                    });
                }
            }
        });
        web.setWebChromeClient(new WebChromeClient());
        open(preferences.getBoolean("prefer_local", false) || !connected());
    }
    @Override protected void onPause() { CookieManager.getInstance().flush(); super.onPause(); }
    private void closeActivity() { super.onBackPressed(); }
    @Override public void onBackPressed() {
        String current=web.getUrl();
        if (offline && current!=null && localPage(Uri.parse(current).getPath()) != null) {
            Uri u=Uri.parse(current);
            String path=u.getPath();
            if ((PREFIX+"/web/frequencia").equals(path) || (PREFIX+"/web/estatisticas").equals(path) || ((PREFIX+"/web/diario").equals(path) && u.getQueryParameter("id")!=null)) {
                String id=u.getQueryParameter("id");
                web.loadUrl(ORIGIN+PREFIX+"/web/turma?id="+Uri.encode(id==null?"":id));
            } else if (!(PREFIX+"/web/turmas").equals(path)) web.loadUrl(ORIGIN+PREFIX+"/web/turmas");
            else closeActivity();
            return;
        }
        if (offline && current!=null && trusted(Uri.parse(current)) && LOCAL.equals(Uri.parse(current).getPath())) {
            web.evaluateJavascript("!!(window.ClasseOfflineWorkspace && window.ClasseOfflineWorkspace.voltar())", result -> {
                if (offline && current.equals(web.getUrl()) && !"true".equals(result)) closeActivity();
            });
            return;
        }
        if (!offline && web.canGoBack()) {
            WebBackForwardList history = web.copyBackForwardList();
            int previous = history.getCurrentIndex()-1;
            if(previous >= 0 && (localPath(Uri.parse(history.getItemAtIndex(previous).getUrl()).getPath()) || localPage(Uri.parse(history.getItemAtIndex(previous).getUrl()).getPath()) != null)) {
                open(true); return;
            }
            web.goBack();
        } else super.onBackPressed();
    }
}
