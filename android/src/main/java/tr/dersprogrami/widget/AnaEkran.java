package tr.dersprogrami.widget;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.os.Bundle;
import android.view.Gravity;
import android.widget.Button;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import java.io.File;

/** The app's only screen: today's picture, how to add the widget, and a button that adds it. */
public class AnaEkran extends Activity {
    private ImageView resim;
    private TextView durum;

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
        durum.setPadding(0, p / 2, 0, p / 2);
        l.addView(durum);

        resim = new ImageView(this);
        resim.setAdjustViewBounds(true);
        l.addView(resim, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));

        Button ekle = new Button(this);
        ekle.setText("Widget'ı ana ekrana ekle");
        LinearLayout.LayoutParams bp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        bp.topMargin = p;
        l.addView(ekle, bp);

        TextView nasil = new TextView(this);
        nasil.setText("Düğme çalışmazsa: ana ekranda boş bir yere basılı tut → Widget'lar → \"Ders Programı\"nı bul → "
                + "ana ekrana sürükle. Büyük (4×4) boyut en okunaklısı.\n\n"
                + "Widget her gün kendini yeniler; hemen yenilemek için üstüne dokun.");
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
    }

    @Override
    protected void onResume() {
        super.onResume();
        goster();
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
    }

    private void goster() {
        File f = new File(getFilesDir(), ProgramWidget.DOSYA);
        if (!f.exists()) return;
        Bitmap bm = BitmapFactory.decodeFile(f.getPath());
        if (bm != null) resim.setImageBitmap(bm);
    }
}
