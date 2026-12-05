// Ders Programı — widget'ı telefonun kendisi çizer (Scriptable).
// Bu dosya her yenilemede siteden indirilir; telefonda elle değiştirmeyin.
// Görünüm sitedeki resimle aynıdır (Excel renkleri, yerleşim); ölçüler 1000 px genişliğindeki
// resmin ölçüleridir ve widget'ın gerçek boyutuna göre küçültülür, böylece yazılar her telefonda keskin kalır.

const KOYU = "#111827", GRI = "#6B7280", ZEMIN = "#EEF0F4";

// büyük widget boyutu (pt), ekranın uzun kenarına göre
const BOYUTLAR = {
  956: [364, 382], 932: [364, 382], 926: [364, 382], 896: [360, 379],
  874: [338, 354], 852: [338, 354], 844: [338, 354], 812: [329, 345], 736: [348, 357], 667: [321, 324],
};

function widgetBoyutu() {
  const s = Device.screenSize();
  const kisa = Math.min(s.width, s.height), uzun = Math.round(Math.max(s.width, s.height));
  const b = BOYUTLAR[uzun];
  if (b) return { w: b[0], h: b[1] };
  const w = Math.floor(kisa * 0.84);
  return { w, h: Math.floor(w * 1.05) };
}

// --- tarih (Türkiye saati, UTC+3) ---
const pad = n => String(n).padStart(2, "0");
const iso = d => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const gunEkle = (d, n) => new Date(d.getTime() + n * 864e5);
function trBugun() {
  const t = new Date(Date.now() + 3 * 3600e3);
  return new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()));
}

// --- ölçüler (resimdeki CSS px) ---
const OLCU = {
  kenar: 18, ust: 44, ustBosluk: 12, gunBaslik: 44, aralik: 5, ara: 30, saatPay: 0.09,
  t: { boy: 13.5, satir: 1.2, en: 0.56 }, p: { boy: 13, satir: 1.2, en: 0.5 }, w: { boy: 11.5, satir: 1.2, en: 0.5 }, big: { boy: 46, satir: 1.1, en: 0.6 },
};

// estimated height of a text when wrapped word by word into the given width (CSS px), fonts scaled by f
function yaziYuksekligi(y, genislik, f) {
  const o = OLCU[y.tur] || OLCU.p;
  if (y.tur === "big") return o.boy * o.satir;
  const harf = Math.max(4, Math.floor(genislik / (o.boy * f * o.en)));
  let satir = 1, dolu = 0;
  for (const k of (y.metin || "").split(" ")) {
    const n = k.length;
    if (dolu && dolu + 1 + n > harf) { satir++; dolu = n; } else dolu += (dolu ? 1 : 0) + n;
    if (dolu > harf) { satir += Math.floor(dolu / harf); dolu %= harf; }
  }
  return satir * o.boy * f * o.satir;
}
function parcaYuksekligi(p, genislik, f) {
  const ic = genislik - (p.yarim ? 12 : 16);
  const yazilar = p.yazi || [];
  let h = p.yarim ? 8 : (p.bant ? 12 : 10);
  for (const y of yazilar) h += yaziYuksekligi(y, ic, f);
  h += (p.yarim ? 3 : 4) * Math.max(0, yazilar.length - 1);
  return h;
}
// heights of a card's pieces: each gets what its text needs, what is left goes to the non-band pieces
function parcaBoylari(parcalar, gen, h, f) {
  const cizgi = parcalar.some(p => p.yarim) ? 2 * (parcalar.length - 1) : 0;
  const ist = parcalar.map(p => parcaYuksekligi(p, gen, f));
  const top = ist.reduce((a, b) => a + b, 0), yer = h - cizgi;
  if (top >= yer) return ist.map(v => v * yer / top);
  const esnek = parcalar.filter(p => !p.bant).length || parcalar.length;
  return ist.map((v, i) => v + (parcalar[i].bant && esnek < parcalar.length ? 0 : (yer - top) / esnek));
}

// --- çizim ---
function ciz(veri, bugunIso, boyut) {
  const u = boyut.w / 1000;                       // pt per CSS px
  const W = 1000 - 2 * OLCU.kenar;                // content width (CSS px)
  const H = 1000 * boyut.h / boyut.w - 2 * OLCU.kenar;
  const g = OLCU.aralik;
  const saatW = Math.round((W + 2 * g) * OLCU.saatPay) - g;
  const gunW = (W - saatW - 5 * g) / 5;
  const pt = v => Math.max(0, v * u);
  const renk = (hex, a) => new Color(hex || "#FFFFFF", a === undefined ? 1 : a);

  const w = new ListWidget();
  w.backgroundColor = renk(ZEMIN);
  w.setPadding(pt(OLCU.kenar), pt(OLCU.kenar), pt(OLCU.kenar), pt(OLCU.kenar));
  w.spacing = 0;

  const yaz = (yer, metin, boy, kalin, rengi) => {
    const t = yer.addText(metin || "");
    t.font = kalin === 2 ? Font.heavySystemFont(pt(boy)) : kalin ? Font.boldSystemFont(pt(boy)) : Font.systemFont(pt(boy));
    t.textColor = renk(rengi || KOYU);
    return t;
  };
  const kutu = (yer, gen, yuk) => {
    const s = yer.addStack();
    s.size = new Size(pt(gen), pt(yuk));
    return s;
  };

  // üst satır: komite, ad, hafta
  const ust = kutu(w, W, OLCU.ust);
  ust.layoutHorizontally(); ust.centerAlignContent();
  if (veri.komite) {
    const pill = ust.addStack();
    pill.backgroundColor = renk(KOYU); pill.cornerRadius = pt(14);
    pill.setPadding(pt(6), pt(12), pt(6), pt(12));
    const k = yaz(pill, veri.komite, 14, true, "#FFFFFF"); k.lineLimit = 1;
    ust.addSpacer(pt(12));
  }
  const ad = yaz(ust, veri.ad, 21, true); ad.lineLimit = 1; ad.minimumScaleFactor = 0.6;
  ust.addSpacer();
  const sag = ust.addStack(); sag.layoutVertically(); sag.bottomAlignContent();
  const hf = yaz(sag, veri.hafta, 19, true); hf.rightAlignText(); hf.lineLimit = 1;
  const ar = yaz(sag, veri.aralik, 14, false, GRI); ar.rightAlignText(); ar.lineLimit = 1;
  w.addSpacer(pt(OLCU.ustBosluk));

  // gün başlıkları
  const bas = kutu(w, W, OLCU.gunBaslik);
  bas.layoutHorizontally(); bas.centerAlignContent();
  bas.addSpacer(pt(saatW));
  veri.gunler.forEach((gun, i) => {
    bas.addSpacer(pt(g));
    const bugun = gun.iso === bugunIso;
    const s = kutu(bas, gunW, OLCU.gunBaslik);
    s.layoutVertically(); s.centerAlignContent();
    s.addSpacer();
    if (bugun) {
      const pill = s.addStack();
      pill.backgroundColor = renk(KOYU); pill.cornerRadius = pt(12);
      pill.setPadding(pt(3), pt(14), pt(4), pt(14));
      yaz(pill, gun.ad, 16, true, "#FFFFFF").lineLimit = 1;
    } else {
      const t = yaz(s, gun.ad, 16, true); t.lineLimit = 1; t.minimumScaleFactor = 0.7;
    }
    const tr = yaz(s, gun.tarih, 12.5, bugun, bugun ? KOYU : GRI); tr.lineLimit = 1;
    s.addSpacer();
  });

  // satır yükseklikleri: her satıra en az içeriği kadar yer, artan yer eşit paylaşılır (resimdeki tablo gibi)
  const satirlar = veri.satirlar;
  const kart = {};
  for (const k of veri.kartlar) kart[`${k.satir},${k.gun}`] = k;
  const ortu = {};   // rows covered by a taller card
  for (const k of veri.kartlar) for (let r = k.satir + 1; r < k.satir + k.boy; r++) ortu[`${r},${k.gun}`] = true;
  const kesilen = r => veri.kartlar.some(k => k.satir < r && r < k.satir + k.boy);
  const ihtiyacHesapla = f => satirlar.map((s, r) => {
    if (s.ara !== undefined) return OLCU.ara;
    let h = 34;
    for (let c = 0; c < 5; c++) {
      const k = kart[`${r},${c}`];
      if (!k || k.boy > 1) continue;
      const parcalar = k.parca || [];
      const toplam = parcalar.reduce((a, p) => a + parcaYuksekligi(p, gunW, f), 0) + (parcalar.some(p => p.yarim) ? 2 * (parcalar.length - 1) : 0);
      h = Math.max(h, toplam);
    }
    return h;
  });
  const govde = H - OLCU.ust - OLCU.ustBosluk - OLCU.gunBaslik - g * satirlar.length;
  const derslik = satirlar.map(s => s.ara === undefined);   // break rows keep their height
  // a crowded week: rows shrink in proportion, and only the cards that then lack room draw their text smaller
  const F = 1;
  const ihtiyac = ihtiyacHesapla(F);
  const sabit = ihtiyac.reduce((a, h, r) => a + (derslik[r] ? 0 : h), 0);
  const esnek = ihtiyac.reduce((a, h, r) => a + (derslik[r] ? h : 0), 0);
  const kalan = govde - sabit;
  const yuk = ihtiyac.map((h, r) => {
    if (!derslik[r]) return h;
    if (esnek >= kalan) return h * kalan / esnek;
    const n = derslik.filter(Boolean).length;
    return h + (kalan - esnek) / n;
  });
  ciz.son = { F, govde, ihtiyac, yuk };   // for checking the layout off the phone

  // full-width break bar
  const araCubugu = (yer, s, gen, h) => {
    const b = kutu(yer, gen, h);
    b.layoutHorizontally(); b.centerAlignContent();
    b.backgroundColor = renk("#FFFFFF", 0.7); b.cornerRadius = pt(h / 2);
    b.addSpacer();
    if (s.saat) { yaz(b, s.saat, 13, false, GRI).lineLimit = 1; b.addSpacer(pt(12)); }
    const t = yaz(b, s.ara, 13, true, GRI); t.lineLimit = 1; t.minimumScaleFactor = 0.5;
    b.addSpacer();
  };

  const kartCiz = (yer, k, h, bugun) => {
    const s = kutu(yer, gunW, h);
    s.layoutVertically();
    s.backgroundColor = renk("#FFFFFF"); s.cornerRadius = pt(11);
    if (bugun) { s.borderWidth = Math.max(1.5, pt(3)); s.borderColor = renk(KOYU); }
    const parcalar = (k && k.parca) || [];
    if (!parcalar.length) return;
    // a cross lesson's halves are split by a thin white line
    const yarim = parcalar.some(p => p.yarim);
    // one text size for the whole card: the largest whose estimate fits (smaller text also needs fewer lines)
    const cizgi = yarim ? 2 * (parcalar.length - 1) : 0;
    let olcek = F;
    while (olcek > 0.62 && parcalar.reduce((a, p) => a + parcaYuksekligi(p, gunW, olcek), 0) > h - cizgi) olcek -= 0.02;
    const boylar = parcaBoylari(parcalar, gunW, h, olcek);
    parcalar.forEach((p, i) => {
      if (i > 0 && yarim) s.addSpacer(pt(2));
      const ph = boylar[i];
      const ps = kutu(s, gunW, ph);
      ps.layoutVertically(); ps.centerAlignContent();
      if (p.renk && p.renk.toUpperCase() !== "#FFFFFF" || p.yarim) ps.backgroundColor = renk(p.renk);
      if (p.yarim) ps.setPadding(pt(4), pt(6), pt(4), pt(6)); else ps.setPadding(pt(5), pt(8), pt(5), pt(8));
      ps.spacing = pt(p.yarim ? 3 : 4);
      ps.addSpacer();
      // a piece with more text than room: all its lines shrink together, so the card keeps its look
      for (const y of p.yazi || []) {
        const st = OLCU[y.tur] || OLCU.p;
        // "LAB-Grup B" stays on one line (never a lone "B")
        const t = yaz(ps, (y.metin || "").replace(/-Grup ([A-Z])$/, "‑Grup $1"), y.tur === "big" ? st.boy : st.boy * olcek, y.tur === "big" ? 2 : y.tur === "t" ? 1 : 0, y.renk || KOYU);
        t.centerAlignText();
        if (y.tur === "w") t.textOpacity = 0.68;
        t.lineLimit = y.tur === "big" ? 1 : y.tur === "w" ? 2 : 3;
        t.minimumScaleFactor = y.tur === "big" ? 0.25 : 0.6;
      }
      ps.addSpacer();
    });
  };

  // gövde: kimsenin üstünden geçmediği aralar tam genişlik çubuk, aradaki satırlar sütun sütun
  const bolumler = [];
  let bolum = [];
  satirlar.forEach((s, r) => {
    if (s.ara !== undefined && !kesilen(r)) { if (bolum.length) bolumler.push(bolum); bolumler.push({ ara: r }); bolum = []; }
    else bolum.push(r);
  });
  if (bolum.length) bolumler.push(bolum);

  bolumler.forEach(b => {
    w.addSpacer(pt(g));
    if (!Array.isArray(b)) { araCubugu(w, satirlar[b.ara], W, yuk[b.ara]); return; }
    const toplamH = b.reduce((a, r) => a + yuk[r], 0) + g * (b.length - 1);
    const sat = kutu(w, W, toplamH);
    sat.layoutHorizontally(); sat.topAlignContent();
    // saat sütunu
    const sc = kutu(sat, saatW, toplamH); sc.layoutVertically();
    b.forEach((r, i) => {
      if (i) sc.addSpacer(pt(g));
      const s = satirlar[r];
      const hc = kutu(sc, saatW, yuk[r]); hc.layoutVertically(); hc.centerAlignContent();
      hc.addSpacer();
      if (s.ara !== undefined) { const t = yaz(hc, s.saat || "", 10, false, GRI); t.centerAlignText(); t.minimumScaleFactor = 0.5; }
      else if (s.bas) {
        const a = yaz(hc, s.bas, 15, true); a.lineLimit = 1; a.minimumScaleFactor = 0.6;
        const z = yaz(hc, s.bit, 12.5, false, GRI); z.lineLimit = 1; z.minimumScaleFactor = 0.6;
      }
      hc.addSpacer();
    });
    // gün sütunları
    for (let c = 0; c < 5; c++) {
      sat.addSpacer(pt(g));
      const bugun = veri.gunler[c] && veri.gunler[c].iso === bugunIso;
      const col = kutu(sat, gunW, toplamH); col.layoutVertically();
      let ilk = true;
      b.forEach((r, i) => {
        if (ortu[`${r},${c}`]) return;
        if (!ilk) col.addSpacer(pt(g));
        ilk = false;
        const k = kart[`${r},${c}`];
        if (satirlar[r].ara !== undefined && !k) { araCubugu(col, { ara: satirlar[r].ara }, gunW, yuk[r]); return; }
        let h = yuk[r];
        if (k) for (let j = 1; j < k.boy; j++) h += g + yuk[r + j];
        kartCiz(col, k, h, bugun);
      });
    }
  });
  w.addSpacer();
  return w;
}

// --- veriyi indir; internet yoksa son kaydedileni kullan ---
async function veriYukle(SITE, pazartesi) {
  const fm = FileManager.local();
  const yol = fm.joinPath(fm.documentsDirectory(), `ders-programi-${pazartesi}.json`);
  try {
    const req = new Request(`${SITE}veri/${pazartesi}.json?t=${Date.now()}`);
    req.timeoutInterval = 20;
    const metin = await req.loadString();
    if (req.response && req.response.statusCode === 200) {
      const v = JSON.parse(metin);
      fm.writeString(yol, metin);
      return v;
    }
  } catch (e) { /* kayıtlıyı dene */ }
  try { if (fm.fileExists(yol)) return JSON.parse(fm.readString(yol)); } catch (e) { }
  return null;
}

// eski yol: hazır resim (küçük/orta widget ya da veri yoksa)
async function resimWidget(SITE, adaylar) {
  const fm = FileManager.local();
  const yol = fm.joinPath(fm.documentsDirectory(), "ders-programi.png");
  let img = null;
  for (const a of adaylar) {
    try {
      const req = new Request(SITE + a + "?t=" + Date.now());
      req.timeoutInterval = 20;
      const i = await req.loadImage();
      if (req.response && req.response.statusCode === 200) { img = i; fm.writeImage(yol, i); break; }
    } catch (e) { }
  }
  if (!img && fm.fileExists(yol)) img = fm.readImage(yol);
  const w = new ListWidget();
  w.backgroundColor = new Color(ZEMIN);
  w.setPadding(4, 4, 4, 4);
  if (img) { const wi = w.addImage(img); wi.centerAlignImage(); wi.applyFittingContentMode(); }
  else { const t = w.addText("Program yüklenemedi.\nİnternet bağlantısını kontrol et."); t.font = Font.mediumSystemFont(13); t.centerAlignText(); }
  return w;
}

async function calistir(SITE) {
  const bugun = trBugun();
  const dow = bugun.getUTCDay();
  const haftasonu = dow === 0 || dow === 6;
  const pazartesi = gunEkle(bugun, dow === 0 ? 1 : dow === 6 ? 2 : 1 - dow);
  const aile = config.widgetFamily || "large";

  let w = null;
  if (aile === "large") {
    const veri = await veriYukle(SITE, iso(pazartesi));
    if (veri) { try { w = ciz(veri, haftasonu ? "" : iso(bugun), widgetBoyutu()); } catch (e) { w = null; } }
  }
  if (!w) {
    w = await resimWidget(SITE, haftasonu
      ? [`hafta/${iso(pazartesi)}.png`, "bugun.png"]
      : [`gun/${iso(bugun)}.png`, `hafta/${iso(pazartesi)}.png`, "bugun.png"]);
  }
  w.url = SITE;
  // gece yarısından hemen sonra (TR) yenile; ayrıca gün içinde birkaç saatte bir dene
  const geceYarisi = new Date(gunEkle(bugun, 1).getTime() - 3 * 3600e3 + 5 * 60e3);
  const ucSaat = new Date(Date.now() + 3 * 3600e3);
  w.refreshAfterDate = geceYarisi < ucSaat ? geceYarisi : ucSaat;

  if (config.runsInWidget) Script.setWidget(w);
  else await w.presentLarge();
  Script.complete();
}

module.exports = { calistir, ciz };
