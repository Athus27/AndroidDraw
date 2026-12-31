package com.edsonmatematico.benehimedraw;

import android.content.ContentResolver;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.provider.OpenableColumns;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

final class SceneDocumentIO {
    private final ContentResolver resolver;

    SceneDocumentIO(ContentResolver resolver) {
        this.resolver = resolver;
    }

    static String fileName(String name) {
        String base = name.trim().replaceAll("(?i)(\\.excalidraw)+$", "");
        return (base.isEmpty() ? "Untitled" : base) + ".excalidraw";
    }

    String name(Uri uri) throws IOException {
        try (Cursor cursor = resolver.query(uri, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
            if (cursor != null && cursor.moveToFirst() && !cursor.isNull(0)) {
                return cursor.getString(0);
            }
        }
        throw new IOException("Document name unavailable");
    }

    boolean supportsWrite(Uri uri) {
        try (Cursor cursor = resolver.query(
            uri, new String[] { DocumentsContract.Document.COLUMN_FLAGS }, null, null, null
        )) {
            return cursor != null && cursor.moveToFirst() &&
                (cursor.getInt(0) & DocumentsContract.Document.FLAG_SUPPORTS_WRITE) != 0;
        } catch (RuntimeException exception) {
            return false;
        }
    }

    Uri ensureExtension(Uri uri) throws IOException {
        String actual = name(uri);
        if (actual.toLowerCase(java.util.Locale.ROOT).endsWith(".excalidraw")) {
            return uri;
        }
        Uri renamed = DocumentsContract.renameDocument(resolver, uri, fileName(actual));
        if (renamed == null || !name(renamed).toLowerCase(java.util.Locale.ROOT).endsWith(".excalidraw")) {
            throw new IOException("Provider did not preserve .excalidraw extension");
        }
        return renamed;
    }

    byte[] read(Uri uri) throws IOException {
        try (InputStream input = resolver.openInputStream(uri);
             ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            if (input == null) {
                throw new IOException("Document cannot be read");
            }
            byte[] buffer = new byte[16384];
            int count;
            while ((count = input.read(buffer)) != -1) {
                output.write(buffer, 0, count);
            }
            return output.toByteArray();
        }
    }

    void write(Uri uri, String content) throws IOException {
        // "wt" explicitly truncates: a shorter edit must not leave old JSON bytes.
        try (OutputStream output = resolver.openOutputStream(uri, "wt")) {
            if (output == null) {
                throw new IOException("Document cannot be written");
            }
            output.write(content.getBytes(StandardCharsets.UTF_8));
            output.flush();
        }
        // Caller reports success only after close() has also succeeded.
    }
}
