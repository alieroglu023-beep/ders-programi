// Ders Programı widget'ı (iPhone, Scriptable uygulaması) — bunu bir kez yapıştırmak yeter.
// Widget'ı çizen kod her yenilemede siteden indirilir; düzeltmeler telefona kendiliğinden gelir.
// Büyük widget: telefon programı kendisi çizer (keskin yazı). Küçük/orta widget: hazır resim.

const SITE = "https://alieroglu023-beep.github.io/ders-programi/";

const fm = FileManager.local();
const yol = fm.joinPath(fm.documentsDirectory(), "ders-programi-cizim.js");
try {
  const req = new Request(SITE + "widget/cizim.js?t=" + Date.now());
  req.timeoutInterval = 15;
  const kod = await req.loadString();
  if (req.response && req.response.statusCode === 200 && kod.includes("module.exports")) fm.writeString(yol, kod);
} catch (e) { /* internet yoksa son indirileni kullan */ }

if (fm.fileExists(yol)) {
  await importModule(yol).calistir(SITE);
} else {
  const w = new ListWidget();
  const t = w.addText("Program yüklenemedi.\nİnternet bağlantısını kontrol et.");
  t.font = Font.mediumSystemFont(13);
  t.centerAlignText();
  if (config.runsInWidget) Script.setWidget(w); else await w.presentLarge();
  Script.complete();
}
