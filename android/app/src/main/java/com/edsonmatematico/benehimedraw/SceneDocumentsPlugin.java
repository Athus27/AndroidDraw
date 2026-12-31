package com.edsonmatematico.benehimedraw;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Process;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "SceneDocuments")
public class SceneDocumentsPlugin extends Plugin {
    private static final String MIME = "application/vnd.excalidraw+json";
    private final Map<String, Uri> documents = new ConcurrentHashMap<>();
    private final ExecutorService ioExecutor = Executors.newSingleThreadExecutor();
    private PluginCall pending;
    private boolean destroyed;

    private synchronized boolean begin(PluginCall call) {
        if (destroyed || pending != null) {
            call.reject("Another document operation is in progress", "BUSY");
            return false;
        }
        pending = call;
        return true;
    }

    private synchronized void finish(PluginCall call, JSObject result, String error, String code) {
        if (pending != call) {
            return;
        }
        pending = null;
        if (error == null) {
            call.resolve(result);
        } else {
            call.reject(error, code);
        }
    }

    private void launch(PluginCall call, Intent intent, String callback) {
        getActivity().runOnUiThread(() -> {
            try {
                startActivityForResult(call, intent, callback);
            } catch (Exception exception) {
                finish(call, null, "Document picker unavailable", "UNAVAILABLE");
            }
        });
    }

    @PluginMethod
    public void create(PluginCall call) {
        if (call.getString("content") == null || call.getString("name") == null) {
            call.reject("Missing document content or name", "INVALID_ARGUMENT");
            return;
        }
        if (!begin(call)) {
            return;
        }
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType(MIME);
        intent.putExtra(Intent.EXTRA_TITLE, SceneDocumentIO.fileName(call.getString("name")));
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
        launch(call, intent, "created");
    }

    @PluginMethod
    public void open(PluginCall call) {
        if (!begin(call)) {
            return;
        }
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        // Providers may identify .excalidraw as JSON, binary, or unknown.
        // The editor validates the content before replacing the scene.
        intent.setType("*/*");
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
        launch(call, intent, "opened");
    }

    private boolean writable(Uri uri) {
        return getContext().checkUriPermission(uri, Process.myPid(), Process.myUid(),
            Intent.FLAG_GRANT_WRITE_URI_PERMISSION) == PackageManager.PERMISSION_GRANTED &&
            new SceneDocumentIO(getContext().getContentResolver()).supportsWrite(uri);
    }

    private JSObject descriptor(String id, Uri uri, SceneDocumentIO io) throws Exception {
        JSObject document = new JSObject();
        document.put("id", id);
        document.put("name", io.name(uri));
        document.put("writable", writable(uri));
        return document;
    }

    private Uri selected(PluginCall call, ActivityResult result) {
        if (call == null) {
            synchronized (this) {
                if (pending != null) {
                    finish(pending, null, "Document operation interrupted", "INTERRUPTED");
                }
            }
            return null;
        }
        if (result.getResultCode() != Activity.RESULT_OK) {
            finish(call, null, "Document selection canceled", "CANCELED");
            return null;
        }
        Uri uri = result.getData() == null ? null : result.getData().getData();
        if (uri == null || !"content".equals(uri.getScheme())) {
            finish(call, null, "No document returned", "INVALID_DOCUMENT");
            return null;
        }
        return uri;
    }

    @ActivityCallback
    private void created(PluginCall call, ActivityResult result) {
        Uri selected = selected(call, result);
        if (selected == null) {
            return;
        }
        ioExecutor.execute(() -> {
            try {
                SceneDocumentIO io = new SceneDocumentIO(getContext().getContentResolver());
                Uri uri = io.ensureExtension(selected);
                io.write(uri, call.getString("content"));
                String id = UUID.randomUUID().toString();
                JSObject document = descriptor(id, uri, io);
                documents.put(id, uri);
                finish(call, document, null, null);
            } catch (Exception exception) {
                finish(call, null, "Could not write the new document", "WRITE_FAILED");
            }
        });
    }

    @ActivityCallback
    private void opened(PluginCall call, ActivityResult result) {
        Uri uri = selected(call, result);
        if (uri == null) {
            return;
        }
        ioExecutor.execute(() -> {
            try {
                SceneDocumentIO io = new SceneDocumentIO(getContext().getContentResolver());
                byte[] content = io.read(uri);
                String id = UUID.randomUUID().toString();
                JSObject document = descriptor(id, uri, io);
                JSObject response = new JSObject();
                response.put("document", document);
                response.put("data", Base64.encodeToString(content, Base64.NO_WRAP));
                response.put("mimeType", getContext().getContentResolver().getType(uri));
                documents.put(id, uri);
                finish(call, response, null, null);
            } catch (Exception exception) {
                finish(call, null, "Could not read the document", "READ_FAILED");
            }
        });
    }

    @PluginMethod
    public void save(PluginCall call) {
        String id = call.getString("id");
        String content = call.getString("content");
        Uri uri = id == null ? null : documents.get(id);
        if (uri == null || content == null) {
            call.reject("Reopen the document or use Save as", "INVALID_DOCUMENT");
            return;
        }
        if (!begin(call)) {
            return;
        }
        ioExecutor.execute(() -> {
            try {
                if (!writable(uri)) {
                    finish(call, null, "Document is no longer writable", "READ_ONLY");
                    return;
                }
                SceneDocumentIO io = new SceneDocumentIO(getContext().getContentResolver());
                io.write(uri, content);
                finish(call, descriptor(id, uri, io), null, null);
            } catch (Exception exception) {
                finish(call, null, "Could not update the document", "WRITE_FAILED");
            }
        });
    }

    @Override
    protected synchronized void handleOnDestroy() {
        destroyed = true;
        if (pending != null) {
            finish(pending, null, "Document operation interrupted", "INTERRUPTED");
        }
        documents.clear();
        ioExecutor.shutdown();
    }
}
