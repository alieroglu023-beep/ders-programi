# Dönem 2 Ders Programı Widget'ı

Fakültenin gönderdiği Excel'den her gün için telefon widget'ı resmi üretir.

- **Sayfa:** https://alieroglu023-beep.github.io/ders-programi/
- **Bugünün resmi:** `.../bugun.png` · **Bu haftanın resmi:** `.../bu-hafta.png`
- **Belirli bir gün:** `.../gun/2026-12-09.png` · **Belirli bir hafta (pazartesi):** `.../hafta/2026-12-07.png`

Resimler her gece 00:05'te (Türkiye saati) ve Excel her değiştiğinde kendiliğinden yenilenir.

## Program değişince

1. Bu sayfada **Add file → Upload files**'a tıkla.
2. Yeni Excel'i sürükle. Adı farklıysa önemli değil, ama eski `.xlsx` dosyasını sil (klasörde tek Excel kalsın).
3. **Commit changes**'a bas. Birkaç dakika içinde resimler güncellenir (**Actions** sekmesinden takip edilebilir).

## iPhone'a widget kurma

1. App Store'dan ücretsiz **Scriptable** uygulamasını indir.
2. Scriptable'ı aç, sağ üstteki **+** ile yeni script oluştur.
3. `widget/iphone-scriptable.js` dosyasının içeriğini kopyalayıp yapıştır, adını "Ders Programı" yap.
4. Ana ekranda boş bir yere basılı tut → sol üstte **+** → **Scriptable** → en büyük boyutu seç → **Widget Ekle**.
5. Widget'a basılı tut → **Widget'ı Düzenle** → **Script**: "Ders Programı" seç.

Widget'a dokununca program tam ekran açılır; oradan günler arasında gezebilirsin.

## Android

Hazırlanıyor (sabit adres: `bugun.png`).

## Notlar

- Excel'deki tarih yazım hataları (ör. 2026 yerine 2025) otomatik düzeltilir; düzeltmeler Actions günlüğünde uyarı olarak görünür.
- Bilgisayarda denemek için: `powershell -File olustur.ps1 -Tumu` (Edge veya Chrome gerekir).
