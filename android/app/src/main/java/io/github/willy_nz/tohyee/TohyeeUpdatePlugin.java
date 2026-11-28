package io.github.willy_nz.tohyee;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Updating the app from inside the app: check says whether Tohyee's latest
 * release on GitHub is newer than this app, and install downloads that
 * release's Tohyee-&lt;version&gt;.apk, checks it against the release's
 * .sha256, and hands it to Android's own installer, which asks the person
 * before installing anything.
 *
 * The pages in the app come from the person's Tohyee server, so nothing a
 * page sends is used: the release, the file and its address are worked out
 * here, and only files on Tohyee's own releases page are downloaded. Android
 * itself refuses an update that isn't signed with this app's key, or that is
 * older than the app.
 */
@CapacitorPlugin(name = "TohyeeUpdate")
public class TohyeeUpdatePlugin extends Plugin {

    private static final String LATEST = "https://api.github.com/repos/Willy-nz/Tohyee-ERP/releases/latest";
    private static final String DOWNLOADS = "https://github.com/Willy-nz/Tohyee-ERP/releases/download/";
    private static final String APK_TYPE = "application/vnd.android.package-archive";
    /** The app is a few megabytes; anything this big isn't it. */
    private static final long MAX_BYTES = 200L * 1024 * 1024;

    private final ExecutorService worker = Executors.newSingleThreadExecutor();

    /** A refusal the page shows as it is. */
    private static final class Refused extends Exception {
        final String code;

        Refused(String code, String message) {
            super(message);
            this.code = code;
        }
    }

    private static final class Release {
        String version;
        String apkUrl;
        String sha256Url;
    }

    @PluginMethod
    public void check(PluginCall call) {
        worker.execute(() -> {
            try {
                Release release = latest();
                String current = currentVersion();
                JSObject result = new JSObject();
                result.put("current", current);
                result.put("latest", release.version);
                result.put("available", newer(release.version, current));
                String reason = cannotInstall(release);
                result.put("canInstall", reason == null);
                result.put("reason", reason == null ? JSONObject.NULL : reason);
                call.resolve(result);
            } catch (Refused refused) {
                call.reject(refused.getMessage(), refused.code);
            } catch (Exception error) {
                call.reject("Couldn't check GitHub for a newer app: " + error.getMessage(), "OFFLINE");
            }
        });
    }

    @PluginMethod
    public void install(PluginCall call) {
        worker.execute(() -> {
            File file = null;
            try {
                Context context = getContext();
                Release release = latest();
                if (!newer(release.version, currentVersion())) throw new Refused("UP_TO_DATE", "This app is already the newest (v" + currentVersion() + ").");
                String reason = cannotInstall(release);
                if (reason != null) throw new Refused("NOT_HERE", reason);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !context.getPackageManager().canRequestPackageInstalls()) {
                    // Android's own switch, once: the person turns it on and taps Update again.
                    Intent settings = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + context.getPackageName()));
                    settings.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    context.startActivity(settings);
                    throw new Refused("ALLOW_FIRST", "Android needs your OK for Tohyee to install its own updates. Turn on \"Allow from this source\", come back, and tap Update again.");
                }
                File folder = new File(context.getCacheDir(), "updates");
                clear(folder);
                if (!folder.isDirectory() && !folder.mkdirs()) throw new IOException("no room for the download");
                file = new File(folder, "Tohyee-" + release.version + ".apk");
                String actual = download(release.apkUrl, file);
                String expected = firstWord(new String(fetch(release.sha256Url, 4096), "UTF-8"));
                if (!actual.equalsIgnoreCase(expected)) throw new Refused("CHANGED", "The download doesn't match the fingerprint its release gives for it, so it was deleted and not installed.");
                PackageInfo info = context.getPackageManager().getPackageArchiveInfo(file.getAbsolutePath(), 0);
                if (info == null || !context.getPackageName().equals(info.packageName)) throw new Refused("CHANGED", "The download isn't the Tohyee app, so it was deleted and not installed.");
                Uri uri = FileProvider.getUriForFile(context, context.getPackageName() + ".fileprovider", file);
                Intent open = new Intent(Intent.ACTION_VIEW);
                open.setDataAndType(uri, APK_TYPE);
                open.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                Activity activity = getActivity();
                if (activity != null) activity.startActivity(open);
                else context.startActivity(open);
                JSObject result = new JSObject();
                result.put("version", release.version);
                call.resolve(result);
            } catch (Refused refused) {
                if (file != null && !"ALLOW_FIRST".equals(refused.code)) file.delete();
                call.reject(refused.getMessage(), refused.code);
            } catch (Exception error) {
                if (file != null) file.delete();
                call.reject("Couldn't download the new app: " + error.getMessage(), "FAILED");
            }
        });
    }

    private String currentVersion() throws Exception {
        Context context = getContext();
        String name = context.getPackageManager().getPackageInfo(context.getPackageName(), 0).versionName;
        // A test build's name ends "-test".
        return name == null ? "" : name.split("-")[0];
    }

    /** Why this app can't install the release itself, or null when it can. */
    private String cannotInstall(Release release) {
        if (getContext().getPackageName().endsWith(".test")) return "This is a test build. It can't be updated: install the newer test build from Tohyee's releases instead.";
        if (release.apkUrl == null || release.sha256Url == null) return "v" + release.version + " has no app to download yet. It's added to the release a little after it's published: try again later.";
        return null;
    }

    private static Release latest() throws Exception {
        JSONObject json = new JSONObject(new String(fetch(LATEST, 2 * 1024 * 1024), "UTF-8"));
        String tag = json.optString("tag_name", "");
        Release release = new Release();
        release.version = tag.startsWith("v") ? tag.substring(1) : tag;
        if (!release.version.matches("\\d+\\.\\d+\\.\\d+")) throw new Refused("OFFLINE", "GitHub didn't say what Tohyee's latest release is. Try again later.");
        String apk = "Tohyee-" + release.version + ".apk";
        JSONArray assets = json.optJSONArray("assets");
        for (int i = 0; assets != null && i < assets.length(); i++) {
            JSONObject asset = assets.optJSONObject(i);
            if (asset == null) continue;
            String name = asset.optString("name", "");
            String url = asset.optString("browser_download_url", "");
            // Only this release's own files on Tohyee's releases page.
            if (!url.equals(DOWNLOADS + tag + "/" + name)) continue;
            if (name.equals(apk)) release.apkUrl = url;
            if (name.equals(apk + ".sha256")) release.sha256Url = url;
        }
        return release;
    }

    /** True when a is a later x.y.z than b. */
    static boolean newer(String a, String b) {
        long left = number(a);
        long right = number(b);
        return left >= 0 && right >= 0 && left > right;
    }

    private static long number(String version) {
        if (version == null || !version.matches("\\d{1,4}\\.\\d{1,4}\\.\\d{1,4}")) return -1;
        String[] parts = version.split("\\.");
        return Long.parseLong(parts[0]) * 100000000L + Long.parseLong(parts[1]) * 10000L + Long.parseLong(parts[2]);
    }

    private static HttpURLConnection open(String address) throws IOException {
        HttpURLConnection connection = (HttpURLConnection) new URL(address).openConnection();
        connection.setConnectTimeout(15000);
        connection.setReadTimeout(30000);
        connection.setRequestProperty("User-Agent", "TohyeeApp/Android");
        connection.setRequestProperty("Accept", "application/vnd.github+json, application/octet-stream, */*");
        int status = connection.getResponseCode();
        if (status != 200) {
            connection.disconnect();
            throw new IOException("GitHub answered " + status);
        }
        return connection;
    }

    private static byte[] fetch(String address, int limit) throws IOException {
        HttpURLConnection connection = open(address);
        try (InputStream in = connection.getInputStream(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[8192];
            int read;
            while ((read = in.read(buffer)) != -1) {
                out.write(buffer, 0, read);
                if (out.size() > limit) throw new IOException("the answer was too big");
            }
            return out.toByteArray();
        } finally {
            connection.disconnect();
        }
    }

    /** Saves the file and returns its SHA-256, in hex. */
    private static String download(String address, File target) throws Exception {
        HttpURLConnection connection = open(address);
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        try (InputStream in = connection.getInputStream(); FileOutputStream out = new FileOutputStream(target)) {
            byte[] buffer = new byte[65536];
            long total = 0;
            int read;
            while ((read = in.read(buffer)) != -1) {
                total += read;
                if (total > MAX_BYTES) throw new IOException("the file was too big to be the app");
                out.write(buffer, 0, read);
                digest.update(buffer, 0, read);
            }
        } finally {
            connection.disconnect();
        }
        StringBuilder hex = new StringBuilder();
        for (byte b : digest.digest()) hex.append(String.format(Locale.ROOT, "%02x", b));
        return hex.toString();
    }

    private static String firstWord(String text) {
        String trimmed = text.trim();
        int space = trimmed.indexOf(' ');
        return space < 0 ? trimmed : trimmed.substring(0, space);
    }

    /** Earlier downloads aren't kept. */
    private static void clear(File folder) {
        File[] files = folder.listFiles();
        if (files == null) return;
        for (File file : files) file.delete();
    }
}
