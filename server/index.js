import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db, AVATAR_DIR, YUKLEME_DIR, kisaId, ORTAM_ANAHTARLARI } from './db.js';
import { profilCek, hostIzinli } from './instagram.js';
import { gorselUret, anahtarVarMi, ORTAMLAR } from './gemini.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC_DIR = path.join(ROOT, 'public');
const PORT = Number(process.env.PORT) || 3000;

// .env varsa oku (Node 20.12+ yerleşik) — GEMINI_API_KEY buradan gelir.
try {
  process.loadEnvFile(path.join(ROOT, '.env'));
} catch {
  /* .env yoksa sorun değil */
}

const app = express();

// Görsel yüklemeleri base64 olarak geldiği için o uçta daha geniş bir sınır gerekiyor.
const kucukJson = express.json({ limit: '64kb' });
const buyukJson = express.json({ limit: '24mb' });
app.use((istek, cevap, sonraki) =>
  istek.path.endsWith('/gorsel') ? buyukJson(istek, cevap, sonraki) : kucukJson(istek, cevap, sonraki),
);

app.use(express.static(PUBLIC_DIR, { index: false, extensions: ['html'] }));
app.use('/avatars', express.static(AVATAR_DIR, { maxAge: '1h' }));
app.use('/yuklenen', express.static(YUKLEME_DIR, { maxAge: '1h' }));

/* ─────────────────────────── yardımcılar ─────────────────────────── */

const metin = (deger, enFazla = 200) =>
  typeof deger === 'string' ? deger.trim().slice(0, enFazla) : '';

/** Instagram uç noktasını üst üste dövmemek için IP başına basit gecikme. */
const sonIstek = new Map();
function yavaslat(saniye) {
  return (istek, cevap, sonraki) => {
    const anahtar = istek.ip;
    const simdi = Date.now();
    const oncekiZaman = sonIstek.get(anahtar) || 0;
    if (simdi - oncekiZaman < saniye * 1000) {
      return cevap.status(429).json({ hata: 'Biraz yavaş 🙂 Birkaç saniye sonra tekrar dene.' });
    }
    sonIstek.set(anahtar, simdi);
    if (sonIstek.size > 500) sonIstek.clear();
    return sonraki();
  };
}

/** Avatarı diske indirir; başarısız olursa null döner (o zaman proxy kullanılır). */
async function avatariKaydet(dosyaAdi, kaynakUrl) {
  if (!hostIzinli(kaynakUrl)) return null;
  try {
    const cevap = await fetch(kaynakUrl, {
      signal: AbortSignal.timeout(10000),
      headers: { 'user-agent': 'Mozilla/5.0', accept: 'image/*' },
    });
    if (!cevap.ok) throw new Error(String(cevap.status));

    const tur = cevap.headers.get('content-type') || '';
    if (!tur.startsWith('image/')) throw new Error(`beklenmeyen içerik: ${tur}`);

    const uzanti = tur.includes('png') ? 'png' : tur.includes('webp') ? 'webp' : 'jpg';
    const dosya = path.join(AVATAR_DIR, `${dosyaAdi}.${uzanti}`);
    fs.writeFileSync(dosya, Buffer.from(await cevap.arrayBuffer()));
    return `/avatars/${dosyaAdi}.${uzanti}`;
  } catch (hata) {
    console.warn(`[avatar] ${dosyaAdi} indirilemedi:`, hata.message);
    return null;
  }
}

/** Davet ekranına yalnızca gereken alanlar gider. */
function herkeseAcikGorunum(davet) {
  return {
    id: davet.id,
    hedef: davet.hedef,
    gonderen: davet.gonderen,
    // Davet ekranı yalnızca yolları kullanıyor; rol ayrımı panelde kalıyor.
    galeri: davet.galeri.map((g) => g.yol),
    // Ortam başına yalnızca durum + görsel; istem ve hata metni panelde kalıyor.
    yapayZeka: {
      ortamlar: Object.fromEntries(
        Object.entries(davet.yapayZeka.ortamlar).map(([anahtar, o]) => [
          anahtar,
          { durum: o.durum, gorsel: o.gorsel },
        ]),
      ),
    },
    durum: davet.durum,
    cevap: davet.cevap,
  };
}

/** Bir davetin diskteki tüm görsellerini siler. */
function dosyalariTemizle(id) {
  try {
    fs.rmSync(path.join(YUKLEME_DIR, id), { recursive: true, force: true });
  } catch { /* yoksa boş ver */ }
  for (const uzanti of ['jpg', 'png', 'webp']) {
    for (const ad of [id, `${id}-ben`]) {
      try {
        fs.rmSync(path.join(AVATAR_DIR, `${ad}.${uzanti}`), { force: true });
      } catch { /* yoksa boş ver */ }
    }
  }
}

/* ───────────────────────── genel durum ───────────────────────── */

app.get('/api/durum', (_istek, cevap) => {
  cevap.json({
    yapayZeka: anahtarVarMi(),
    model: process.env.GEMINI_MODEL || 'gemini-2.5-flash-image',
    ortamlar: Object.keys(ORTAMLAR),
  });
});

/* ───────────────────────── Instagram ───────────────────────── */

app.post('/api/instagram/lookup', yavaslat(2), async (istek, cevap) => {
  try {
    const profil = await profilCek(istek.body?.profil ?? istek.body?.kullaniciAdi ?? '');
    cevap.json({
      ...profil,
      onizlemeAvatar: `/api/avatar?src=${encodeURIComponent(profil.avatar)}`,
    });
  } catch (hata) {
    cevap.status(hata.durum || 502).json({ hata: hata.message || 'Profil çekilemedi.' });
  }
});

/** Instagram CDN'i doğrudan hotlink'e izin vermediği için görselleri biz aktarıyoruz. */
app.get('/api/avatar', async (istek, cevap) => {
  const kaynak = String(istek.query.src || '');
  if (!hostIzinli(kaynak)) return cevap.status(400).send('İzin verilmeyen kaynak.');

  try {
    const cdn = await fetch(kaynak, {
      signal: AbortSignal.timeout(10000),
      headers: { 'user-agent': 'Mozilla/5.0', accept: 'image/*' },
    });
    if (!cdn.ok) return cevap.status(502).send('Görsel alınamadı.');

    cevap.set('content-type', cdn.headers.get('content-type') || 'image/jpeg');
    cevap.set('cache-control', 'public, max-age=3600');
    cevap.send(Buffer.from(await cdn.arrayBuffer()));
  } catch {
    cevap.status(504).send('Görsel zaman aşımına uğradı.');
  }
});

/* ───────────────────────── Davetler (admin) ───────────────────────── */

app.get('/api/invites', (_istek, cevap) => {
  cevap.json(db.tumDavetler());
});

app.post('/api/invites', async (istek, cevap) => {
  const govde = istek.body || {};
  const kullaniciAdi = metin(govde.kullaniciAdi, 30).replace(/^@/, '');

  if (!kullaniciAdi && !metin(govde.adSoyad, 80)) {
    return cevap.status(400).json({ hata: 'En azından bir kullanıcı adı veya isim gerekli.' });
  }

  const davet = db.davetOlustur({
    gonderen: {
      ad: metin(govde.gonderenAdi, 60),
      kullaniciAdi: metin(govde.gonderenKullaniciAdi, 30).replace(/^@/, ''),
      avatar: metin(govde.gonderenAvatar, 600),
      profilUrl: metin(govde.gonderenProfilUrl, 300),
      kaynak: metin(govde.gonderenKaynak, 40) || 'manuel',
    },
    hedef: {
      kullaniciAdi,
      adSoyad: metin(govde.adSoyad, 80) || kullaniciAdi,
      avatar: metin(govde.avatar, 600),
      profilUrl: metin(govde.profilUrl, 300),
      kaynak: metin(govde.kaynak, 40) || 'manuel',
    },
  });

  // İki tarafın avatarını da yerele indir ki link ömrü CDN'e bağlı kalmasın.
  await Promise.all([
    (async () => {
      if (!davet.hedef.avatar) return;
      const yol = await avatariKaydet(davet.id, davet.hedef.avatar);
      if (yol) db.davetGuncelle(davet.id, (d) => (d.hedef.avatar = yol));
    })(),
    (async () => {
      if (!davet.gonderen.avatar) return;
      const yol = await avatariKaydet(`${davet.id}-ben`, davet.gonderen.avatar);
      if (yol) db.davetGuncelle(davet.id, (d) => (d.gonderen.avatar = yol));
    })(),
  ]);

  cevap.status(201).json(db.davetBul(davet.id));
});

app.get('/api/invites/:id', (istek, cevap) => {
  const davet = db.davetBul(istek.params.id);
  if (!davet) return cevap.status(404).json({ hata: 'Davet bulunamadı.' });
  cevap.json(davet);
});

app.delete('/api/invites/:id', (istek, cevap) => {
  const id = istek.params.id;
  if (!db.davetSil(id)) return cevap.status(404).json({ hata: 'Davet bulunamadı.' });
  dosyalariTemizle(id);
  cevap.status(204).end();
});

/* ───────────────────────── Görsel yükleme ───────────────────────── */

const EN_FAZLA_GORSEL = 12;
const EN_BUYUK_BOYUT = 6 * 1024 * 1024;
const GORSEL_TURLERI = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

app.post('/api/invites/:id/gorsel', (istek, cevap) => {
  const davet = db.davetBul(istek.params.id);
  if (!davet) return cevap.status(404).json({ hata: 'Davet bulunamadı.' });

  const dosyalar = Array.isArray(istek.body?.dosyalar) ? istek.body.dosyalar : [];
  if (!dosyalar.length) return cevap.status(400).json({ hata: 'Hiç görsel gelmedi.' });

  const rol = istek.body?.rol === 'referans' ? 'referans' : 'arkaplan';

  const yer = EN_FAZLA_GORSEL - davet.galeri.length;
  if (yer <= 0) {
    return cevap.status(400).json({ hata: `En fazla ${EN_FAZLA_GORSEL} görsel yükleyebilirsin.` });
  }

  const klasor = path.join(YUKLEME_DIR, davet.id);
  fs.mkdirSync(klasor, { recursive: true });

  const eklenen = [];
  for (const ham of dosyalar.slice(0, yer)) {
    const eslesme = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(ham || ''));
    if (!eslesme) continue;

    const uzanti = GORSEL_TURLERI[eslesme[1]];
    const veri = Buffer.from(eslesme[2], 'base64');
    if (!veri.length || veri.length > EN_BUYUK_BOYUT) continue;

    const ad = `${kisaId(6)}.${uzanti}`;
    fs.writeFileSync(path.join(klasor, ad), veri);
    eklenen.push({ yol: `/yuklenen/${davet.id}/${ad}`, rol });
  }

  if (!eklenen.length) {
    return cevap.status(400).json({ hata: 'Görseller okunamadı (JPG/PNG/WebP, en fazla 6 MB).' });
  }

  db.davetGuncelle(davet.id, (d) => d.galeri.push(...eklenen));
  cevap.status(201).json({ eklenen, galeri: db.davetBul(davet.id).galeri });
});

app.delete('/api/invites/:id/gorsel', (istek, cevap) => {
  const davet = db.davetBul(istek.params.id);
  if (!davet) return cevap.status(404).json({ hata: 'Davet bulunamadı.' });

  const yol = metin(istek.query.yol, 200);
  if (!davet.galeri.some((g) => g.yol === yol)) {
    return cevap.status(404).json({ hata: 'Görsel bulunamadı.' });
  }

  const dosyaAdi = path.basename(yol);
  try {
    fs.rmSync(path.join(YUKLEME_DIR, davet.id, dosyaAdi), { force: true });
  } catch { /* zaten yoksa boş ver */ }

  db.davetGuncelle(davet.id, (d) => (d.galeri = d.galeri.filter((g) => g.yol !== yol)));
  cevap.json({ galeri: db.davetBul(davet.id).galeri });
});

/** Bir görselin rolünü değiştirir: yüz referansı ↔ arka plan. */
app.post('/api/invites/:id/gorsel-rol', (istek, cevap) => {
  const davet = db.davetBul(istek.params.id);
  if (!davet) return cevap.status(404).json({ hata: 'Davet bulunamadı.' });

  const yol = metin(istek.body?.yol, 200);
  const rol = istek.body?.rol === 'referans' ? 'referans' : 'arkaplan';
  const kayit = davet.galeri.find((g) => g.yol === yol);
  if (!kayit) return cevap.status(404).json({ hata: 'Görsel bulunamadı.' });

  if (rol === 'referans' && davet.galeri.filter((g) => g.rol === 'referans').length >= 2 && kayit.rol !== 'referans') {
    return cevap.status(400).json({
      hata: 'En fazla iki yüz referansı olabilir. Önce birini arka plana çevir.',
    });
  }

  db.davetGuncelle(davet.id, () => (kayit.rol = rol));
  cevap.json({ galeri: db.davetBul(davet.id).galeri });
});

/* ───────────────────────── Yapay zekâ görseli ───────────────────────── */

/**
 * İki kişinin yüz referansını seçer.
 *
 * Sıra: panelde "referans" işaretlenen görseller → Instagram avatarları → kalan görseller.
 * Instagram hız sınırına takıldığında avatar yalnızca og:image'den gelen 100x100'lük küçük
 * kare oluyor ve yüz referansı olarak zayıf kalıyor; bu yüzden elle işaretlenen fotoğraflar
 * her zaman önce gelir.
 */
function referanslariSec(davet) {
  const secilen = [];
  const ekle = (yol) => {
    if (yol?.startsWith('/') && !secilen.includes(yol) && secilen.length < 2) secilen.push(yol);
  };

  davet.galeri.filter((g) => g.rol === 'referans').forEach((g) => ekle(g.yol));
  ekle(davet.hedef.avatar);
  ekle(davet.gonderen.avatar);
  davet.galeri.forEach((g) => ekle(g.yol));

  return secilen;
}

/**
 * Tek bir ortam için üretimi arka planda başlatır ve biten işin sözünü döner.
 * Zaten üretiliyorsa hiçbir şey yapmaz.
 */
function uretimiBaslat(davet, aktivite, referanslar) {
  const kayit = davet.yapayZeka.ortamlar[aktivite];
  if (!kayit || kayit.durum === 'uretiliyor') return Promise.resolve(false);

  db.davetGuncelle(davet.id, (d) => {
    d.yapayZeka.ortamlar[aktivite].durum = 'uretiliyor';
    d.yapayZeka.ortamlar[aktivite].hata = null;
  });

  // Üretim 30–90 sn sürebiliyor; isteği bekletmeden arka planda çalıştır.
  return gorselUret({
    referanslar,
    aktivite,
    hedefDosya: path.join(YUKLEME_DIR, davet.id, `ai-${aktivite}-${kisaId(5)}`),
  })
    .then(({ yol, istem }) => {
      db.davetGuncelle(davet.id, (d) => {
        const o = d.yapayZeka.ortamlar[aktivite];
        o.durum = 'hazir';
        o.gorsel = `/yuklenen/${davet.id}/${path.basename(yol)}`;
        o.istem = istem;
        o.tarih = new Date().toISOString();
        o.hata = null;
      });
      db.olayEkle(davet.id, 'ai-gorsel', { aktivite });
    })
    .catch((hata) => {
      console.warn(`[gemini] ${davet.id}/${aktivite}:`, hata.message);
      db.davetGuncelle(davet.id, (d) => {
        d.yapayZeka.ortamlar[aktivite].durum = 'hata';
        d.yapayZeka.ortamlar[aktivite].hata = hata.message;
      });
    })
    .then(() => true);
}

/** Ortak ön kontroller: anahtar var mı, iki referans var mı. */
function uretimeHazirMi(davet, cevap) {
  if (!anahtarVarMi()) {
    cevap.status(501).json({ hata: 'GEMINI_API_KEY tanımlı değil. .env dosyasına ekle.' });
    return null;
  }
  const referanslar = referanslariSec(davet);
  if (referanslar.length < 2) {
    cevap.status(400).json({
      hata: 'İki yüz referansı gerekiyor: panelden iki portre yükle ya da her iki tarafın Instagram profilini getir.',
    });
    return null;
  }
  return referanslar;
}

app.post('/api/invites/:id/ai-gorsel', (istek, cevap) => {
  const davet = db.davetBul(istek.params.id);
  if (!davet) return cevap.status(404).json({ hata: 'Davet bulunamadı.' });

  const aktivite = metin(istek.body?.aktivite, 30) || davet.cevap.aktivite || 'kahve';
  if (!ORTAM_ANAHTARLARI.includes(aktivite)) {
    return cevap.status(400).json({ hata: 'Bilinmeyen ortam.' });
  }

  const referanslar = uretimeHazirMi(davet, cevap);
  if (!referanslar) return;

  uretimiBaslat(davet, aktivite, referanslar);
  cevap.status(202).json({ durum: 'uretiliyor', aktivite });
});

/** Beş ortamın hepsini sırayla üretir — kız hangisini seçerse seçsin kare hazır olsun. */
app.post('/api/invites/:id/ai-gorsel-hepsi', async (istek, cevap) => {
  const davet = db.davetBul(istek.params.id);
  if (!davet) return cevap.status(404).json({ hata: 'Davet bulunamadı.' });

  const referanslar = uretimeHazirMi(davet, cevap);
  if (!referanslar) return;

  // Eksik olanları belirle; hazır olanları tekrar üretip para harcama.
  const eksikler = ORTAM_ANAHTARLARI.filter(
    (a) => davet.yapayZeka.ortamlar[a].durum !== 'hazir' && davet.yapayZeka.ortamlar[a].durum !== 'uretiliyor',
  );
  cevap.status(202).json({ durum: 'uretiliyor', kuyruk: eksikler });

  // Hız sınırına takılmamak için teker teker: biri bitmeden diğeri başlamasın.
  for (const aktivite of eksikler) {
    await uretimiBaslat(db.davetBul(davet.id), aktivite, referanslar);
    await new Promise((coz) => setTimeout(coz, 1500));
  }
});

/* ───────────────────────── Davet ekranı (client) ───────────────────────── */

app.get('/api/invites/:id/public', (istek, cevap) => {
  const davet = db.davetBul(istek.params.id);
  if (!davet) return cevap.status(404).json({ hata: 'Davet bulunamadı.' });
  cevap.json(herkeseAcikGorunum(davet));
});

const GECERLI_OLAYLAR = new Set([
  'goruldu',
  'kacis',
  'kabul',
  'tarih',
  'mekan',
  'aktivite',
  'tamamlandi',
]);

app.post('/api/invites/:id/olay', (istek, cevap) => {
  const davet = db.davetBul(istek.params.id);
  if (!davet) return cevap.status(404).json({ hata: 'Davet bulunamadı.' });

  const tur = metin(istek.body?.tur, 20);
  if (!GECERLI_OLAYLAR.has(tur)) return cevap.status(400).json({ hata: 'Bilinmeyen olay türü.' });

  const detay = istek.body?.detay || {};

  db.davetGuncelle(davet.id, (d) => {
    switch (tur) {
      case 'goruldu':
        if (d.durum === 'bekliyor') d.durum = 'goruldu';
        break;
      case 'kacis':
        d.cevap.kacisSayisi = Math.max(d.cevap.kacisSayisi, Number(detay.sayi) || 0);
        break;
      case 'kabul':
        d.durum = 'kabul';
        d.cevap.kabulTarihi = new Date().toISOString();
        d.cevap.kacisSayisi = Math.max(d.cevap.kacisSayisi, Number(detay.kacisSayisi) || 0);
        break;
      case 'tarih':
        d.cevap.tarih = metin(detay.tarih, 10);
        d.cevap.saat = metin(detay.saat, 5);
        d.cevap.saatEtiket = metin(detay.saatEtiket, 60);
        break;
      case 'mekan':
        d.cevap.mekan = metin(detay.mekan, 80);
        break;
      case 'aktivite':
        d.cevap.aktivite = metin(detay.aktivite, 30);
        d.cevap.aktiviteEtiket = metin(detay.aktiviteEtiket, 60);
        d.cevap.not = metin(detay.not, 120);
        break;
      case 'tamamlandi':
        d.durum = 'tamamlandi';
        d.cevap.tamamlanmaTarihi = new Date().toISOString();
        break;
    }
  });

  db.olayEkle(davet.id, tur, detay);
  cevap.json(herkeseAcikGorunum(db.davetBul(davet.id)));
});

/* ───────────────────────── Sayfalar ───────────────────────── */

app.get('/', (_istek, cevap) => cevap.sendFile(path.join(PUBLIC_DIR, 'admin.html')));
app.get('/invite/:id', (_istek, cevap) => cevap.sendFile(path.join(PUBLIC_DIR, 'invite.html')));
app.get('/onizleme', (_istek, cevap) => cevap.sendFile(path.join(PUBLIC_DIR, 'invite.html')));

app.use((_istek, cevap) => cevap.status(404).sendFile(path.join(PUBLIC_DIR, '404.html')));

// Gövde çok büyükse express fırlatır; anlaşılır bir mesaja çevir.
app.use((hata, _istek, cevap, _sonraki) => {
  if (hata?.type === 'entity.too.large') {
    return cevap.status(413).json({ hata: 'Görseller çok büyük. Daha küçük dosyalar dene.' });
  }
  console.error('[sunucu]', hata);
  cevap.status(500).json({ hata: 'Beklenmeyen bir hata oldu.' });
});

app.listen(PORT, () => {
  console.log(`\n  💌  Buluşalım çalışıyor`);
  console.log(`      Admin paneli : http://localhost:${PORT}/`);
  console.log(`      Önizleme     : http://localhost:${PORT}/onizleme`);
  console.log(
    `      Yapay zekâ   : ${anahtarVarMi() ? `açık (${process.env.GEMINI_MODEL || 'gemini-2.5-flash-image'})` : 'kapalı — .env içine GEMINI_API_KEY ekle'}\n`,
  );
});
