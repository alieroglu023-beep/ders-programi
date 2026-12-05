package tr.dersprogrami.widget;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.view.View;
import android.widget.RemoteViews;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZonedDateTime;

/**
 * The home screen widget. It shows a picture of the week drawn on the site every night by the same code that draws
 * the iPhone widget (android/<date>.png, today's day highlighted), so both phones look the same. The picture is
 * kept on the phone, so the widget still shows something without internet. It is fetched again every 30 minutes
 * (the shortest the system allows), just after midnight, and when the widget is tapped.
 */
public class ProgramWidget extends AppWidgetProvider {
    static final String SITE = "https://alieroglu023-beep.github.io/ders-programi/android/";
    static final String YENILE = "tr.dersprogrami.widget.YENILE";
    static final String DOSYA = "program.png";
    static final ZoneId TR = ZoneId.of("Europe/Istanbul");

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        yenile(c, goAsync());
    }

    @Override
    public void onReceive(Context c, Intent i) {
        if (YENILE.equals(i.getAction())) { yenile(c, goAsync()); return; }
        super.onReceive(c, i);
    }

    /** Shows what is kept, then fetches today's picture in the background and shows that. */
    static void yenile(Context c, PendingResult pr) {
        final Context app = c.getApplicationContext();
        goster(app, "Ders programı yükleniyor…");
        geceYarisiKur(app);
        new Thread(() -> {
            boolean oldu = false;
            try { oldu = indir(app); } catch (Exception ignored) { }
            goster(app, oldu ? null : "Ders programı yüklenemedi.\nİnternet bağlantısını kontrol edip dokun.");
            if (pr != null) pr.finish();
        }).start();
    }

    /** Downloads android/<today>.png (falls back to android/bugun.png) into the app's files. */
    static boolean indir(Context c) throws Exception {
        String bugun = LocalDate.now(TR).toString();
        for (String ad : new String[] { bugun + ".png", "bugun.png" }) {
            HttpURLConnection h = (HttpURLConnection) new URL(SITE + ad + "?t=" + System.currentTimeMillis()).openConnection();
            h.setConnectTimeout(4000);
            h.setReadTimeout(4000);
            h.setUseCaches(false);
            try {
                if (h.getResponseCode() != 200) continue;
                File gecici = new File(c.getFilesDir(), DOSYA + ".yeni");
                try (InputStream in = h.getInputStream(); OutputStream out = new FileOutputStream(gecici)) {
                    byte[] b = new byte[16384];
                    for (int n; (n = in.read(b)) > 0; ) out.write(b, 0, n);
                }
                if (gecici.length() < 1000) continue;
                return gecici.renameTo(new File(c.getFilesDir(), DOSYA));
            } finally {
                h.disconnect();
            }
        }
        return false;
    }

    /** Puts the kept picture on every widget; the message shows only when there is no picture yet. */
    static void goster(Context c, String mesaj) {
        File f = new File(c.getFilesDir(), DOSYA);
        RemoteViews rv = new RemoteViews(c.getPackageName(), R.layout.widget);
        if (f.exists()) {
            // a new address each time, or the home screen keeps showing the old picture
            rv.setImageViewUri(R.id.resim, Uri.parse("content://" + ResimSaglayici.YETKI + "/" + DOSYA + "?v=" + f.lastModified()));
            rv.setViewVisibility(R.id.yazi, View.GONE);
        } else {
            rv.setTextViewText(R.id.yazi, mesaj != null ? mesaj : "Ders programı yükleniyor…");
            rv.setViewVisibility(R.id.yazi, View.VISIBLE);
        }
        Intent i = new Intent(c, ProgramWidget.class).setAction(YENILE);
        rv.setOnClickPendingIntent(R.id.kok, PendingIntent.getBroadcast(c, 0, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        AppWidgetManager.getInstance(c).updateAppWidget(new ComponentName(c, ProgramWidget.class), rv);
    }

    /** Asks to be woken a minute after midnight (Turkey time), so the highlighted day moves on. */
    static void geceYarisiKur(Context c) {
        AlarmManager am = c.getSystemService(AlarmManager.class);
        if (am == null) return;
        long zaman = ZonedDateTime.now(TR).toLocalDate().plusDays(1).atStartOfDay(TR).plusMinutes(1).toInstant().toEpochMilli();
        Intent i = new Intent(c, ProgramWidget.class).setAction(YENILE);
        PendingIntent pi = PendingIntent.getBroadcast(c, 1, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, zaman, pi);
    }
}
