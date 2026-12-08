package tr.dersprogrami.widget;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.view.View;
import android.widget.RemoteViews;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZonedDateTime;

/**
 * The home screen widget. It shows a picture of the week drawn on the site every night by the same code that draws
 * the iPhone widget (android/<date>.png, that day highlighted), so both phones look the same.
 *
 * The pictures of today and the coming week are kept on the phone, so when the day changes the widget only has to
 * switch to the next kept picture: that needs no internet, which the phone often does not allow at midnight while
 * it sleeps. Whenever there is internet (every 30 minutes, after midnight, after a restart, on a tap) the kept
 * pictures are checked against the site and only those that changed are downloaded again.
 */
public class ProgramWidget extends AppWidgetProvider {
    static final String SITE = "https://alieroglu023-beep.github.io/ders-programi/android/";
    static final String YENILE = "tr.dersprogrami.widget.YENILE";
    static final String KLASOR = "gun";
    static final int GUN_SAYISI = 8;   // today and the 7 days after it
    static final ZoneId TR = ZoneId.of("Europe/Istanbul");

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        yenile(c, goAsync());
    }

    @Override
    public void onReceive(Context c, Intent i) {
        String a = i.getAction();
        // the midnight alarm, a tap, and the moments the alarm is lost or the date may jump: restart, app update, clock change
        if (YENILE.equals(a) || Intent.ACTION_BOOT_COMPLETED.equals(a) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(a)
                || Intent.ACTION_TIME_CHANGED.equals(a) || Intent.ACTION_TIMEZONE_CHANGED.equals(a)) {
            yenile(c, goAsync());
            return;
        }
        super.onReceive(c, i);
    }

    /** Shows today's kept picture at once, then brings the kept pictures up to date in the background. */
    static void yenile(Context c, PendingResult pr) {
        final Context app = c.getApplicationContext();
        goster(app, null);
        geceYarisiKur(app);
        isKur(app);
        new Thread(() -> {
            try {
                boolean oldu = false;
                try { oldu = indir(app); } catch (Exception ignored) { }
                goster(app, oldu ? null : "Ders programı yüklenemedi.\nİnternet bağlantısını kontrol edip dokun.");
            } finally {
                if (pr != null) pr.finish();
            }
        }).start();
    }

    static File klasor(Context c) { return new File(c.getFilesDir(), KLASOR); }
    static File dosya(Context c, LocalDate d) { return new File(klasor(c), d + ".png"); }

    /** Fetches the pictures of today and the coming week; true when today's picture is on the phone. */
    static boolean indir(Context c) throws Exception {
        LocalDate bugun = LocalDate.now(TR);
        File k = klasor(c);
        if (!k.isDirectory() && !k.mkdirs()) throw new IOException("klasör yok");
        for (int i = 0; i < GUN_SAYISI; i++) {
            LocalDate d = bugun.plusDays(i);
            try {
                cek(d + ".png", dosya(c, d));
            } catch (IOException e) {
                break;   // no internet: don't wait for the other days too
            }
        }
        // pictures of past days are not needed any more (yesterday's stays, in case the clock is a little off)
        File[] hepsi = k.listFiles();
        if (hepsi != null) for (File f : hepsi) if (f.getName().compareTo(bugun.minusDays(1) + ".png") < 0) f.delete();
        new File(c.getFilesDir(), "program.png").delete();   // what the first version kept
        return dosya(c, bugun).exists();
    }

    /** Downloads one picture unless the kept copy is still the same as the site's. */
    static void cek(String ad, File hedef) throws IOException {
        HttpURLConnection h = (HttpURLConnection) new URL(SITE + ad + "?t=" + System.currentTimeMillis()).openConnection();
        h.setConnectTimeout(5000);
        h.setReadTimeout(8000);
        h.setUseCaches(false);
        if (hedef.exists()) h.setIfModifiedSince(hedef.lastModified());
        try {
            int kod = h.getResponseCode();
            if (kod != 200) return;   // 304: the kept one is current; 404: the site has no picture for that day
            File gecici = new File(hedef.getPath() + ".yeni");
            try (InputStream in = h.getInputStream(); OutputStream out = new FileOutputStream(gecici)) {
                byte[] b = new byte[16384];
                for (int n; (n = in.read(b)) > 0; ) out.write(b, 0, n);
            }
            if (gecici.length() < 1000 || !gecici.renameTo(hedef)) { gecici.delete(); return; }
            long zaman = h.getLastModified();
            if (zaman > 0) hedef.setLastModified(zaman);
        } finally {
            h.disconnect();
        }
    }

    /** The picture to show: today's; without it the latest kept one before today, or else the earliest after. */
    static File gosterilecek(Context c) {
        LocalDate bugun = LocalDate.now(TR);
        File f = dosya(c, bugun);
        if (f.exists()) return f;
        File[] hepsi = klasor(c).listFiles((d, ad) -> ad.endsWith(".png"));
        if (hepsi == null || hepsi.length == 0) return null;
        String bugunAd = bugun + ".png";
        File once = null, sonra = null;
        for (File x : hepsi) {
            String ad = x.getName();
            if (ad.compareTo(bugunAd) < 0) { if (once == null || ad.compareTo(once.getName()) > 0) once = x; }
            else if (sonra == null || ad.compareTo(sonra.getName()) < 0) sonra = x;
        }
        return once != null ? once : sonra;
    }

    /** Puts the picture on every widget; the message shows only when there is no picture at all. */
    static void goster(Context c, String mesaj) {
        File f = gosterilecek(c);
        RemoteViews rv = new RemoteViews(c.getPackageName(), R.layout.widget);
        if (f != null) {
            // a new address each time, or the home screen keeps showing the old picture
            rv.setImageViewUri(R.id.resim, Uri.parse("content://" + ResimSaglayici.YETKI + "/" + f.getName() + "?v=" + f.lastModified()));
            rv.setViewVisibility(R.id.yazi, View.GONE);
        } else {
            rv.setTextViewText(R.id.yazi, mesaj != null ? mesaj : "Ders programı yükleniyor…");
            rv.setViewVisibility(R.id.yazi, View.VISIBLE);
        }
        Intent i = new Intent(c, ProgramWidget.class).setAction(YENILE);
        rv.setOnClickPendingIntent(R.id.kok, PendingIntent.getBroadcast(c, 0, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        AppWidgetManager.getInstance(c).updateAppWidget(new ComponentName(c, ProgramWidget.class), rv);
        // when, and with which day, the widget was last drawn: shown in the app, to see whether the phone lets it run
        c.getSharedPreferences("durum", Context.MODE_PRIVATE).edit()
                .putLong("son", System.currentTimeMillis()).putString("gun", f != null ? f.getName() : "").apply();
    }

    /**
     * Asks to be woken a minute after midnight (Turkey time), so the highlighted day moves on. An exact alarm when the
     * phone allows it (the app declares USE_EXACT_ALARM); otherwise the system may move it by some minutes.
     */
    static void geceYarisiKur(Context c) {
        AlarmManager am = c.getSystemService(AlarmManager.class);
        if (am == null) return;
        long zaman = ZonedDateTime.now(TR).toLocalDate().plusDays(1).atStartOfDay(TR).plusMinutes(1).toInstant().toEpochMilli();
        Intent i = new Intent(c, ProgramWidget.class).setAction(YENILE);
        PendingIntent pi = PendingIntent.getBroadcast(c, 1, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        try {
            if (Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms()) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, zaman, pi);
            else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, zaman, pi);
        } catch (SecurityException e) {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, zaman, pi);
        }
    }

    /**
     * A second way in, should the phone drop the alarm: a job the system runs about every hour, kept across restarts.
     * It switches to the day's kept picture (no internet needed) and checks the site when it can.
     */
    static void isKur(Context c) {
        JobScheduler js = c.getSystemService(JobScheduler.class);
        if (js == null || js.getPendingJob(Yenileyici.IS) != null) return;
        js.schedule(new JobInfo.Builder(Yenileyici.IS, new ComponentName(c, Yenileyici.class))
                .setPeriodic(60 * 60 * 1000L)
                .setPersisted(true)
                .build());
    }
}
