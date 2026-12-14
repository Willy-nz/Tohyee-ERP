package io.github.willy_nz.tohyee;

import android.content.ClipData;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.ImageDecoder;
import android.net.Uri;
import android.os.Build;
import androidx.core.content.IntentCompat;
import com.getcapacitor.FileUtils;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Logger;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Pictures another app shares to Tohyee (the gallery's Share › Tohyee):
 * Android lends each picture for the share, the app keeps its own copy in
 * its private cache, and a signed-in Tohyee page asks what's waiting and
 * adds them to Files for the AI. The page never names a file: it can only
 * ask what's waiting, read those copies, and tell the app to delete them.
 *
 * Only pictures are taken, only from another app (a content:// address
 * that isn't this app's own), at most 20 a share and 25 MB each. JPG and
 * PNG are kept as they are; any other picture type (HEIC, WebP) is saved
 * as a JPG, which needs Android 9 or later. A newer share replaces one
 * still waiting.
 */
@CapacitorPlugin(name = "TohyeeShare")
public class TohyeeSharePlugin extends Plugin {

    static final int MAX_PICTURES = 20;
    static final long MAX_BYTES = 25L * 1024 * 1024;
    /** The longest side of a picture saved as a JPG from another type. */
    private static final int MAX_SIDE = 3200;
    private static final String FOLDER = "shared-pictures";
    /** Marks a share this app has already kept, so opening the app again doesn't keep it twice. */
    private static final String KEPT = "io.github.willy_nz.tohyee.share.kept";

    private static final class Picture {

        final File file;
        final String type;

        Picture(File file, String type) {
            this.file = file;
            this.type = type;
        }
    }

    // Kept for the app's life, not the screen's: the app restarts its screen when the Tohyee address is first saved.
    private static final ExecutorService WORKER = Executors.newSingleThreadExecutor();
    private static final List<Picture> WAITING = new ArrayList<>();
    private static int skipped = 0;

    @Override
    public void load() {
        final Context context = getContext().getApplicationContext();
        // Copies left by an app that was closed before they were sent.
        WORKER.execute(() -> {
            if (WAITING.isEmpty()) clear(context);
        });
        receive(getActivity() == null ? null : getActivity().getIntent());
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        receive(intent);
    }

    /** How many pictures are waiting, and how many of the last share were left out. */
    @PluginMethod
    public void waiting(PluginCall call) {
        WORKER.execute(() -> call.resolve(counts()));
    }

    /** The waiting pictures as addresses this app's own pages can read. They stay until forget. */
    @PluginMethod
    public void take(PluginCall call) {
        WORKER.execute(() -> {
            JSArray pictures = new JSArray();
            for (Picture picture : WAITING) {
                if (!picture.file.isFile()) continue;
                JSObject entry = new JSObject();
                entry.put("webPath", FileUtils.getPortablePath(getContext(), getBridge().getLocalUrl(), Uri.fromFile(picture.file)));
                entry.put("type", picture.type);
                pictures.put(entry);
            }
            JSObject result = counts();
            result.put("pictures", pictures);
            call.resolve(result);
        });
    }

    /** Deletes the app's copies: they've been sent, or the person said Not now. */
    @PluginMethod
    public void forget(PluginCall call) {
        final Context context = getContext().getApplicationContext();
        WORKER.execute(() -> {
            clear(context);
            call.resolve();
        });
    }

    private static JSObject counts() {
        JSObject result = new JSObject();
        result.put("count", WAITING.size());
        result.put("skipped", skipped);
        return result;
    }

    private void receive(Intent intent) {
        final List<Uri> shared = shared(intent);
        if (shared.isEmpty()) return;
        final Context context = getContext().getApplicationContext();
        WORKER.execute(() -> {
            keep(context, shared);
            Logger.info("TohyeeShare", "Kept " + WAITING.size() + " shared picture(s), left out " + skipped + ".");
            notifyListeners("shared", counts(), true);
        });
    }

    /** What a SEND or SEND_MULTIPLE handed over, once: nothing for any other intent, or one already kept. */
    private static List<Uri> shared(Intent intent) {
        List<Uri> found = new ArrayList<>();
        if (intent == null) return found;
        String action = intent.getAction();
        boolean one = Intent.ACTION_SEND.equals(action);
        if (!one && !Intent.ACTION_SEND_MULTIPLE.equals(action)) return found;
        // Opening the app again from the recent apps list replays the share that started it.
        if ((intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return found;
        try {
            if (intent.getBooleanExtra(KEPT, false)) return found;
            if (one) {
                Uri uri = IntentCompat.getParcelableExtra(intent, Intent.EXTRA_STREAM, Uri.class);
                if (uri != null) found.add(uri);
            } else {
                ArrayList<Uri> uris = IntentCompat.getParcelableArrayListExtra(intent, Intent.EXTRA_STREAM, Uri.class);
                if (uris != null) for (Uri uri : uris) if (uri != null) found.add(uri);
            }
            ClipData clip = intent.getClipData();
            if (found.isEmpty() && clip != null) {
                for (int i = 0; i < clip.getItemCount(); i++) {
                    Uri uri = clip.getItemAt(i).getUri();
                    if (uri != null) found.add(uri);
                }
            }
            intent.putExtra(KEPT, true);
        } catch (RuntimeException error) {
            // Another app's intent can carry things this app can't unpack.
            Logger.error("TohyeeShare", "A share couldn't be read.", error);
            found.clear();
        }
        return found;
    }

    /** Replaces what was waiting with this share's pictures. Runs on the worker. */
    private static void keep(Context context, List<Uri> shared) {
        clear(context);
        File folder = new File(context.getCacheDir(), FOLDER);
        if (!folder.isDirectory() && !folder.mkdirs()) {
            skipped = shared.size();
            return;
        }
        ContentResolver resolver = context.getContentResolver();
        for (Uri uri : shared) {
            if (WAITING.size() >= MAX_PICTURES) {
                skipped++;
                continue;
            }
            Picture picture = copy(context, resolver, folder, uri);
            if (picture == null) skipped++;
            else WAITING.add(picture);
        }
    }

    /** This app's own copy of one shared picture, or null when it isn't one this app takes. */
    private static Picture copy(Context context, ContentResolver resolver, File folder, Uri uri) {
        File file = null;
        try {
            if (!"content".equals(uri.getScheme())) return leftOut("it isn't lent by another app");
            String authority = uri.getAuthority();
            // Never this app's own files, whoever asks.
            if (authority == null || authority.startsWith(context.getPackageName())) return leftOut("it's one of Tohyee's own files");
            // What the other app calls it; some don't say, so the contents decide below.
            String type = resolver.getType(uri);
            if (type != null && !type.startsWith("image/")) return leftOut("it's " + type + ", not a picture");
            file = new File(folder, UUID.randomUUID() + ".jpg");
            byte[] start = new byte[4];
            int started = 0;
            try (InputStream in = resolver.openInputStream(uri); OutputStream out = new FileOutputStream(file)) {
                if (in == null) throw new IllegalStateException("it couldn't be opened");
                byte[] buffer = new byte[64 * 1024];
                long total = 0;
                int read;
                while ((read = in.read(buffer)) != -1) {
                    for (int i = 0; i < read && started < start.length; i++) start[started++] = buffer[i];
                    total += read;
                    if (total > MAX_BYTES) throw new IllegalStateException("it's over 25 MB");
                    out.write(buffer, 0, read);
                }
                if (total == 0) throw new IllegalStateException("it's empty");
            }
            boolean jpeg = started >= 3 && (start[0] & 0xff) == 0xff && (start[1] & 0xff) == 0xd8 && (start[2] & 0xff) == 0xff;
            boolean png = started == 4 && (start[0] & 0xff) == 0x89 && start[1] == 'P' && start[2] == 'N' && start[3] == 'G';
            if (jpeg) return new Picture(file, "image/jpeg");
            if (png) {
                File named = new File(folder, UUID.randomUUID() + ".png");
                if (!file.renameTo(named)) throw new IllegalStateException("it couldn't be kept");
                return new Picture(named, "image/png");
            }
            // Any other picture type (HEIC, WebP) is saved as a JPG.
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) throw new IllegalStateException("this Android only shares JPG and PNG pictures to Tohyee");
            File original = file;
            file = new File(folder, UUID.randomUUID() + ".jpg");
            try {
                Bitmap bitmap = ImageDecoder.decodeBitmap(ImageDecoder.createSource(original), (decoder, info, source) -> {
                    decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
                    int width = info.getSize().getWidth();
                    int height = info.getSize().getHeight();
                    int longest = Math.max(width, height);
                    if (longest > MAX_SIDE) {
                        float scale = MAX_SIDE / (float) longest;
                        decoder.setTargetSize(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)));
                    }
                });
                try (OutputStream out = new FileOutputStream(file)) {
                    if (!bitmap.compress(Bitmap.CompressFormat.JPEG, 90, out)) throw new IllegalStateException("it couldn't be saved as a JPG");
                } finally {
                    bitmap.recycle();
                }
            } finally {
                if (!original.delete()) original.deleteOnExit();
            }
            return new Picture(file, "image/jpeg");
        } catch (Exception | OutOfMemoryError error) {
            if (file != null && file.exists() && !file.delete()) file.deleteOnExit();
            return leftOut(error.getClass().getSimpleName() + ": " + error.getMessage());
        }
    }

    private static Picture leftOut(String why) {
        Logger.info("TohyeeShare", "A shared item was left out: " + why + ".");
        return null;
    }

    /** Deletes every copy and forgets them. Runs on the worker. */
    private static void clear(Context context) {
        WAITING.clear();
        skipped = 0;
        File[] files = new File(context.getCacheDir(), FOLDER).listFiles();
        if (files == null) return;
        for (File file : files) if (!file.delete()) file.deleteOnExit();
    }
}
