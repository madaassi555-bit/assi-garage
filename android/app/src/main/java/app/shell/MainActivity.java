package app.shell;

import android.Manifest;
import android.app.Activity;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothSocket;
import android.content.ActivityNotFoundException;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Shows the packed website full screen and lends it a Bluetooth connection to the OBD adapter. */
public class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net"; // reserved by Google for packed files
    private static final String GEMINI = "generativelanguage.googleapis.com", FIRECRAWL = "api.firecrawl.dev"; // what the page may ask
    private static final int ASK_BLUETOOTH = 1, TURN_ON = 2, ASK_MICROPHONE = 3;
    private static final UUID SERIAL = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB"); // Bluetooth serial port

    private WebView web;
    private PermissionRequest microphone; // the page is waiting for this answer
    private final Cable cable = new Cable();
    private final BroadcastReceiver switched = new BroadcastReceiver() {
        @Override public void onReceive(Context context, Intent intent) { tell("state", ""); }
    };

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.back));
        setContentView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setTextZoom(100);
        if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) WebView.setWebContentsDebuggingEnabled(true);
        web.addJavascriptInterface(new Bridge(), "NativeApp");
        web.setWebViewClient(new PackedFiles());
        web.setWebChromeClient(new Microphone());
        web.loadUrl("https://" + HOST + "/index.html");
        registerReceiver(switched, new IntentFilter(BluetoothAdapter.ACTION_STATE_CHANGED)); // sent by Android itself
    }

    @Override protected void onPause() { web.onPause(); super.onPause(); }
    @Override protected void onResume() { super.onResume(); web.onResume(); }
    @Override protected void onDestroy() {
        unregisterReceiver(switched);
        cable.close();
        web.destroy();
        web = null;
        super.onDestroy();
    }

    @SuppressWarnings("deprecation")
    @Override public void onBackPressed() {
        web.evaluateJavascript("globalThis.appBack?.() ?? false", left -> { if (!"true".equals(left)) moveTaskToBack(true); });
    }

    /** Calls btEvent(kind, value) in the page. */
    private void tell(String kind, String value) {
        runOnUiThread(() -> {
            if (web != null) web.evaluateJavascript("globalThis.btEvent?.(" + JSONObject.quote(kind) + "," + JSONObject.quote(value) + ")", null);
        });
    }

    /** Lets our own page use the microphone, after the person allowed it. */
    private class Microphone extends WebChromeClient {
        @Override public void onPermissionRequest(PermissionRequest request) {
            String[] wanted = request.getResources();
            if (!HOST.equals(request.getOrigin().getHost()) || wanted.length != 1 || !PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(wanted[0])) {
                request.deny();
            } else if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                request.grant(wanted);
            } else {
                if (microphone != null) microphone.deny();
                microphone = request;
                requestPermissions(new String[] { Manifest.permission.RECORD_AUDIO }, ASK_MICROPHONE);
            }
        }

        @Override public void onPermissionRequestCanceled(PermissionRequest request) { if (request == microphone) microphone = null; }
    }

    /** Serves the packed files. Everything else is refused, except the two services and pictures. */
    private class PackedFiles extends WebViewClient {
        private final Map<String, String> types = new HashMap<>();

        PackedFiles() {
            types.put("html", "text/html");
            types.put("css", "text/css");
            types.put("js", "text/javascript");
            types.put("png", "image/png");
            types.put("jpg", "image/jpeg");
            types.put("svg", "image/svg+xml");
            types.put("webp", "image/webp");
            types.put("json", "application/json");
            types.put("mp3", "audio/mpeg");
            types.put("woff2", "font/woff2");
        }

        @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            String scheme = url.getScheme();
            if ("blob".equals(scheme) || "data".equals(scheme)) return null;
            if ("https".equals(scheme) && !HOST.equals(url.getHost())) {
                String accept = request.getRequestHeaders().get("Accept"); // pictures of parts come from any shop's site
                if (GEMINI.equals(url.getHost()) || FIRECRAWL.equals(url.getHost()) || (accept != null && accept.startsWith("image/"))) return null;
            }
            Map<String, String> headers = new HashMap<>();
            headers.put("Cache-Control", "no-cache");
            if (HOST.equals(url.getHost()) && url.getPath() != null) {
                String path = url.getPath().equals("/") ? "/index.html" : url.getPath();
                String type = types.getOrDefault(path.substring(path.lastIndexOf('.') + 1), "application/octet-stream");
                try {
                    InputStream in = getAssets().open("www" + path);
                    headers.put("Content-Length", String.valueOf(in.available()));
                    return new WebResourceResponse(type, type.startsWith("text/") ? "utf-8" : null, 200, "OK", headers, in);
                } catch (IOException missing) { /* answered below */ }
            }
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not found", headers, new ByteArrayInputStream(new byte[0]));
        }

        // The page's own process crashed (graphics or memory): start the page again instead of closing the app.
        @Override public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            recreate();
            return true;
        }

        @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            if (HOST.equals(request.getUrl().getHost())) return false;
            if ("https".equals(request.getUrl().getScheme())) open(new Intent(Intent.ACTION_VIEW, request.getUrl()));
            return true;
        }
    }

    private void open(Intent intent) {
        try { startActivity(intent); } catch (ActivityNotFoundException none) { /* no app can show it */ }
    }

    @Override public void onRequestPermissionsResult(int code, String[] names, int[] results) {
        if (code == ASK_MICROPHONE && microphone != null) {
            if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) microphone.grant(microphone.getResources());
            else microphone.deny();
            microphone = null;
        }
        if (code != ASK_BLUETOOTH) return;
        // After two refusals Android stops asking, then only the app's settings page can allow it.
        if (!allowed() && Build.VERSION.SDK_INT >= 31 && !shouldShowRequestPermissionRationale(Manifest.permission.BLUETOOTH_CONNECT)) {
            open(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getPackageName(), null)));
        }
        tell("state", "");
    }

    @Override protected void onActivityResult(int code, int result, Intent data) { tell("state", ""); }

    private boolean allowed() {
        return Build.VERSION.SDK_INT < 31 || checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT) == PackageManager.PERMISSION_GRANTED;
    }

    private BluetoothAdapter radio() {
        BluetoothManager manager = getSystemService(BluetoothManager.class);
        return manager == null ? null : manager.getAdapter();
    }

    /** One connection to one adapter. Every new connection gets a number, so late news of an old one is ignored. */
    private class Cable {
        private BluetoothSocket socket;
        private int number;

        synchronized void close() {
            number++;
            shut(socket);
            socket = null;
        }

        private void shut(BluetoothSocket s) {
            if (s != null) try { s.close(); } catch (IOException gone) { /* already closed */ }
        }

        private synchronized boolean keep(int mine, BluetoothSocket s) {
            if (mine != number) { shut(s); return false; }
            socket = s;
            return true;
        }

        private synchronized boolean current(int mine) { return mine == number; }

        void connect(String address) {
            close();
            final int mine;
            synchronized (this) { mine = number; }
            new Thread(() -> {
                BluetoothSocket ready = null;
                // Cheap adapters often accept only one of these ways.
                for (int way = 0; way < 3 && ready == null && current(mine); way++) {
                    BluetoothSocket s = null;
                    try {
                        BluetoothDevice device = radio().getRemoteDevice(address);
                        s = way == 0 ? device.createRfcommSocketToServiceRecord(SERIAL)
                            : way == 1 ? device.createInsecureRfcommSocketToServiceRecord(SERIAL)
                            : (BluetoothSocket) device.getClass().getMethod("createRfcommSocket", int.class).invoke(device, 1);
                        if (!keep(mine, s)) return;
                        s.connect();
                        ready = s;
                    } catch (IOException | ReflectiveOperationException | RuntimeException failed) { shut(s); }
                }
                if (!current(mine)) { shut(ready); return; }
                if (ready == null) { tell("closed", ""); return; }
                tell("open", "");
                byte[] piece = new byte[1024];
                try {
                    InputStream in = ready.getInputStream();
                    for (int n; (n = in.read(piece)) >= 0 && current(mine); ) {
                        tell("data", new String(piece, 0, n, StandardCharsets.ISO_8859_1));
                    }
                } catch (IOException gone) { /* unplugged or out of reach */ }
                if (current(mine)) { close(); tell("closed", ""); }
            }, "obd").start();
        }

        void send(String text) {
            BluetoothSocket s;
            synchronized (this) { s = socket; }
            if (s == null) return;
            try { s.getOutputStream().write(text.getBytes(StandardCharsets.ISO_8859_1)); } catch (IOException gone) { shut(s); } // the reader reports it
        }
    }

    /** What js/native.js can call. Only our own packed page ever loads here. */
    private class Bridge {
        @JavascriptInterface public void keepAwake(boolean on) {
            runOnUiThread(() -> {
                if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            });
        }

        @JavascriptInterface public String btState() {
            BluetoothAdapter radio = radio();
            return radio == null ? "none" : !allowed() ? "denied" : radio.isEnabled() ? "ready" : "off";
        }

        @SuppressWarnings("deprecation")
        @JavascriptInterface public void btAsk() {
            runOnUiThread(() -> {
                if (!allowed()) requestPermissions(new String[] { Manifest.permission.BLUETOOTH_CONNECT }, ASK_BLUETOOTH);
                else try { startActivityForResult(new Intent(BluetoothAdapter.ACTION_REQUEST_ENABLE), TURN_ON); }
                catch (ActivityNotFoundException | SecurityException none) { btSettings(); }
            });
        }

        @JavascriptInterface public void btSettings() { runOnUiThread(() -> open(new Intent(Settings.ACTION_BLUETOOTH_SETTINGS))); }

        /** Adapters the phone already knows: [{ name, address }]. */
        @JavascriptInterface public String btDevices() {
            JSONArray list = new JSONArray();
            try {
                for (BluetoothDevice d : radio().getBondedDevices()) {
                    list.put(new JSONObject().put("name", d.getName() == null ? "" : d.getName()).put("address", d.getAddress()));
                }
            } catch (JSONException | RuntimeException notAllowed) { /* empty list */ }
            return list.toString();
        }

        @JavascriptInterface public void btConnect(String address) { cable.connect(address); }
        @JavascriptInterface public void btSend(String text) { cable.send(text); }
        @JavascriptInterface public void btClose() { cable.close(); }
    }
}
