package com.ziftbase.yemilo;

import android.os.Bundle;
import android.os.SystemClock;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

public class MainActivity extends BridgeActivity {

    /** Sayfa süreci en son ne zaman kapandı (açılıştan beri ms); ekran yeniden kurulunca da hatırlansın diye static */
    private static long lastGone = -1;

    /** Pencereler (Sheet.tsx) Esc tuşundaki gibi "cancel" olayıyla kapanır */
    private static final String CLOSE_TOP_DIALOG =
        "(() => { const d = [...document.querySelectorAll('dialog[open]')].pop();" +
        " if (d) d.dispatchEvent(new Event('cancel', { cancelable: true })); return !!d; })()";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // Android, sayfayı çizen süreci kapatabilir (bellek darlığı, WebView hatası). Karşılanmazsa bütün uygulama kapanır;
        // burada ekran yeniden kurulur. Kayıtlar IndexedDB'de olduğu için kaybolmaz.
        getBridge().addWebViewListener(
            new WebViewListener() {
                @Override
                public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                    long now = SystemClock.elapsedRealtime();
                    // Art arda kapanıyorsa sonsuz döngüye girme: Android'in olağan davranışına bırak
                    if (lastGone >= 0 && now - lastGone < 10_000) return false;
                    lastGone = now;
                    recreate();
                    return true;
                }
            }
        );
        // Geri tuşu: açık pencere varsa onu kapatır, yoksa önceki ekrana döner, ilk ekranda uygulamadan çıkar.
        // Capacitor bunu kendisi yapmaz; olmadığında geri tuşu her ekranda uygulamadan çıkarıyordu.
        getOnBackPressedDispatcher().addCallback(
            this,
            new OnBackPressedCallback(true) {
                @Override
                public void handleOnBackPressed() {
                    WebView view = getBridge().getWebView();
                    view.evaluateJavascript(CLOSE_TOP_DIALOG, closed -> {
                        if ("true".equals(closed)) return;
                        if (view.canGoBack()) {
                            view.goBack();
                            return;
                        }
                        setEnabled(false);
                        getOnBackPressedDispatcher().onBackPressed();
                        setEnabled(true);
                    });
                }
            }
        );
    }
}
