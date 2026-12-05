// Ders Programı widget'ı (iPhone, Scriptable uygulaması)
// Hafta içi: o günün vurgulandığı hafta. Hafta sonu: gelecek haftanın tamamı.
// Widget'a dokununca program tam ekran açılır.

const SITE = "https://alieroglu023-beep.github.io/ders-programi/";

// --- tarih (Türkiye saati, UTC+3) ---
const pad = n => String(n).padStart(2, "0");
function trToday() {
  const t = new Date(Date.now() + 3 * 3600e3);
  return new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()));
}
const iso = d => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const addDays = (d, n) => new Date(d.getTime() + n * 864e5);

const today = trToday();
const dow = today.getUTCDay();
const weekend = dow === 0 || dow === 6;
const monday = addDays(today, dow === 0 ? 1 : dow === 6 ? 2 : 1 - dow);
const candidates = weekend
  ? [`hafta/${iso(monday)}.png`, "bugun.png"]
  : [`gun/${iso(today)}.png`, `hafta/${iso(monday)}.png`, "bugun.png"];

// --- resmi indir; internet yoksa son kaydedileni kullan ---
const fm = FileManager.local();
const cachePath = fm.joinPath(fm.documentsDirectory(), "ders-programi.png");

async function load() {
  for (const path of candidates) {
    try {
      const req = new Request(SITE + path + "?t=" + Date.now());
      req.timeoutInterval = 20;
      const img = await req.loadImage();
      if (req.response && req.response.statusCode === 200) {
        fm.writeImage(cachePath, img);
        return img;
      }
    } catch (e) { /* sıradakini dene */ }
  }
  return fm.fileExists(cachePath) ? fm.readImage(cachePath) : null;
}

const img = await load();
const w = new ListWidget();
w.backgroundColor = new Color("#EEF0F4");
w.setPadding(4, 4, 4, 4);
w.url = SITE;
if (img) {
  const wi = w.addImage(img);
  wi.centerAlignImage();
  wi.applyFittingContentMode();
} else {
  const t = w.addText("Program yüklenemedi.\nİnternet bağlantısını kontrol et.");
  t.font = Font.mediumSystemFont(13);
  t.centerAlignText();
}

// gece yarısından hemen sonra (TR) yenile; ayrıca gün içinde birkaç saatte bir dene
const nextMidnightTR = new Date(addDays(today, 1).getTime() - 3 * 3600e3 + 5 * 60e3);
const in3h = new Date(Date.now() + 3 * 3600e3);
w.refreshAfterDate = nextMidnightTR < in3h ? nextMidnightTR : in3h;

if (config.runsInWidget) {
  Script.setWidget(w);
} else {
  await w.presentLarge();
}
Script.complete();
