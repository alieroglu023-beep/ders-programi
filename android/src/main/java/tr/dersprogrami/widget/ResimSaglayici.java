package tr.dersprogrami.widget;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;

import java.io.File;
import java.io.FileNotFoundException;

/**
 * Hands the kept schedule picture to the home screen app, which draws the widget. Passing the picture itself inside
 * the widget update is limited in size; handing over its address is not.
 */
public class ResimSaglayici extends ContentProvider {
    static final String YETKI = "tr.dersprogrami.widget.resim";

    @Override public boolean onCreate() { return true; }

    @Override
    public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        // only the kept day pictures ("2026-12-07.png"), nothing else of the app's files
        String ad = uri.getLastPathSegment();
        if (ad == null || !ad.matches("\\d{4}-\\d{2}-\\d{2}\\.png")) throw new FileNotFoundException();
        File f = new File(ProgramWidget.klasor(getContext()), ad);
        if (!f.exists()) throw new FileNotFoundException();
        return ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override public String getType(Uri uri) { return "image/png"; }
    @Override public Cursor query(Uri u, String[] p, String s, String[] a, String o) { return null; }
    @Override public Uri insert(Uri u, ContentValues v) { return null; }
    @Override public int delete(Uri u, String s, String[] a) { return 0; }
    @Override public int update(Uri u, ContentValues v, String s, String[] a) { return 0; }
}
