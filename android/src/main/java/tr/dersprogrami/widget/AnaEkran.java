package tr.dersprogrami.widget;

import android.app.Activity;
import android.app.AlarmManager;
import android.app.AlertDialog;
import android.app.DownloadManager;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Intent;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.PowerManager;
import android.provider.Settings;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import java.io.BufferedReader;
import java.io.File;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * The app's only screen: today's picture, when the widget last redrew itself, a button to let it run in the
 * background, a button that adds the widget, and on opening a check for a newer version of the app.
 */
public class AnaEkran extends Activity {
    static final String SURUM = "https://github.com/alieroglu023-beep/ders-programi/releases/download/android/surum.txt";
    static final String APK = "https://github.com/alieroglu023-beep/ders-programi/releases/download/android/DersProgrami.apk";

    private ImageView resim;
    private TextView durum, son;
    private Button pil, guncelle;
    private int yeniSurum = 0;
    private boolean soruldu = false;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        float dp = getResources().getDisplayMetrics().density;
        int p = (int) (16 * dp);

        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setPadding(p, p * 2, p, p);
        l.setBackgroundColor(Color.parseColor("#EEF0F4"));

        TextView baslik = new TextView(this);
        baslik.setText("Ders Programı");
        baslik.setTextSize(24);
        baslik.setTextColor(Color.parseColor("#111827"));
        baslik.setGravity(Gravity.CENTER);
        l.addView(baslik);

        durum = new TextView(this);
        durum.setText("Yükleniyor…");
        durum.setTextColor(Color.parseColor("#6B7280"));
        durum.setGravity(Gravity.CENTER);
        durum.setPadding(0, p / 2, 0, 0);
        l.addView(durum);

        son = new TextView(this);
        son.setTextColor(Color.parseColor("#6B7280"));
        son.setTextSize(12);
        son.setGravity(Gravity.CENTER);
        son.setPadding(0, 0, 0, p / 2);
        l.addView(son);

        LinearLayout.LayoutParams bp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);

        guncelle = new Button(this);
        guncelle.setVisibility(View.GONE);
        l.addView(guncelle, bp);

        resim = new ImageView(this);
        resim.setAdjustViewBounds(true);
        l.addView(resim, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));

        pil = new Button(this);
        pil.setText("Her gece kendiliğinden yenilensin (pil kısıtlamasını kaldır)");
        LinearLayout.LayoutParams pp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        pp.topMargin = p;
        l.addView(pil, pp);

        Button ekle = new Button(this);
        ekle.setText("Widget'ı ana ekrana ekle");
        l.addView(ekle, bp);

        TextView nasil = new TextView(this);
        nasil.setText("Düğme çalışmazsa: ana ekranda boş bir yere basılı tut → Widget'lar → \"Ders Programı\"nı bul → "
                + "ana ekrana sürükle. Büyük (4×4) boyut en okunaklısı.\n\n"
                + "Widget her gece 00.01'de ve gün içinde saatte bir kendini yeniler; hemen yenilemek için üstüne dokun. "
                + "Gece yenilenmiyorsa yukarıdaki pil düğmesine bas; bazı telefonlarda (Xiaomi, Huawei, Oppo) ayrıca "
                + "Ayarlar → Uygulamalar → Ders Programı → \"Otomatik başlatma\"yı aç.");
        nasil.setTextColor(Color.parseColor("#374151"));
        nasil.setPadding(0, p, 0, 0);
        l.addView(nasil);

        ScrollView s = new ScrollView(this);
        s.addView(l);
        setContentView(s);

        ekle.setOnClickListener(v -> {
            AppWidgetManager m = AppWidgetManager.getInstance(this);
            if (m.isRequestPinAppWidgetSupported()) m.requestPinAppWidget(new ComponentName(this, ProgramWidget.class), null, null);
            else durum.setText("Bu telefonda düğmeyle eklenemiyor, aşağıdaki adımları izle.");
        });
        pil.setOnClickListener(v -> arkaPlanIzni());
        guncelle.setOnClickListener(v -> guncelle());
    }

    @Override
    protected void onResume() {
        super.onResume();
        goster();
        pilDurumu();
        ProgramWidget.geceYarisiKur(getApplicationContext());
        ProgramWidget.isKur(getApplicationContext());
        new Thread(() -> {
            boolean oldu = false;
            try { oldu = ProgramWidget.indir(getApplicationContext()); } catch (Exception ignored) { }
            final boolean sonuc = oldu;
            ProgramWidget.goster(getApplicationContext(), null);
            runOnUiThread(() -> {
                goster();
                durum.setText(sonuc ? "Güncel" : "İnternete bağlanılamadı, son kaydedilen program gösteriliyor.");
            });
        }).start();
        surumBak();
    }

    private void goster() {
        File f = ProgramWidget.gosterilecek(this);
        if (f != null) {
            Bitmap bm = BitmapFactory.decodeFile(f.getPath());
            if (bm != null) resim.setImageBitmap(bm);
        }
        SharedPreferences d = getSharedPreferences("durum", MODE_PRIVATE);
        long t = d.getLong("son", 0);
        son.setText(t == 0 ? "" : "Widget en son " + new SimpleDateFormat("d MMMM HH:mm", new Locale("tr")).format(new Date(t))
                + " yenilendi · sürüm " + surum());
    }

    // --- running in the background ---

    private boolean pilSerbest() {
        PowerManager pm = getSystemService(PowerManager.class);
        return pm == null || pm.isIgnoringBatteryOptimizations(getPackageName());
    }

    private boolean alarmSerbest() {
        if (Build.VERSION.SDK_INT < 31) return true;
        AlarmManager am = getSystemService(AlarmManager.class);
        return am == null || am.canScheduleExactAlarms();
    }

    private void pilDurumu() {
        pil.setVisibility(pilSerbest() && alarmSerbest() ? View.GONE : View.VISIBLE);
    }

    /** Asks the phone to let the widget wake at midnight and run while the phone sleeps. */
    private void arkaPlanIzni() {
        try {
            if (!pilSerbest()) {
                startActivity(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + getPackageName())));
            } else if (!alarmSerbest()) {
                startActivity(new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:" + getPackageName())));
            }
        } catch (Exception e) {
            startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName())));
        }
    }

    // --- updates ---

    private long surum() {
        try {
            android.content.pm.PackageInfo pi = getPackageManager().getPackageInfo(getPackageName(), 0);
            return Build.VERSION.SDK_INT >= 28 ? pi.getLongVersionCode() : pi.versionCode;
        } catch (Exception e) { return 0; }
    }

    /** Reads the number of the newest app on the site; offers it when it is newer than this one. */
    private void surumBak() {
        new Thread(() -> {
            int yeni = 0;
            try {
                HttpURLConnection h = (HttpURLConnection) new URL(SURUM + "?t=" + System.currentTimeMillis()).openConnection();
                h.setConnectTimeout(5000);
                h.setReadTimeout(5000);
                h.setUseCaches(false);
                try (BufferedReader r = new BufferedReader(new InputStreamReader(h.getInputStream()))) {
                    yeni = Integer.parseInt(r.readLine().trim());
                } finally {
                    h.disconnect();
                }
            } catch (Exception ignored) { }
            final int y = yeni;
            if (y <= surum()) return;
            runOnUiThread(() -> {
                yeniSurum = y;
                guncelle.setText("Yeni sürüm var: güncelle");
                guncelle.setVisibility(View.VISIBLE);
                if (soruldu || isFinishing()) return;
                soruldu = true;
                new AlertDialog.Builder(this)
                        .setTitle("Yeni güncelleme var")
                        .setMessage("Ders Programı uygulamasının yeni sürümü hazır. Şimdi güncellensin mi?")
                        .setPositiveButton("Güncelle", (d, w) -> guncelle())
                        .setNegativeButton("Sonra", null)
                        .show();
            });
        }).start();
    }

    /** Downloads the new APK and opens the installer (the phone asks once to allow installing from this app). */
    private void guncelle() {
        if (!getPackageManager().canRequestPackageInstalls()) {
            durum.setText("Önce bu uygulamaya \"bilinmeyen uygulamaları yükleme\" izni ver, sonra geri dönüp tekrar Güncelle'ye bas.");
            try {
                startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName())));
            } catch (Exception ignored) { }
            return;
        }
        DownloadManager dm = getSystemService(DownloadManager.class);
        if (dm == null) { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(APK))); return; }
        String ad = "DersProgrami-" + yeniSurum + ".apk";
        File eski = new File(getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), ad);
        if (eski.exists()) eski.delete();
        DownloadManager.Request r = new DownloadManager.Request(Uri.parse(APK + "?t=" + System.currentTimeMillis()))
                .setTitle("Ders Programı güncellemesi")
                .setMimeType("application/vnd.android.package-archive")
                .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE)
                .setDestinationInExternalFilesDir(this, Environment.DIRECTORY_DOWNLOADS, ad);
        final long id = dm.enqueue(r);
        guncelle.setEnabled(false);
        durum.setText("Güncelleme indiriliyor…");
        new Thread(() -> {
            int sonuc = DownloadManager.STATUS_RUNNING;
            for (int i = 0; i < 600 && sonuc != DownloadManager.STATUS_SUCCESSFUL && sonuc != DownloadManager.STATUS_FAILED; i++) {
                try { Thread.sleep(500); } catch (InterruptedException e) { return; }
                try (Cursor c = dm.query(new DownloadManager.Query().setFilterById(id))) {
                    if (c != null && c.moveToFirst()) sonuc = c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
                }
            }
            final boolean oldu = sonuc == DownloadManager.STATUS_SUCCESSFUL;
            runOnUiThread(() -> {
                guncelle.setEnabled(true);
                if (!oldu) { durum.setText("Güncelleme indirilemedi, internet bağlantısını kontrol edip tekrar dene."); return; }
                durum.setText("Kur'a bas, uygulama güncellenecek.");
                Intent kur = new Intent(Intent.ACTION_VIEW)
                        .setDataAndType(dm.getUriForDownloadedFile(id), "application/vnd.android.package-archive")
                        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                try { startActivity(kur); } catch (Exception e) { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(APK))); }
            });
        }).start();
    }
}
