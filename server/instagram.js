/**
 * Instagram herkese açık profil bilgisi çekme.
 *
 * NOT: Instagram giriş yapmamış istekleri agresif biçimde engelliyor. Bu yüzden
 * üç kademeli bir zincir var; hepsi başarısız olursa admin bilgileri elle girer.
 *   1) web_profile_info JSON uç noktası  → ad + kullanıcı adı + avatar
 *   2) profil HTML'indeki og: meta etiketleri → ad + avatar
 *   3) unavatar.io                        → yalnızca avatar
 */

const IG_APP_ID = '936619743392459';
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

// Instagram normal tarayıcı istekleri hız sınırına takılınca giriş duvarı gösteriyor,
// ama link önizlemesi üreten crawler'lara og: etiketlerini hâlâ açıyor. Asıl çalışan yol bu.
const CRAWLER_UA = 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)';

const ZAMAN_ASIMI = 8000;

/** Avatar vekil sunucusunun (proxy) izin verdiği hostlar — açık proxy olmasın diye. */
const IZINLI_HOSTLAR = [
  /(^|\.)cdninstagram\.com$/i,
  /(^|\.)fbcdn\.net$/i,
  /(^|\.)instagram\.com$/i,
  /^unavatar\.io$/i,
];

export function hostIzinli(urlMetni) {
  try {
    const url = new URL(urlMetni);
    if (url.protocol !== 'https:') return false;
    return IZINLI_HOSTLAR.some((desen) => desen.test(url.hostname));
  } catch {
    return false;
  }
}

/** "https://instagram.com/ayse_", "@ayse_", "ayse_" → "ayse_" */
export function kullaniciAdiCoz(girdi) {
  if (!girdi || typeof girdi !== 'string') return null;
  let metin = girdi.trim();
  if (!metin) return null;

  if (/instagram\.com/i.test(metin)) {
    try {
      const url = new URL(metin.startsWith('http') ? metin : `https://${metin}`);
      metin = url.pathname.split('/').filter(Boolean)[0] || '';
    } catch {
      metin = metin.split('instagram.com/')[1] || '';
    }
  }

  metin = metin.replace(/^@/, '').split(/[/?#]/)[0].trim();
  return /^[A-Za-z0-9._]{1,30}$/.test(metin) ? metin : null;
}

async function istek(url, ekBaslik = {}) {
  return fetch(url, {
    signal: AbortSignal.timeout(ZAMAN_ASIMI),
    headers: {
      'user-agent': UA,
      accept: '*/*',
      'accept-language': 'tr-TR,tr;q=0.9,en-US;q=0.8',
      ...ekBaslik,
    },
  });
}

async function jsonUctanCek(kullaniciAdi) {
  const cevap = await istek(
    `https://www.instagram.com/api/v1/users/web_profile_info/?username=${encodeURIComponent(kullaniciAdi)}`,
    { 'x-ig-app-id': IG_APP_ID, referer: `https://www.instagram.com/${kullaniciAdi}/` },
  );
  if (!cevap.ok) throw new Error(`web_profile_info ${cevap.status}`);

  const govde = await cevap.json();
  const kullanici = govde?.data?.user;
  if (!kullanici) throw new Error('profil bulunamadı');

  return {
    kullaniciAdi: kullanici.username || kullaniciAdi,
    adSoyad: kullanici.full_name || kullanici.username || kullaniciAdi,
    avatar: kullanici.profile_pic_url_hd || kullanici.profile_pic_url || '',
    gizli: Boolean(kullanici.is_private),
    kaynak: 'instagram-api',
  };
}

/** Instagram og: etiketlerini HTML varlıklarıyla kodluyor: &#064; → @, &#x2022; → • */
function varliklariCoz(metin) {
  return String(metin)
    .replace(/&#x([0-9a-f]+);/gi, (_, onAltili) => String.fromCodePoint(parseInt(onAltili, 16)))
    .replace(/&#(\d+);/g, (_, sayi) => String.fromCodePoint(Number(sayi)))
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&'); // en sona: çift çözmeyi önler
}

async function metaEtiketlerdenCek(kullaniciAdi) {
  const cevap = await istek(`https://www.instagram.com/${encodeURIComponent(kullaniciAdi)}/`, {
    'user-agent': CRAWLER_UA,
    accept: 'text/html,application/xhtml+xml',
  });
  if (!cevap.ok) throw new Error(`profil sayfası ${cevap.status}`);

  const html = await cevap.text();
  const meta = (isim) =>
    varliklariCoz(
      html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${isim}["'][^>]+content=["']([^"']+)["']`, 'i'))?.[1] ||
        html.match(new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${isim}["']`, 'i'))?.[1] ||
        '',
    );

  const gorsel = meta('og:image');
  if (!gorsel) throw new Error('og:image yok');

  // og:title kalıbı: "Derya (@derya.ozgann) • Instagram photos and videos"
  const baslik = meta('og:title');
  const adSoyad = baslik.split(/\s*\(@/)[0].split('•')[0].trim() || kullaniciAdi;

  return {
    kullaniciAdi,
    adSoyad,
    avatar: gorsel,
    gizli: /this account is private/i.test(meta('og:description')),
    kaynak: 'instagram-meta',
  };
}

/** Son çare: yalnızca avatar. Servis kendisi de kapanabildiği için yanıtı doğruluyoruz. */
async function unavatarIleCek(kullaniciAdi) {
  const adres = `https://unavatar.io/instagram/${encodeURIComponent(kullaniciAdi)}?fallback=false`;
  const cevap = await fetch(adres, {
    signal: AbortSignal.timeout(ZAMAN_ASIMI),
    headers: { 'user-agent': UA, accept: 'image/*' },
  });
  if (!cevap.ok) throw new Error(`unavatar ${cevap.status}`);
  if (!(cevap.headers.get('content-type') || '').startsWith('image/')) {
    throw new Error('unavatar görsel döndürmedi');
  }

  return {
    kullaniciAdi,
    adSoyad: kullaniciAdi,
    avatar: adres,
    gizli: false,
    kaynak: 'unavatar',
  };
}

/**
 * Profili sırayla üç kaynaktan dener. Hiçbiri tutmazsa `kaynak: 'manuel'`
 * ile boş bir iskelet + `uyari` döner; admin alanları elle doldurabilir.
 */
export async function profilCek(girdi) {
  const kullaniciAdi = kullaniciAdiCoz(girdi);
  if (!kullaniciAdi) {
    const hata = new Error('Geçerli bir Instagram kullanıcı adı veya profil linki gir.');
    hata.durum = 400;
    throw hata;
  }

  const profilUrl = `https://www.instagram.com/${kullaniciAdi}/`;
  const denemeler = [jsonUctanCek, metaEtiketlerdenCek, unavatarIleCek];
  const hatalar = [];

  for (const deneme of denemeler) {
    try {
      const profil = await deneme(kullaniciAdi);
      if (!profil.avatar) throw new Error('avatar boş');

      return {
        ...profil,
        profilUrl,
        uyari:
          profil.kaynak === 'unavatar'
            ? 'Instagram yanıt vermedi, avatar yedek servisten geldi. İsmi elle yazman gerekebilir.'
            : undefined,
      };
    } catch (hata) {
      hatalar.push(`${deneme.name}: ${hata.message}`);
    }
  }

  console.warn(`[instagram] @${kullaniciAdi} çekilemedi →`, hatalar.join(' | '));

  const sinirlandi = hatalar.some((h) => h.includes('429'));
  return {
    kullaniciAdi,
    adSoyad: kullaniciAdi,
    avatar: '',
    gizli: false,
    kaynak: 'manuel',
    profilUrl,
    uyari: sinirlandi
      ? 'Instagram bu IP’yi geçici olarak sınırladı (429). Birkaç dakika sonra tekrar dene ya da ismi elle yazıp fotoğrafı panelden yükle.'
      : 'Instagram’dan bilgi alınamadı. İsmi elle yazıp fotoğrafı panelden yükleyebilirsin.',
  };
}
