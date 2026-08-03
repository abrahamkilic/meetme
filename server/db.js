/**
 * Basit, bağımlılıksız JSON veritabanı.
 * Tüm veri bellekte tutulur; her değişiklikte data/db.json'a atomik olarak yazılır.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DATA_DIR = path.join(ROOT, 'data');
export const AVATAR_DIR = path.join(DATA_DIR, 'avatars');
export const YUKLEME_DIR = path.join(DATA_DIR, 'yuklenen');
const DB_FILE = path.join(DATA_DIR, 'db.json');

const BOS_VERI = { invites: [] };

/** server/gemini.js'teki ORTAMLAR ile aynı anahtarlar (döngüsel import olmasın diye burada da yazılı). */
export const ORTAM_ANAHTARLARI = ['kahve', 'pizza', 'burger', 'yuruyus', 'sohbet'];

fs.mkdirSync(AVATAR_DIR, { recursive: true });
fs.mkdirSync(YUKLEME_DIR, { recursive: true });

/** Eski kayıtlarda olmayan alanları tamamlar (şema göçü). */
function duzelt(davet) {
  davet.gonderen = {
    ad: '',
    kullaniciAdi: '',
    avatar: '',
    profilUrl: '',
    kaynak: 'manuel',
    ...(davet.gonderen || {}),
  };
  davet.hedef = {
    kullaniciAdi: '',
    adSoyad: '',
    avatar: '',
    profilUrl: '',
    kaynak: 'manuel',
    ...(davet.hedef || {}),
  };
  // Galeri kayıtları { yol, rol } — rol: 'referans' (yapay zekâya yüz örneği) | 'arkaplan'.
  // Eski sürümde düz metin dizisiydi; okurken dönüştürüyoruz.
  davet.galeri = (Array.isArray(davet.galeri) ? davet.galeri : [])
    .map((g) => (typeof g === 'string' ? { yol: g, rol: 'arkaplan' } : g))
    .filter((g) => g && typeof g.yol === 'string')
    .map((g) => ({ yol: g.yol, rol: g.rol === 'referans' ? 'referans' : 'arkaplan' }));
  davet.cevap = {
    kabulTarihi: null,
    tarih: null,
    saat: null,
    saatEtiket: null,
    aktivite: null,
    aktiviteEtiket: null,
    mekan: null,
    not: null,
    kacisSayisi: 0,
    tamamlanmaTarihi: null,
    ...(davet.cevap || {}),
  };
  // Her ortam için ayrı bir görsel tutuluyor: kız hangi aktiviteyi seçerse
  // ona uygun kare hazır olsun diye hepsi önceden üretilebiliyor.
  const eski = davet.yapayZeka || {};
  const kaynak = { ...(eski.ortamlar || {}) };

  // Tek görselli eski şemayı taşı.
  if (!eski.ortamlar && eski.gorsel) {
    const anahtar = ORTAM_ANAHTARLARI.includes(davet.cevap?.aktivite) ? davet.cevap.aktivite : 'kahve';
    kaynak[anahtar] = eski;
  }

  davet.yapayZeka = { ortamlar: {} };
  for (const anahtar of ORTAM_ANAHTARLARI) {
    const o = kaynak[anahtar] || {};
    davet.yapayZeka.ortamlar[anahtar] = {
      durum: o.durum || 'yok', // yok | uretiliyor | hazir | hata
      gorsel: o.gorsel || null,
      hata: o.hata || null,
      istem: o.istem || null,
      tarih: o.tarih || null,
    };
  }
  davet.olaylar = Array.isArray(davet.olaylar) ? davet.olaylar : [];
  return davet;
}

function oku() {
  try {
    const ham = fs.readFileSync(DB_FILE, 'utf8');
    const veri = { ...BOS_VERI, ...JSON.parse(ham) };
    veri.invites = (veri.invites || []).map(duzelt);
    return veri;
  } catch (hata) {
    if (hata.code !== 'ENOENT') {
      console.warn('[db] db.json okunamadı, sıfırdan başlanıyor:', hata.message);
    }
    return structuredClone(BOS_VERI);
  }
}

let veri = oku();
let yazmaBekliyor = false;

function yaz() {
  if (yazmaBekliyor) return;
  yazmaBekliyor = true;
  queueMicrotask(() => {
    yazmaBekliyor = false;
    const gecici = `${DB_FILE}.${process.pid}.tmp`;
    fs.writeFileSync(gecici, JSON.stringify(veri, null, 2), 'utf8');
    fs.renameSync(gecici, DB_FILE); // atomik değiştirme
  });
}

/** Karışması kolay karakterler (0/O, 1/l/I) çıkarılmış, okunabilir kısa id. */
export function kisaId(uzunluk = 7) {
  const alfabe = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bayt = crypto.randomBytes(uzunluk);
  let sonuc = '';
  for (let i = 0; i < uzunluk; i += 1) sonuc += alfabe[bayt[i] % alfabe.length];
  return sonuc;
}

export const db = {
  tumDavetler() {
    return veri.invites;
  },

  davetBul(id) {
    return veri.invites.find((d) => d.id === id) || null;
  },

  davetOlustur({ hedef, gonderen }) {
    let id = kisaId();
    while (this.davetBul(id)) id = kisaId();

    const davet = duzelt({
      id,
      olusturmaTarihi: new Date().toISOString(),
      gonderen,
      hedef,
      durum: 'bekliyor', // bekliyor → goruldu → kabul → tamamlandi
      galeri: [],
      olaylar: [],
    });

    veri.invites.unshift(davet);
    yaz();
    return davet;
  },

  davetSil(id) {
    const uzunluk = veri.invites.length;
    veri.invites = veri.invites.filter((d) => d.id !== id);
    if (veri.invites.length !== uzunluk) {
      yaz();
      return true;
    }
    return false;
  },

  davetGuncelle(id, guncelleyici) {
    const davet = this.davetBul(id);
    if (!davet) return null;
    guncelleyici(davet);
    yaz();
    return davet;
  },

  olayEkle(id, tur, detay = {}) {
    return this.davetGuncelle(id, (davet) => {
      davet.olaylar.push({ tur, tarih: new Date().toISOString(), detay });
      if (davet.olaylar.length > 200) davet.olaylar.shift();
    });
  },
};
