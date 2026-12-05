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

// --- ölçüler (CSS px: 1000 px = widget genişliği) ---
// Lesson text has one size everywhere, large enough to read; when a card has less room than its text needs,
// lines are dropped (instructor first, then the end of the topic) instead of the text getting smaller.
const OLCU = {
  kenar: 14, ust: 40, ustBosluk: 8, gunBaslik: 40, aralik: 4, ara: 28, saatPay: 0.075,
  t: { boy: 16.5, satir: 1.22, enCok: 3 }, p: { boy: 15, satir: 1.22, enCok: 3 },
  w: { boy: 13.5, satir: 1.22, enCok: 2 }, big: { boy: 46, satir: 1.1, enCok: 1 },
  bosluk: 2, icDikey: 4, icYatay: 5,
};
const SIRA = { t: 0, big: 0, p: 1, w: 2 };   // which lines get room first

// approximate width of text in em (San Francisco proportions): narrow, wide, capital and ordinary letters
function harfEni(c) {
  if (" .,:;'!|/-()".includes(c)) return 0.3;
  if ("iılIjtfrİ".includes(c)) return 0.3;
  if ("mwMW".includes(c)) return 0.86;
  if (c >= "A" && c <= "Z" || "ÇĞÖŞÜ".includes(c)) return 0.68;
  if (c >= "0" && c <= "9") return 0.58;
  return 0.54;
}
const metinEni = (s, boy, kalin) => [...s].reduce((a, c) => a + harfEni(c), 0) * boy * (kalin ? 1.05 : 1) * 1.06;   // 1.06: on the iPhone "Tıbbi Mikrobiyoloji" fits one line, "Anatomi LAB-Grup A" needs two

// lines a text needs when wrapped word by word into the given width (CSS px)
function satirGerek(y, genislik) {
  const o = OLCU[y.tur] || OLCU.p;
  if (y.tur === "big") return 1;
  const kalin = y.tur === "t";
  const bosluk = metinEni(" ", o.boy, kalin);
  let toplam = 0;
  for (const parca of (y.metin || "").split("\n")) {   // a written line break starts a new line
    let satir = 1, dolu = 0;
    for (const k of parca.split(" ")) {
      const n = metinEni(k, o.boy, kalin);
      if (dolu && dolu + bosluk + n > genislik) { satir++; dolu = n; } else dolu += (dolu ? bosluk : 0) + n;
      while (dolu > genislik) { satir++; dolu -= genislik; }
    }
    toplam += satir;
  }
  return Math.min(toplam, o.enCok);
}const satirBoyu = y => { const o = OLCU[y.tur] || OLCU.p; return o.boy * o.satir; };
function parcaYuksekligi(p, genislik) {
  const ic = genislik - 2 * OLCU.icYatay;
  const yazilar = p.yazi || [];
  let h = 2 * OLCU.icDikey + 1.5 + OLCU.bosluk * Math.max(0, yazilar.length - 1);
  for (const y of yazilar) h += satirGerek(y, ic) * satirBoyu(y);
  return h;
}
// how many lines each text of a piece may use in height h: one line each by priority, then the rest
function satirDagit(p, genislik, h) {
  const ic = genislik - 2 * OLCU.icYatay;
  const yazilar = p.yazi || [];
  const gerek = yazilar.map(y => satirGerek(y, ic));
  const ver = yazilar.map(() => 0);
  let yer = h - 2 * OLCU.icDikey - 1.5;   // a little slack: when the phone runs out of room it cuts the title first
  const sira = yazilar.map((y, i) => i).sort((a, b) => (SIRA[yazilar[a].tur] || 1) - (SIRA[yazilar[b].tur] || 1) || a - b);
  for (const tur of [0, 1]) {
    for (const i of sira) {
      if (sira.some(j => j !== i && sira.indexOf(j) < sira.indexOf(i) && !ver[j])) break;   // the topic before the instructor: once one is left out, so is what follows
      const hepsi = tur === 1 || (SIRA[yazilar[i].tur] || 1) <= 1;   // the lesson name, then the topic, in full before the instructor
      while (ver[i] < gerek[i] && (hepsi || ver[i] === 0)) {
        const m = satirBoyu(yazilar[i]) + (ver[i] === 0 && sira.some(j => ver[j] > 0) ? OLCU.bosluk : 0);
        if (m > yer + 0.5) break;
        yer -= m; ver[i]++;
        if (!hepsi) break;
      }
    }
  }
  // room left over: let texts run one line longer than estimated (the phone's font can be wider than the estimate)
  for (const i of sira) {
    if (!ver[i] || yazilar[i].tur === "big") continue;
    const enCok = (OLCU[yazilar[i].tur] || OLCU.p).enCok;
    while (ver[i] < enCok && satirBoyu(yazilar[i]) <= yer + 0.5) { yer -= satirBoyu(yazilar[i]); ver[i]++; }
  }
  return ver;
}
// heights of a card's pieces: each gets what its text needs, what is left goes to the non-band pieces
function parcaBoylari(parcalar, gen, h) {
  const cizgi = parcalar.some(p => p.yarim) ? 2 * (parcalar.length - 1) : 0;
  const ist = parcalar.map(p => parcaYuksekligi(p, gen));
  const top = ist.reduce((a, b) => a + b, 0), yer = h - cizgi;
  if (top >= yer) {
    // short of room: every piece first keeps room for its lesson name (so "Grup A" never goes), the rest is shared by need
    const ic = gen - 2 * OLCU.icYatay;
    const taban = parcalar.map((p, i) => Math.min(ist[i], 2 * OLCU.icDikey + 1.5 + (p.yazi || []).filter(y => SIRA[y.tur] === 0).reduce((a, y) => a + satirGerek(y, ic) * satirBoyu(y), 0)));
    const tabanTop = taban.reduce((a, b) => a + b, 0);
    if (tabanTop >= yer) return taban.map(v => v * yer / tabanTop);
    const fazla = top - tabanTop;
    return taban.map((v, i) => v + (fazla ? (ist[i] - v) * (yer - tabanTop) / fazla : 0));
  }
  const esnek = parcalar.filter(p => !p.bant).length || parcalar.length;
  return ist.map((v, i) => v + (parcalar[i].bant && esnek < parcalar.length ? 0 : (yer - top) / esnek));
}
// Long lab names, shortened in the widget only (the web page shows them in full)
function kisalt(s) {
  return (s || "")
    .replace(/^Histoloji ve Embriyoloji LAB/, "Histoloji LAB")
    .replace(/^Tıbbi Mikrobiyoloji LAB/, "Mikrobiyoloji LAB")
    .replace(/^Tıbbi Biyokimya LAB/, "Biyokimya LAB");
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
  // when the widget was last drawn (Turkey time): shows at a glance whether the phone has redrawn it
  const simdi = new Date(Date.now() + 3 * 3600e3);
  const saat = String(simdi.getUTCHours()).padStart(2, "0") + ":" + String(simdi.getUTCMinutes()).padStart(2, "0");
  const ar = yaz(sag, veri.aralik + " · " + saat, 14, false, GRI); ar.rightAlignText(); ar.lineLimit = 1;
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
    // the phone lines these up on the left: each sits in a row pushed right by half the room it leaves
    const ortaSira = en => { const r = s.addStack(); r.layoutHorizontally(); const sol = (gunW - en) / 2; if (sol > 0.5) r.addSpacer(pt(sol)); return r; };
    if (bugun) {
      const pill = ortaSira(metinEni(gun.ad, 16, true) + 28).addStack();
      pill.backgroundColor = renk(KOYU); pill.cornerRadius = pt(12);
      pill.setPadding(pt(3), pt(14), pt(4), pt(14));
      yaz(pill, gun.ad, 16, true, "#FFFFFF").lineLimit = 1;
    } else {
      const t = yaz(ortaSira(metinEni(gun.ad, 16, true)), gun.ad, 16, true); t.lineLimit = 1; t.minimumScaleFactor = 0.7;
    }
    const tr = yaz(ortaSira(metinEni(gun.tarih, 12.5, bugun)), gun.tarih, 12.5, bugun, bugun ? KOYU : GRI); tr.lineLimit = 1;
    s.addSpacer();
  });

  // satır yükseklikleri: her satıra en az içeriği kadar yer, artan yer eşit paylaşılır (resimdeki tablo gibi)
  const satirlar = veri.satirlar;
  // A cross lab repeated over several hours (A does one lab while B does the other, then they swap):
  // the first half of the run shows only the first lab's topic, the second half only the second lab's,
  // so each topic gets room instead of both being cut short in every cell.
  const caprazAnahtar = k => (k.parca || []).length === 2 && k.parca.every(p => p.yarim)
    ? k.parca.map(p => ((p.yazi || []).find(y => y.tur === "t") || {}).metin || "").map(m => m.replace(/-Grup [A-Z]$/, "")).join("|") : null;
  for (let gun = 0; gun < 5; gun++) {
    const gunun = veri.kartlar.filter(k => k.gun === gun).sort((a, b) => a.satir - b.satir);
    for (let i = 0; i < gunun.length;) {
      const anahtar = caprazAnahtar(gunun[i]);
      let j = i + 1;
      while (anahtar && j < gunun.length && caprazAnahtar(gunun[j]) === anahtar && gunun[j].satir === gunun[j - 1].satir + gunun[j - 1].boy) j++;
      const n = j - i;
      if (n >= 2) for (let m = 0; m < n; m++) {
        const sakla = m < n / 2 ? 1 : 0;   // the half whose topic and teacher are left out
        const p = gunun[i + m].parca[sakla];
        p.yazi = (p.yazi || []).filter(y => y.tur === "t");
      }
      i = j;
    }
  }
  for (const k of veri.kartlar) for (const p of k.parca || []) for (const y of p.yazi || []) if (y.tur === "t") {
    y.metin = kisalt(y.metin);
    // "Anatomi LAB-Grup A" too wide for one line: the group goes on its own line ("Anatomi LAB" / "Grup A"), so it is never cut off
    const m = y.metin.match(/^(.*\S)-(Grup [A-Z])$/);
    if (m && metinEni(y.metin, OLCU.t.boy, true) * 1.1 > gunW - 2 * OLCU.icYatay) y.metin = m[1] + "\n" + m[2];
  }
  const kart = {};
  for (const k of veri.kartlar) kart[`${k.satir},${k.gun}`] = k;
  const ortu = {};   // rows covered by a taller card
  for (const k of veri.kartlar) for (let r = k.satir + 1; r < k.satir + k.boy; r++) ortu[`${r},${k.gun}`] = true;
  const kesilen = r => veri.kartlar.some(k => k.satir < r && r < k.satir + k.boy);
  const ihtiyac = satirlar.map((s, r) => {
    if (s.ara !== undefined) return OLCU.ara;
    let h = 34;
    for (let c = 0; c < 5; c++) {
      const k = kart[`${r},${c}`];
      if (!k || k.boy > 1) continue;
      const parcalar = k.parca || [];
      const toplam = parcalar.reduce((a, p) => a + parcaYuksekligi(p, gunW), 0) + (parcalar.some(p => p.yarim) ? 2 * (parcalar.length - 1) : 0);
      h = Math.max(h, toplam);
    }
    return h;
  });
  const govde = H - OLCU.ust - OLCU.ustBosluk - OLCU.gunBaslik - g * satirlar.length;
  const derslik = satirlar.map(s => s.ara === undefined);   // break rows keep their height
  // a crowded week: rows shrink in proportion to what they need; cards then show fewer lines, never smaller text
  const sabit = ihtiyac.reduce((a, h, r) => a + (derslik[r] ? 0 : h), 0);
  const esnek = ihtiyac.reduce((a, h, r) => a + (derslik[r] ? h : 0), 0);
  const kalan = govde - sabit;
  const yuk = ihtiyac.map((h, r) => {
    if (!derslik[r]) return h;
    if (esnek >= kalan) return h * kalan / esnek;
    const n = derslik.filter(Boolean).length;
    return h + (kalan - esnek) / n;
  });
  ciz.son = { govde, ihtiyac, yuk };   // for checking the layout off the phone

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
    const boylar = parcaBoylari(parcalar, gunW, h);
    parcalar.forEach((p, i) => {
      if (i > 0 && yarim) s.addSpacer(pt(2));
      const ph = boylar[i];
      const ps = kutu(s, gunW, ph);
      ps.layoutVertically(); ps.centerAlignContent();
      if (p.renk && p.renk.toUpperCase() !== "#FFFFFF" || p.yarim) ps.backgroundColor = renk(p.renk);
      // centred by equal top/bottom padding, not by flexible spacers: on the phone a flexible spacer takes an equal
      // share of the height, which left the text room for one line only ("Anatomi LAB…")
      const satir = satirDagit(p, gunW, ph);
      const dolu = (p.yazi || []).reduce((a, y, j) => a + (satir[j] ? Math.min(satir[j], satirGerek(y, gunW - 2 * OLCU.icYatay)) * satirBoyu(y) : 0), 0)
        + OLCU.bosluk * Math.max(0, satir.filter(Boolean).length - 1);
      const dikey = Math.max(OLCU.icDikey / 2, (ph - dolu) / 2 - 1);
      ps.setPadding(pt(dikey), pt(OLCU.icYatay), pt(dikey), pt(OLCU.icYatay));
      let ilk = true;
      (p.yazi || []).forEach((y, j) => {
        if (!satir[j]) return;   // no room: this line is left out
        if (!ilk) ps.addSpacer(pt(OLCU.bosluk));
        ilk = false;
        const st = OLCU[y.tur] || OLCU.p;
        // "LAB-Grup B" stays on one line (never a lone "B")
        // the phone lines texts up on the left of the card, so each line sits in a row pushed right by half the
        // room it leaves (a text that wraps fills the width and centres itself)
        const ic = gunW - 2 * OLCU.icYatay;
        const en = Math.max(...(y.metin || "").split("\n").map(l => metinEni(l, st.boy, y.tur !== "p" && y.tur !== "w")));
        // 10% margin: a line that only just fits gets no gap, else the gap would push its last word onto a new line
        const sol = Math.max(0, (ic - en * 1.1) / 2);
        const sira = ps.addStack(); sira.layoutHorizontally();
        if (sol > 0.5) sira.addSpacer(pt(sol));
        const t = yaz(sira, (y.metin || "").replace(/-Grup ([A-Z])$/, "\u2011Grup\u00a0$1"), st.boy, y.tur === "big" ? 2 : y.tur === "t" ? 1 : 0, y.renk || KOYU);
        t.centerAlignText();
        if (y.tur === "w") t.textOpacity = 0.68;
        // a centred text is meant to keep its own lines: pin the count so a slightly wider phone font
        // shrinks it a little (minimumScaleFactor) instead of wrapping a word and shifting it right
        const parcaSayisi = (y.metin || "").split("\n").length;
        t.lineLimit = sol > 0.5 ? Math.min(satir[j], parcaSayisi) : satir[j];
        t.minimumScaleFactor = y.tur === "big" ? 0.25 : 0.9;
      });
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

// --- ölçüler (CSS px: 1000 px = widget genişliği) ---
// Lesson text has one size everywhere, large enough to read; when a card has less room than its text needs,
// lines are dropped (instructor first, then the end of the topic) instead of the text getting smaller.
const OLCU = {
  kenar: 14, ust: 40, ustBosluk: 8, gunBaslik: 40, aralik: 4, ara: 28, saatPay: 0.075,
  t: { boy: 16.5, satir: 1.22, enCok: 3 }, p: { boy: 15, satir: 1.22, enCok: 3 },
  w: { boy: 13.5, satir: 1.22, enCok: 2 }, big: { boy: 46, satir: 1.1, enCok: 1 },
  bosluk: 2, icDikey: 4, icYatay: 5,
};
const SIRA = { t: 0, big: 0, p: 1, w: 2 };   // which lines get room first

// approximate width of text in em (San Francisco proportions): narrow, wide, capital and ordinary letters
function harfEni(c) {
  if (" .,:;'!|/-()".includes(c)) return 0.3;
  if ("iılIjtfrİ".includes(c)) return 0.3;
  if ("mwMW".includes(c)) return 0.86;
  if (c >= "A" && c <= "Z" || "ÇĞÖŞÜ".includes(c)) return 0.68;
  if (c >= "0" && c <= "9") return 0.58;
  return 0.54;
}
const metinEni = (s, boy, kalin) => [...s].reduce((a, c) => a + harfEni(c), 0) * boy * (kalin ? 1.05 : 1) * 1.06;   // 1.06: on the iPhone "Tıbbi Mikrobiyoloji" fits one line, "Anatomi LAB-Grup A" needs two

// lines a text needs when wrapped word by word into the given width (CSS px)
function satirGerek(y, genislik) {
  const o = OLCU[y.tur] || OLCU.p;
  if (y.tur === "big") return 1;
  const kalin = y.tur === "t";
  const bosluk = metinEni(" ", o.boy, kalin);
  let toplam = 0;
  for (const parca of (y.metin || "").split("\n")) {   // a written line break starts a new line
    let satir = 1, dolu = 0;
    for (const k of parca.split(" ")) {
      const n = metinEni(k, o.boy, kalin);
      if (dolu && dolu + bosluk + n > genislik) { satir++; dolu = n; } else dolu += (dolu ? bosluk : 0) + n;
      while (dolu > genislik) { satir++; dolu -= genislik; }
    }
    toplam += satir;
  }
  return Math.min(toplam, o.enCok);
}const satirBoyu = y => { const o = OLCU[y.tur] || OLCU.p; return o.boy * o.satir; };
function parcaYuksekligi(p, genislik) {
  const ic = genislik - 2 * OLCU.icYatay;
  const yazilar = p.yazi || [];
  let h = 2 * OLCU.icDikey + 1.5 + OLCU.bosluk * Math.max(0, yazilar.length - 1);
  for (const y of yazilar) h += satirGerek(y, ic) * satirBoyu(y);
  return h;
}
// how many lines each text of a piece may use in height h: one line each by priority, then the rest
function satirDagit(p, genislik, h) {
  const ic = genislik - 2 * OLCU.icYatay;
  const yazilar = p.yazi || [];
  const gerek = yazilar.map(y => satirGerek(y, ic));
  const ver = yazilar.map(() => 0);
  let yer = h - 2 * OLCU.icDikey - 1.5;   // a little slack: when the phone runs out of room it cuts the title first
  const sira = yazilar.map((y, i) => i).sort((a, b) => (SIRA[yazilar[a].tur] || 1) - (SIRA[yazilar[b].tur] || 1) || a - b);
  for (const tur of [0, 1]) {
    for (const i of sira) {
      if (sira.some(j => j !== i && sira.indexOf(j) < sira.indexOf(i) && !ver[j])) break;   // the topic before the instructor: once one is left out, so is what follows
      const hepsi = tur === 1 || (SIRA[yazilar[i].tur] || 1) <= 1;   // the lesson name, then the topic, in full before the instructor
      while (ver[i] < gerek[i] && (hepsi || ver[i] === 0)) {
        const m = satirBoyu(yazilar[i]) + (ver[i] === 0 && sira.some(j => ver[j] > 0) ? OLCU.bosluk : 0);
        if (m > yer + 0.5) break;
        yer -= m; ver[i]++;
        if (!hepsi) break;
      }
    }
  }
  // room left over: let texts run one line longer than estimated (the phone's font can be wider than the estimate)
  for (const i of sira) {
    if (!ver[i] || yazilar[i].tur === "big") continue;
    const enCok = (OLCU[yazilar[i].tur] || OLCU.p).enCok;
    while (ver[i] < enCok && satirBoyu(yazilar[i]) <= yer + 0.5) { yer -= satirBoyu(yazilar[i]); ver[i]++; }
  }
  return ver;
}
// heights of a card's pieces: each gets what its text needs, what is left goes to the non-band pieces
function parcaBoylari(parcalar, gen, h) {
  const cizgi = parcalar.some(p => p.yarim) ? 2 * (parcalar.length - 1) : 0;
  const ist = parcalar.map(p => parcaYuksekligi(p, gen));
  const top = ist.reduce((a, b) => a + b, 0), yer = h - cizgi;
  if (top >= yer) {
    // short of room: every piece first keeps room for its lesson name (so "Grup A" never goes), the rest is shared by need
    const ic = gen - 2 * OLCU.icYatay;
    const taban = parcalar.map((p, i) => Math.min(ist[i], 2 * OLCU.icDikey + 1.5 + (p.yazi || []).filter(y => SIRA[y.tur] === 0).reduce((a, y) => a + satirGerek(y, ic) * satirBoyu(y), 0)));
    const tabanTop = taban.reduce((a, b) => a + b, 0);
    if (tabanTop >= yer) return taban.map(v => v * yer / tabanTop);
    const fazla = top - tabanTop;
    return taban.map((v, i) => v + (fazla ? (ist[i] - v) * (yer - tabanTop) / fazla : 0));
  }
  const esnek = parcalar.filter(p => !p.bant).length || parcalar.length;
  return ist.map((v, i) => v + (parcalar[i].bant && esnek < parcalar.length ? 0 : (yer - top) / esnek));
}
// Long lab names, shortened in the widget only (the web page shows them in full)
function kisalt(s) {
  return (s || "")
    .replace(/^Histoloji ve Embriyoloji LAB/, "Histoloji LAB")
    .replace(/^Tıbbi Mikrobiyoloji LAB/, "Mikrobiyoloji LAB")
    .replace(/^Tıbbi Biyokimya LAB/, "Biyokimya LAB");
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
  // when the widget was last drawn (Turkey time): shows at a glance whether the phone has redrawn it
  const simdi = new Date(Date.now() + 3 * 3600e3);
  const saat = String(simdi.getUTCHours()).padStart(2, "0") + ":" + String(simdi.getUTCMinutes()).padStart(2, "0");
  const ar = yaz(sag, veri.aralik + " · " + saat, 14, false, GRI); ar.rightAlignText(); ar.lineLimit = 1;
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
    // the phone lines these up on the left: each sits in a row pushed right by half the room it leaves
    const ortaSira = en => { const r = s.addStack(); r.layoutHorizontally(); const sol = (gunW - en) / 2; if (sol > 0.5) r.addSpacer(pt(sol)); return r; };
    if (bugun) {
      const pill = ortaSira(metinEni(gun.ad, 16, true) + 28).addStack();
      pill.backgroundColor = renk(KOYU); pill.cornerRadius = pt(12);
      pill.setPadding(pt(3), pt(14), pt(4), pt(14));
      yaz(pill, gun.ad, 16, true, "#FFFFFF").lineLimit = 1;
    } else {
      const t = yaz(ortaSira(metinEni(gun.ad, 16, true)), gun.ad, 16, true); t.lineLimit = 1; t.minimumScaleFactor = 0.7;
    }
    const tr = yaz(ortaSira(metinEni(gun.tarih, 12.5, bugun)), gun.tarih, 12.5, bugun, bugun ? KOYU : GRI); tr.lineLimit = 1;
    s.addSpacer();
  });

  // satır yükseklikleri: her satıra en az içeriği kadar yer, artan yer eşit paylaşılır (resimdeki tablo gibi)
  const satirlar = veri.satirlar;
  // A cross lab repeated over several hours (A does one lab while B does the other, then they swap):
  // the first half of the run shows only the first lab's topic, the second half only the second lab's,
  // so each topic gets room instead of both being cut short in every cell.
  const caprazAnahtar = k => (k.parca || []).length === 2 && k.parca.every(p => p.yarim)
    ? k.parca.map(p => ((p.yazi || []).find(y => y.tur === "t") || {}).metin || "").map(m => m.replace(/-Grup [A-Z]$/, "")).join("|") : null;
  for (let gun = 0; gun < 5; gun++) {
    const gunun = veri.kartlar.filter(k => k.gun === gun).sort((a, b) => a.satir - b.satir);
    for (let i = 0; i < gunun.length;) {
      const anahtar = caprazAnahtar(gunun[i]);
      let j = i + 1;
      while (anahtar && j < gunun.length && caprazAnahtar(gunun[j]) === anahtar && gunun[j].satir === gunun[j - 1].satir + gunun[j - 1].boy) j++;
      const n = j - i;
      if (n >= 2) for (let m = 0; m < n; m++) {
        const sakla = m < n / 2 ? 1 : 0;   // the half whose topic and teacher are left out
        const p = gunun[i + m].parca[sakla];
        p.yazi = (p.yazi || []).filter(y => y.tur === "t");
      }
      i = j;
    }
  }
  for (const k of veri.kartlar) for (const p of k.parca || []) for (const y of p.yazi || []) if (y.tur === "t") {
    y.metin = kisalt(y.metin);
    // "Anatomi LAB-Grup A" too wide for one line: the group goes on its own line ("Anatomi LAB" / "Grup A"), so it is never cut off
    const m = y.metin.match(/^(.*\S)-(Grup [A-Z])$/);
    if (m && metinEni(y.metin, OLCU.t.boy, true) * 1.1 > gunW - 2 * OLCU.icYatay) y.metin = m[1] + "\n" + m[2];
  }
  const kart = {};
  for (const k of veri.kartlar) kart[`${k.satir},${k.gun}`] = k;
  const ortu = {};   // rows covered by a taller card
  for (const k of veri.kartlar) for (let r = k.satir + 1; r < k.satir + k.boy; r++) ortu[`${r},${k.gun}`] = true;
  const kesilen = r => veri.kartlar.some(k => k.satir < r && r < k.satir + k.boy);
  const ihtiyac = satirlar.map((s, r) => {
    if (s.ara !== undefined) return OLCU.ara;
    let h = 34;
    for (let c = 0; c < 5; c++) {
      const k = kart[`${r},${c}`];
      if (!k || k.boy > 1) continue;
      const parcalar = k.parca || [];
      const toplam = parcalar.reduce((a, p) => a + parcaYuksekligi(p, gunW), 0) + (parcalar.some(p => p.yarim) ? 2 * (parcalar.length - 1) : 0);
      h = Math.max(h, toplam);
    }
    return h;
  });
  const govde = H - OLCU.ust - OLCU.ustBosluk - OLCU.gunBaslik - g * satirlar.length;
  const derslik = satirlar.map(s => s.ara === undefined);   // break rows keep their height
  // a crowded week: rows shrink in proportion to what they need; cards then show fewer lines, never smaller text
  const sabit = ihtiyac.reduce((a, h, r) => a + (derslik[r] ? 0 : h), 0);
  const esnek = ihtiyac.reduce((a, h, r) => a + (derslik[r] ? h : 0), 0);
  const kalan = govde - sabit;
  const yuk = ihtiyac.map((h, r) => {
    if (!derslik[r]) return h;
    if (esnek >= kalan) return h * kalan / esnek;
    const n = derslik.filter(Boolean).length;
    return h + (kalan - esnek) / n;
  });
  ciz.son = { govde, ihtiyac, yuk };   // for checking the layout off the phone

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
    const boylar = parcaBoylari(parcalar, gunW, h);
    parcalar.forEach((p, i) => {
      if (i > 0 && yarim) s.addSpacer(pt(2));
      const ph = boylar[i];
      const ps = kutu(s, gunW, ph);
      ps.layoutVertically(); ps.centerAlignContent();
      if (p.renk && p.renk.toUpperCase() !== "#FFFFFF" || p.yarim) ps.backgroundColor = renk(p.renk);
      // centred by equal top/bottom padding, not by flexible spacers: on the phone a flexible spacer takes an equal
      // share of the height, which left the text room for one line only ("Anatomi LAB…")
      const satir = satirDagit(p, gunW, ph);
      const dolu = (p.yazi || []).reduce((a, y, j) => a + (satir[j] ? Math.min(satir[j], satirGerek(y, gunW - 2 * OLCU.icYatay)) * satirBoyu(y) : 0), 0)
        + OLCU.bosluk * Math.max(0, satir.filter(Boolean).length - 1);
      const dikey = Math.max(OLCU.icDikey / 2, (ph - dolu) / 2 - 1);
      ps.setPadding(pt(dikey), pt(OLCU.icYatay), pt(dikey), pt(OLCU.icYatay));
      let ilk = true;
      (p.yazi || []).forEach((y, j) => {
        if (!satir[j]) return;   // no room: this line is left out
        if (!ilk) ps.addSpacer(pt(OLCU.bosluk));
        ilk = false;
        const st = OLCU[y.tur] || OLCU.p;
        // "LAB-Grup B" stays on one line (never a lone "B")
        // the phone lines texts up on the left of the card, so each line sits in a row pushed right by half the
        // room it leaves (a text that wraps fills the width and centres itself)
        const ic = gunW - 2 * OLCU.icYatay;
        const en = Math.max(...(y.metin || "").split("\n").map(l => metinEni(l, st.boy, y.tur !== "p" && y.tur !== "w")));
        const sol = en < ic ? (ic - en) / 2 : 0;
        const sira = ps.addStack(); sira.layoutHorizontally();
        if (sol > 0.5) sira.addSpacer(pt(sol));
        const t = yaz(sira, (y.metin || "").replace(/-Grup ([A-Z])$/, "\u2011Grup\u00a0$1"), st.boy, y.tur === "big" ? 2 : y.tur === "t" ? 1 : 0, y.renk || KOYU);
        t.centerAlignText();
        if (y.tur === "w") t.textOpacity = 0.68;
        t.lineLimit = satir[j];
        t.minimumScaleFactor = y.tur === "big" ? 0.25 : 0.9;
      });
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
