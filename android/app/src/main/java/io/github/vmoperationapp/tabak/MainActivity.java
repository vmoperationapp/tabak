package io.github.vmoperationapp.tabak;

import android.os.Bundle;
import android.os.SystemClock;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

public class MainActivity extends BridgeActivity {

    /** Sayfa süreci en son ne zaman kapandı (açılıştan beri ms); ekran yeniden kurulunca da hatırlansın diye static */
    private static long lastGone = -1;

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
    }
}
