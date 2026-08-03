/**
 * Gemini görsel üretimi.
 *
 * İki referans fotoğraftaki kişileri koruyarak, seçilen aktiviteye uygun bir
 * ortamda birlikte çekilmiş gibi görünen fotogerçekçi bir kare üretir.
 *
 * Anahtar: .env dosyasındaki GEMINI_API_KEY (ya da ortam değişkeni).
 * Model  : GEMINI_MODEL — varsayılan gemini-2.5-flash-image
 */
import fs from 'node:fs';
import path from 'node:path';
import { AVATAR_DIR, YUKLEME_DIR } from './db.js';

const TABAN = 'https://generativelanguage.googleapis.com/v1beta/models';

export const anahtarVarMi = () => Boolean(process.env.GEMINI_API_KEY);
const model = () => process.env.GEMINI_MODEL || 'gemini-2.5-flash-image';

/* ───────────────────────── istem şablonu ───────────────────────── */

const SABLON = `Yüklenen iki ayrı fotoğraftaki kişileri referans al. Yüz hatları, saç modeli, ten rengi ve genel görünümleri birebir korunsun.

İki kişi {{ORTAM}} içerisinde doğal bir şekilde birlikte vakit geçiriyor olsun. {{AKTİVİTE}} yaparken birbirleriyle samimi bir şekilde sohbet etsinler. Fotoğraf poz verilmiş gibi görünmesin; sanki o anda orada bulunan üçüncü bir kişi tarafından habersizce çekilmiş doğal bir an karesi olsun.

Mekânın atmosferi {{ORTAM_DETAYI}} ile uyumlu olsun. Aydınlatma {{ISIK}}, arka plan {{ARKA_PLAN}} şeklinde gerçekçi ve doğal görünsün.

İki kişi kameraya bakmasın, birbirlerine veya yaptıkları aktiviteye odaklansın. Rahat ve doğal vücut dili sergilesinler. Gerçekçi cilt dokusu, doğru anatomi, doğal yüz ifadeleri, yüksek detay, fotogerçekçi kalite, DSLR çekim hissi, sinematik renkler, sığ alan derinliği (bokeh), ultra gerçekçi fotoğraf kalitesi.

Kimlikleri referans fotoğraflarla tamamen aynı kalsın. Ek kişi ekleme, yüz değiştirme, yaş değiştirme veya görünümü bozma. Selfie olmasın, aynadan çekim olmasın, yapay poz verilmiş görünüm olmasın.`;

/** Davet ekranındaki aktivite anahtarlarının ortam karşılıkları. */
export const ORTAMLAR = {
  kahve: {
    ORTAM: 'sıcak ve şirin bir butik kahve dükkânı',
    'AKTİVİTE': 'kahve ve tatlı molası',
    ORTAM_DETAYI:
      'ahşap masalar, pastel tonlu duvarlar, saksı bitkileri ve raflardaki kitaplarla samimi, huzurlu bir kafe havası',
    ISIK: 'büyük pencereden süzülen yumuşak ve altın tonlu gün ışığı',
    ARKA_PLAN: 'hafifçe bulanıklaşmış kafe içi; barista tezgâhı, sarkıt lambalar ve arkadaki diğer masalar',
  },
  pizza: {
    ORTAM: 'canlı ama samimi bir İtalyan pizzacısı',
    'AKTİVİTE': 'aynı pizzayı paylaştıkları neşeli bir yemek',
    ORTAM_DETAYI:
      'kareli masa örtüleri, tuğla duvarlar, arkada odun fırını ve masada soda bardaklarıyla sıcak bir restoran havası',
    ISIK: 'tavandaki sıcak sarı sarkıt lambalardan gelen yumuşak akşam ışığı',
    ARKA_PLAN: 'bulanıklaşmış restoran salonu; odun fırınının turuncu parıltısı ve arkadaki masalar',
  },
  burger: {
    ORTAM: 'retro tarzda, neon detaylı bir burger dükkânı',
    'AKTİVİTE': 'burger ve patates kızartması molası',
    ORTAM_DETAYI:
      'kırmızı deri kabinler, krom detaylar, duvarda eski posterler ve masada milkshake bardaklarıyla eğlenceli bir atmosfer',
    ISIK: 'pencereden gelen doğal ışık ile içerideki sıcak neon parıltının karışımı',
    ARKA_PLAN: 'bulanıklaşmış dükkân içi; neon tabelalar, açık mutfak ve arkadaki kabinler',
  },
  yuruyus: {
    ORTAM: 'gün batımına yakın, ağaçlıklı bir sahil parkı yürüyüş yolu',
    'AKTİVİTE': 'ellerinde külahta dondurmayla yan yana akşamüstü yürüyüşü',
    ORTAM_DETAYI:
      'yol kenarındaki uzun ağaçlar, çiçekli bordürler, uzakta banklar ve yürüyüşe çıkmış birkaç kişiyle sakin bir park havası',
    ISIK: 'ağaçların arasından süzülen altın saat ışığı ve yumuşak arka aydınlatma',
    ARKA_PLAN: 'derinlemesine bulanıklaşmış ağaç sırası, uzaktaki deniz çizgisi ve sıcak turuncu gökyüzü',
  },
  sohbet: {
    ORTAM: 'şehir manzarasına bakan, sıcak ışıklı sakin bir teras kafe',
    'AKTİVİTE': 'uzun uzun süren keyifli bir muhabbet',
    ORTAM_DETAYI:
      'rattan koltuklar, üstte asılı peri ışıkları, masada iki bardak ve yastıklarla rahat, samimi bir köşe',
    ISIK: 'peri ışıklarının sıcak parıltısı ve mavi saatin yumuşak gökyüzü ışığı',
    ARKA_PLAN: 'bulanıklaşmış şehir siluetleri ve arka plandaki bokeh ışıkları',
  },
};

export const VARSAYILAN_ORTAM = ORTAMLAR.kahve;

/** {{ALAN}} yer tutucularını doldurur. */
export function istemUret(aktiviteAnahtari) {
  const ortam = ORTAMLAR[aktiviteAnahtari] || VARSAYILAN_ORTAM;
  return SABLON.replace(/\{\{([A-ZÇĞİÖŞÜ_]+)\}\}/g, (tam, alan) => ortam[alan] ?? tam);
}

/* ───────────────────────── dosya yardımcıları ───────────────────────── */

const MIME = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };

/** `/avatars/x.jpg` veya `/yuklenen/id/1.jpg` gibi web yollarını diskteki dosyaya çevirir. */
export function yereleCevir(webYolu) {
  if (typeof webYolu !== 'string') return null;
  const parcalar = webYolu.split('/').filter(Boolean);
  // Dizin dışına çıkma girişimlerini baştan ele
  if (parcalar.some((p) => p === '..' || p.includes('\\'))) return null;

  if (parcalar[0] === 'avatars' && parcalar.length === 2) {
    return path.join(AVATAR_DIR, parcalar[1]);
  }
  if (parcalar[0] === 'yuklenen' && parcalar.length === 3) {
    return path.join(YUKLEME_DIR, parcalar[1], parcalar[2]);
  }
  return null;
}

function referansOku(webYolu) {
  const dosya = yereleCevir(webYolu);
  if (!dosya || !fs.existsSync(dosya)) return null;
  const uzanti = path.extname(dosya).toLowerCase();
  const tur = MIME[uzanti];
  if (!tur) return null;
  return { inline_data: { mime_type: tur, data: fs.readFileSync(dosya).toString('base64') } };
}

/* ───────────────────────── hata çevirisi ───────────────────────── */

/** Google'ın uzun İngilizce hatalarını panelde okunur tek cümleye indirger. */
function anlasilirHata(durum, mesaj) {
  if (durum === 429 && /free_tier|quota|billing/i.test(mesaj)) {
    return (
      'Görsel üretiminin ücretsiz katmanı yok (kota 0). Anahtarın bağlı olduğu Google Cloud ' +
      'projesinde faturalandırmayı açman gerekiyor: https://aistudio.google.com/apikey → projeyi seç → Set up billing.'
    );
  }
  if (durum === 429) return 'Gemini hız sınırına takıldı, biraz sonra tekrar dene.';
  if (durum === 400 && /API key not valid/i.test(mesaj)) {
    return 'GEMINI_API_KEY geçersiz. .env dosyasındaki anahtarı kontrol et.';
  }
  if (durum === 403) return 'Anahtarın bu modele erişim izni yok.';
  if (durum === 404) return 'Model bulunamadı. .env içindeki GEMINI_MODEL değerini kontrol et.';
  return mesaj.split('\n')[0] || `Gemini isteği başarısız (${durum})`;
}

/* ───────────────────────── üretim ───────────────────────── */

/**
 * @param {object} secenekler
 * @param {string[]} secenekler.referanslar  iki kişinin fotoğraf yolları (web yolu)
 * @param {string}   secenekler.aktivite     kahve | pizza | burger | yuruyus | sohbet
 * @param {string}   secenekler.hedefDosya   üretilen görselin yazılacağı tam yol (uzantısız)
 * @returns {Promise<{yol: string, istem: string}>}
 */
export async function gorselUret({ referanslar, aktivite, hedefDosya }) {
  if (!anahtarVarMi()) {
    const hata = new Error('GEMINI_API_KEY tanımlı değil. .env dosyasına ekle.');
    hata.durum = 501;
    throw hata;
  }

  const parcalar = referanslar.map(referansOku).filter(Boolean);
  if (parcalar.length < 2) {
    const hata = new Error('İki referans fotoğraf gerekiyor (iki taraf da yüklenmeli).');
    hata.durum = 400;
    throw hata;
  }

  const istem = istemUret(aktivite);

  const cevap = await fetch(`${TABAN}/${model()}:generateContent`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-goog-api-key': process.env.GEMINI_API_KEY,
    },
    signal: AbortSignal.timeout(120000),
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [...parcalar.slice(0, 2), { text: istem }] }],
      generationConfig: { responseModalities: ['TEXT', 'IMAGE'] },
    }),
  });

  const govde = await cevap.json().catch(() => ({}));

  if (!cevap.ok) {
    const hata = new Error(anlasilirHata(cevap.status, govde?.error?.message || ''));
    hata.durum = cevap.status === 429 ? 429 : 502;
    throw hata;
  }

  const aday = govde?.candidates?.[0];
  const gorselParcasi = (aday?.content?.parts || []).find((p) => p.inlineData || p.inline_data);

  if (!gorselParcasi) {
    const sebep = aday?.finishReason || govde?.promptFeedback?.blockReason || 'bilinmiyor';
    const hata = new Error(`Gemini görsel döndürmedi (sebep: ${sebep}).`);
    hata.durum = 502;
    throw hata;
  }

  const ic = gorselParcasi.inlineData || gorselParcasi.inline_data;
  const tur = ic.mimeType || ic.mime_type || 'image/png';
  const uzanti = tur.includes('jpeg') ? 'jpg' : tur.includes('webp') ? 'webp' : 'png';
  const tamYol = `${hedefDosya}.${uzanti}`;

  fs.mkdirSync(path.dirname(tamYol), { recursive: true });
  fs.writeFileSync(tamYol, Buffer.from(ic.data, 'base64'));

  return { yol: tamYol, istem };
}
