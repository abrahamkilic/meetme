/**
 * Davet ekranı — Stitch akışının tamamı.
 * Teklif → Kutlama → Takvim → Aktivite → Özet (+ Keşfet)
 *
 * /invite/:id altında sunulur. Id yoksa (ör. /onizleme) sunucuya hiçbir şey
 * yazılmaz, ekranlar demo verisiyle çalışır.
 */

const $ = (secici, kok = document) => kok.querySelector(secici);
const $$ = (secici, kok = document) => [...kok.querySelectorAll(secici)];

const DAVET_ID = location.pathname.match(/^\/invite\/([A-Za-z0-9]+)/)?.[1] || null;
const ONIZLEME = !DAVET_ID;
const AZ_HAREKET = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const GUNLER = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];

const AKTIVITELER = [
  { anahtar: 'kahve', emoji: '🥐', etiket: 'Kahve & Tatlı', ikon: 'local_cafe' },
  { anahtar: 'pizza', emoji: '🍕', etiket: 'Pizza', ikon: 'local_pizza' },
  { anahtar: 'burger', emoji: '🍔', etiket: 'Burger', ikon: 'lunch_dining' },
  { anahtar: 'yuruyus', emoji: '🍦', etiket: 'Yürüyüş & Dondurma', ikon: 'icecream' },
  { anahtar: 'sohbet', emoji: '💬', etiket: 'Uzun Uzun Sohbet', ikon: 'forum', genis: true },
];

const EKRAN_SIRASI = ['teklif', 'eslesme', 'kutlama', 'takvim', 'aktivite', 'ozet'];
const MENU_GIZLI = new Set(['teklif', 'eslesme', 'kutlama']);
const BASLIK_GIZLI = new Set(['teklif', 'eslesme']);

/**
 * Arka plan balonları: başlangıç noktası (sol/üst), boyut, şekil ve kayma yönü.
 * kayX/kayY balonun bir turda kat ettiği yol — hepsi ekranın dışına doğru süzülür.
 */
const BALON_YERLESIM = [
  { sol: '2%', ust: '72%', boyut: 118, sekil: 'kalp', opaklik: 0.34, kayX: '26vw', kayY: '-95vh', sure: 8 },
  { sol: '78%', ust: '88%', boyut: 98, sekil: 'yuvarlak', opaklik: 0.3, kayX: '-22vw', kayY: '-105vh', sure: 10 },
  { sol: '88%', ust: '54%', boyut: 134, sekil: 'kalp', opaklik: 0.32, kayX: '-34vw', kayY: '-70vh', sure: 9 },
  { sol: '-4%', ust: '34%', boyut: 106, sekil: 'yuvarlak', opaklik: 0.28, kayX: '38vw', kayY: '-55vh', sure: 11 },
  { sol: '32%', ust: '96%', boyut: 90, sekil: 'kalp', opaklik: 0.26, kayX: '14vw', kayY: '-115vh', sure: 7.5 },
  { sol: '58%', ust: '-8%', boyut: 114, sekil: 'yuvarlak', opaklik: 0.3, kayX: '-18vw', kayY: '85vh', sure: 12 },
  { sol: '46%', ust: '80%', boyut: 82, sekil: 'kalp', opaklik: 0.24, kayX: '-28vw', kayY: '-90vh', sure: 8.5 },
];

const BALON_DEGISIM_ARALIGI = 1500; // ms — fotoğrafların değişme hızı

const plan = {
  tarih: null, // Date
  saat: '16:00',
  saatEtiket: '16:00 — Kahve saati ☕',
  aktivite: null,
  mekan: null,
  not: '',
  kacisSayisi: 0,
};

let aktifEkran = 'teklif';
let davet = null;
let gorselHavuzu = []; // arka plan balonlarında ve kolajda dönen fotoğraflar

/* ─────────────────────────── sunucu iletişimi ─────────────────────────── */

async function olayGonder(tur, detay = {}) {
  if (ONIZLEME) return;
  try {
    await fetch(`/api/invites/${DAVET_ID}/olay`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ tur, detay }),
    });
  } catch (hata) {
    console.warn('[olay] gönderilemedi:', tur, hata.message);
  }
}

async function davetiYukle() {
  if (ONIZLEME) return null;
  try {
    const cevap = await fetch(`/api/invites/${DAVET_ID}/public`);
    if (!cevap.ok) return null;
    return await cevap.json();
  } catch {
    return null;
  }
}

/* ─────────────────────────── ekran yönetimi ─────────────────────────── */

function ekranaGit(ad, { kaydet = true } = {}) {
  const hedef = $(`[data-screen="${ad}"]`);
  if (!hedef) return;

  $$('.screen').forEach((ekran) => ekran.classList.remove('is-active'));
  hedef.classList.add('is-active');
  if (kaydet) aktifEkran = ad;

  // Kaçan buton body'ye taşındığı için ekranla birlikte gizlenmiyor; elle yönetiyoruz.
  const hayirDugmesi = document.getElementById('btn-hayir');
  if (hayirDugmesi) hayirDugmesi.style.display = ad === 'teklif' ? '' : 'none';

  $('#app-header').classList.toggle('hidden', BASLIK_GIZLI.has(ad));
  const menu = $('#alt-menu');
  menu.classList.toggle('hidden', MENU_GIZLI.has(ad));
  menu.classList.toggle('flex', !MENU_GIZLI.has(ad));

  menuVurgula(ad);
  window.scrollTo({ top: 0, behavior: AZ_HAREKET ? 'auto' : 'smooth' });
}

function menuVurgula(ad) {
  const aktifSekme = ad === 'kesfet' ? 'kesfet' : ['takvim', 'aktivite', 'ozet'].includes(ad) ? 'takvim' : null;
  $$('.nav-item').forEach((oge) => {
    const secili = oge.dataset.hedef === aktifSekme;
    oge.classList.toggle('bg-primary-container', secili);
    oge.classList.toggle('text-on-primary-container', secili);
    oge.classList.toggle('px-6', secili);
    oge.classList.toggle('text-on-surface-variant', !secili);
    oge.querySelector('.material-symbols-outlined').classList.toggle('fill', secili);
  });
}

function geriGit() {
  if (aktifEkran === 'kesfet') return ekranaGit('takvim');
  const sira = EKRAN_SIRASI.indexOf(aktifEkran);
  if (sira > 1) ekranaGit(EKRAN_SIRASI[sira - 1]);
}

/* ─────────────────────────── ilerleme kalpleri ─────────────────────────── */

function ilerlemeCiz() {
  $$('[data-progress]').forEach((kap) => {
    const dolu = Number(kap.dataset.progress);
    kap.innerHTML = '';
    for (let i = 1; i <= 4; i += 1) {
      const kalp = document.createElement('span');
      kalp.className = `material-symbols-outlined ${i <= dolu ? 'fill text-primary' : 'text-on-surface-variant/25'}`;
      kalp.textContent = 'favorite';
      kap.append(kalp);
    }
    const etiket = document.createElement('span');
    etiket.className = 'ml-2 font-label-sm text-label-sm text-on-surface-variant';
    etiket.textContent = `${dolu} / 4`;
    kap.append(etiket);
  });
}

/* ─────────────────────────── takvim ─────────────────────────── */

const bugun = new Date();
bugun.setHours(0, 0, 0, 0);
let gosterilenAy = new Date(bugun.getFullYear(), bugun.getMonth(), 1);

const ayniGunMu = (a, b) =>
  a && b && a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

function takvimCiz() {
  $('#takvim-baslik').textContent = `${AYLAR[gosterilenAy.getMonth()]} ${gosterilenAy.getFullYear()}`;
  $('#ay-onceki').disabled =
    gosterilenAy.getFullYear() === bugun.getFullYear() && gosterilenAy.getMonth() === bugun.getMonth();

  const kap = $('#takvim-gunler');
  kap.innerHTML = '';

  // Hafta pazartesi başlıyor: JS'in 0=Pazar dizilimini kaydır.
  const bosluk = (new Date(gosterilenAy.getFullYear(), gosterilenAy.getMonth(), 1).getDay() + 6) % 7;
  const gunSayisi = new Date(gosterilenAy.getFullYear(), gosterilenAy.getMonth() + 1, 0).getDate();

  for (let i = 0; i < bosluk; i += 1) kap.append(document.createElement('span'));

  for (let gun = 1; gun <= gunSayisi; gun += 1) {
    const tarih = new Date(gosterilenAy.getFullYear(), gosterilenAy.getMonth(), gun);
    const dugme = document.createElement('button');
    dugme.type = 'button';
    dugme.className = 'day font-body-md';
    dugme.textContent = String(gun);
    dugme.disabled = tarih < bugun;
    dugme.classList.toggle('is-today', ayniGunMu(tarih, bugun));
    dugme.classList.toggle('is-selected', ayniGunMu(tarih, plan.tarih));
    dugme.setAttribute('aria-label', tarihMetni(tarih));
    dugme.addEventListener('click', () => {
      plan.tarih = tarih;
      takvimCiz();
      takvimDurumuGuncelle();
      titret();
    });
    kap.append(dugme);
  }
}

function tarihMetni(tarih) {
  return `${tarih.getDate()} ${AYLAR[tarih.getMonth()]}, ${GUNLER[tarih.getDay()]}`;
}

function isoTarih(tarih) {
  const ay = String(tarih.getMonth() + 1).padStart(2, '0');
  const gun = String(tarih.getDate()).padStart(2, '0');
  return `${tarih.getFullYear()}-${ay}-${gun}`;
}

function takvimDurumuGuncelle() {
  const hazir = Boolean(plan.tarih);
  $('#btn-takvim-ileri').disabled = !hazir;
  $('#takvim-ipucu').textContent = hazir
    ? `${tarihMetni(plan.tarih)} · ${plan.saatEtiket}`
    : 'Önce takvimden bir gün seç 🗓️';
}

/* ─────────────────────────── aktiviteler ─────────────────────────── */

function aktiviteleriCiz() {
  const kap = $('#aktivite-listesi');
  kap.innerHTML = '';

  AKTIVITELER.forEach((aktivite) => {
    const kart = document.createElement('button');
    kart.type = 'button';
    kart.className = [
      'selectable-card group flex items-center gap-4 p-4 rounded-md border-2',
      'border-surface-container-high bg-surface-container-lowest text-left',
      'hover:bg-surface-container-low',
      aktivite.genis ? 'md:col-span-2' : '',
    ].join(' ');
    kart.dataset.anahtar = aktivite.anahtar;
    kart.setAttribute('aria-pressed', 'false');
    kart.innerHTML = `
      <span class="w-12 h-12 shrink-0 flex items-center justify-center bg-primary-fixed rounded-full text-2xl group-hover:scale-110 transition-transform">${aktivite.emoji}</span>
      <span class="font-title-md text-title-md text-on-surface flex-grow">${aktivite.etiket}</span>
      <span class="material-symbols-outlined heart-check shrink-0">favorite</span>`;

    kart.addEventListener('click', () => {
      plan.aktivite = aktivite;
      $$('.selectable-card', kap).forEach((oge) => {
        const secili = oge === kart;
        oge.classList.toggle('selected', secili);
        oge.setAttribute('aria-pressed', String(secili));
      });
      aktiviteDurumuGuncelle();
      titret();
    });

    kap.append(kart);
  });
}

function aktiviteDurumuGuncelle() {
  const hazir = Boolean(plan.aktivite);
  $('#btn-plani-tamamla').disabled = !hazir;
  $('#aktivite-ipucu').textContent = hazir
    ? `Harika seçim: ${plan.aktivite.etiket} 💗`
    : 'Bir aktivite seçmeyi unutma 💗';
}

/* ─────────────────────────── özet ─────────────────────────── */

function ozetiDoldur() {
  const aktivite = plan.aktivite || AKTIVITELER[0];
  $('#ozet-aktivite').textContent = aktivite.etiket;
  $('#ozet-aktivite-ikon').textContent = aktivite.ikon;
  $('#ozet-tarih').textContent = plan.tarih ? tarihMetni(plan.tarih) : '—';
  $('#ozet-saat').textContent = plan.saat;

  $('#ozet-not').textContent = plan.not
    ? `"${plan.not}"`
    : plan.mekan
      ? `"${plan.mekan}" için buluşuyoruz!`
      : '"En sevdiğimiz o küçük pastanede buluşalım mı?"';

  $('#geri-sayim').textContent = geriSayimMetni();
}

function geriSayimMetni() {
  if (!plan.tarih) return 'Geri sayım başladı!';
  const fark = Math.round((plan.tarih - bugun) / 86400000);
  if (fark <= 0) return 'Bugün! Hazır mısın? 🎈';
  if (fark === 1) return 'Yarın! 🎈';
  return `${fark} gün kaldı! 🎈`;
}

function planMetni() {
  const satirlar = [
    'Hey! İşte planımız:',
    `📅 ${plan.tarih ? tarihMetni(plan.tarih) : 'tarih seçilmedi'}`,
    `🕓 ${plan.saat}`,
    `✨ ${plan.aktivite ? plan.aktivite.etiket : '—'}`,
  ];
  if (plan.mekan) satirlar.push(`📍 ${plan.mekan}`);
  if (plan.not) satirlar.push(`💌 ${plan.not}`);
  satirlar.push('', 'Hadi buluşalım! ✨');
  return satirlar.join('\n');
}

async function panoyaKopyala(metin) {
  try {
    await navigator.clipboard.writeText(metin);
    return true;
  } catch {
    // Güvenli olmayan bağlamlarda (http://) clipboard API kapalı olabilir.
    const alan = document.createElement('textarea');
    alan.value = metin;
    alan.style.position = 'fixed';
    alan.style.opacity = '0';
    document.body.append(alan);
    alan.select();
    const oldu = document.execCommand('copy');
    alan.remove();
    return oldu;
  }
}

/* ─────────────────────────── efektler ─────────────────────────── */

const fxKatmani = $('#fx-layer');

function ucanKalp() {
  if (AZ_HAREKET) return;
  const kalp = document.createElement('span');
  kalp.className = 'fx-heart material-symbols-outlined fill';
  kalp.textContent = 'favorite';
  kalp.style.left = `${Math.random() * 100}vw`;
  kalp.style.top = '100vh';
  kalp.style.fontSize = `${Math.random() * 20 + 12}px`;
  kalp.style.animation = `fx-float ${Math.random() * 3 + 3}s linear forwards`;
  fxKatmani.append(kalp);
  setTimeout(() => kalp.remove(), 6500);
}

function konfetiAt(adet = 60) {
  if (AZ_HAREKET) return;
  const renkler = ['#78555e', '#ffd1dc', '#fed9b8', '#e1dfb4', '#e7bbc6'];
  for (let i = 0; i < adet; i += 1) {
    const parca = document.createElement('div');
    parca.className = 'fx-confetti';
    parca.style.left = `${Math.random() * 100}vw`;
    parca.style.top = '-12px';
    parca.style.backgroundColor = renkler[Math.floor(Math.random() * renkler.length)];
    parca.style.transform = `scale(${Math.random() * 0.6 + 0.5})`;
    fxKatmani.append(parca);

    const sure = (Math.random() * 2.5 + 2) * 1000;
    parca.animate(
      [
        { transform: 'translate(0,0) rotate(0deg)', opacity: 1 },
        {
          transform: `translate(${(Math.random() - 0.5) * 240}px, ${window.innerHeight + 40}px) rotate(${Math.random() * 720}deg)`,
          opacity: 0,
        },
      ],
      { duration: sure, easing: 'cubic-bezier(0, .9, .57, 1)', fill: 'forwards' },
    );
    setTimeout(() => parca.remove(), sure);
  }
}

let balonZamanlayici;
function balonGoster(mesaj, sure = 2200) {
  const balon = $('#balon');
  balon.textContent = mesaj;
  balon.classList.remove('opacity-0');
  clearTimeout(balonZamanlayici);
  balonZamanlayici = setTimeout(() => balon.classList.add('opacity-0'), sure);
}

function titret(ms = 10) {
  if (navigator.vibrate) navigator.vibrate(ms);
}

/* ─────────────────────────── kaçan "Hayır" butonu ─────────────────────────── */

function kacanButonuKur() {
  const dugme = $('#btn-hayir');
  const evetDugmesi = $('#btn-evet');

  const KENAR_BOSLUGU = 16;
  const ADIM_EN_AZ = 70; // px — ekranın öbür ucuna ışınlanmasın, yanına kaçsın
  const ADIM_EN_COK = 150;

  // Sağ/sol, yukarı/aşağı ve dört çapraz.
  const YONLER = [
    [1, 0], [-1, 0], [0, 1], [0, -1],
    [1, 1], [1, -1], [-1, 1], [-1, -1],
  ];

  let kacti = false;
  let x = 0;
  let y = 0;

  const konumla = () => {
    dugme.style.left = `${Math.round(x)}px`;
    dugme.style.top = `${Math.round(y)}px`;
  };

  /** "Evet" butonunun üstüne oturup onu tıklanamaz hâle getirmesin. */
  const evetiKapatirMi = (hedefX, hedefY, genislik, yukseklik) => {
    const evet = evetDugmesi.getBoundingClientRect();
    const pay = 12;
    return (
      hedefX < evet.right + pay &&
      hedefX + genislik > evet.left - pay &&
      hedefY < evet.bottom + pay &&
      hedefY + yukseklik > evet.top - pay
    );
  };

  const kac = (olay) => {
    if (olay) olay.preventDefault();

    if (!kacti) {
      // Hover'daki scale ölçümü bozmasın diye önce dönüşümleri sıfırla.
      dugme.classList.remove('bouncy');
      dugme.style.transform = 'none';

      const kutu = dugme.getBoundingClientRect();
      x = kutu.left;
      y = kutu.top;
      dugme.style.width = `${kutu.width}px`;
      dugme.style.height = `${kutu.height}px`;
      dugme.style.position = 'fixed';
      dugme.style.zIndex = '80';
      dugme.style.margin = '0';
      dugme.classList.add('kacan-buton');

      // ÖNEMLİ: buton `.glass-card` içinde ve o kartta `backdrop-filter` var.
      // backdrop-filter, içindeki `position: fixed` öğeler için yeni bir
      // konumlandırma referansı (containing block) yaratıyor; bu yüzden viewport
      // koordinatları kartın köşesine göre uygulanıp buton fırlıyordu.
      // Body'ye taşıyınca `fixed` gerçekten viewport'a göre çalışıyor.
      document.body.append(dugme);

      kacti = true;
      konumla();
    }

    const genislik = dugme.offsetWidth;
    const yukseklik = dugme.offsetHeight;
    const enFazlaX = Math.max(KENAR_BOSLUGU, window.innerWidth - genislik - KENAR_BOSLUGU);
    const enFazlaY = Math.max(KENAR_BOSLUGU, window.innerHeight - yukseklik - KENAR_BOSLUGU);
    const adim = ADIM_EN_AZ + Math.random() * (ADIM_EN_COK - ADIM_EN_AZ);

    // Yönleri karıştırıp ekran içinde kalan ve "Evet"i kapatmayan ilkini seç.
    const sirali = [...YONLER].sort(() => Math.random() - 0.5);
    const uygun = sirali
      .map(([yatay, dikey]) => [x + yatay * adim, y + dikey * adim])
      .find(
        ([hedefX, hedefY]) =>
          hedefX >= KENAR_BOSLUGU &&
          hedefX <= enFazlaX &&
          hedefY >= KENAR_BOSLUGU &&
          hedefY <= enFazlaY &&
          !evetiKapatirMi(hedefX, hedefY, genislik, yukseklik),
      );

    if (uygun) {
      [x, y] = uygun;
    } else {
      // Köşeye sıkıştıysa: ekran içinde kalacak şekilde kısa bir hamle yap.
      x = Math.min(Math.max(KENAR_BOSLUGU, x + (Math.random() - 0.5) * 2 * adim), enFazlaX);
      y = Math.min(Math.max(KENAR_BOSLUGU, y + (Math.random() - 0.5) * 2 * adim), enFazlaY);
    }

    konumla();
    dugme.style.transform = `rotate(${((Math.random() - 0.5) * 10).toFixed(1)}deg)`;

    plan.kacisSayisi += 1;
    titret(8);

    if (plan.kacisSayisi === 8) balonGoster('Yorulmadın mı? "Evet" tam şurada 👉');
    if (plan.kacisSayisi % 5 === 0) olayGonder('kacis', { sayi: plan.kacisSayisi });
  };

  // Pencere yeniden boyutlanınca buton ekran dışında kalmasın.
  window.addEventListener('resize', () => {
    if (!kacti) return;
    x = Math.min(x, Math.max(KENAR_BOSLUGU, window.innerWidth - dugme.offsetWidth - KENAR_BOSLUGU));
    y = Math.min(y, Math.max(KENAR_BOSLUGU, window.innerHeight - dugme.offsetHeight - KENAR_BOSLUGU));
    konumla();
  });

  dugme.addEventListener('mouseover', kac); // masaüstü
  dugme.addEventListener('focus', kac); // klavye
  dugme.addEventListener('touchstart', kac, { passive: false }); // mobil
  dugme.addEventListener('click', kac); // her ihtimale karşı: asla tıklanamaz
}

/* ─────────────────────────── görseller ─────────────────────────── */

/** Yerel yollar doğrudan; dış CDN adresleri vekil sunucu üzerinden. */
function gorselYolu(adres) {
  if (!adres) return '';
  return adres.startsWith('/') ? adres : `/api/avatar?src=${encodeURIComponent(adres)}`;
}

/** Bir <img>'i yükleyip başarılı olursa gösterir, olmazsa yedek simgeyi bırakır. */
function fotoYerlestir(gorselSecici, yedekSecici, adres, altMetin = '') {
  const gorsel = $(gorselSecici);
  const yedek = yedekSecici ? $(yedekSecici) : null;
  if (!gorsel || !adres) return;

  gorsel.alt = altMetin;
  gorsel.addEventListener('load', () => {
    gorsel.classList.remove('hidden');
    yedek?.classList.add('hidden');
  });
  gorsel.addEventListener('error', () => gorsel.classList.add('hidden'));
  gorsel.src = gorselYolu(adres);
}

/* ── arka planda süzülen kalp/yuvarlak fotoğraflar ── */

let balonSayaci = null;

function arkaPlanBaslat(havuz) {
  const katman = $('#foto-katman');
  katman.innerHTML = '';
  clearInterval(balonSayaci);
  if (!havuz.length) return;

  BALON_YERLESIM.forEach((yer, sira) => {
    const balon = document.createElement('div');
    balon.className = `foto-balon ${yer.sekil}`;
    balon.style.left = yer.sol;
    balon.style.top = yer.ust;
    balon.style.width = `${yer.boyut}px`;
    balon.style.height = `${yer.boyut}px`;
    balon.style.setProperty('--balon-opaklik', String(yer.opaklik));
    balon.style.setProperty('--kay-x', yer.kayX);
    balon.style.setProperty('--kay-y', yer.kayY);
    balon.style.setProperty('--sure', `${yer.sure}s`);
    balon.style.setProperty('--gecikme', `${-sira * 1.7}s`); // eksi: hepsi baştan dolu başlasın
    balon.style.setProperty('--don-bas', `${(sira % 2 ? -1 : 1) * 10}deg`);
    balon.style.setProperty('--don-son', `${(sira % 2 ? 1 : -1) * 12}deg`);

    const gorsel = document.createElement('img');
    gorsel.alt = '';
    gorsel.loading = 'lazy';
    gorsel.referrerPolicy = 'no-referrer';
    gorsel.src = gorselYolu(havuz[sira % havuz.length]);
    balon.append(gorsel);

    if (AZ_HAREKET) {
      balon.style.animation = 'none';
      balon.style.opacity = String(yer.opaklik);
    }
    katman.append(balon);
  });

  // Tek fotoğraf varsa döndürmenin anlamı yok.
  if (havuz.length < 2) return;

  let sonraki = BALON_YERLESIM.length;
  balonSayaci = setInterval(() => {
    const balonlar = [...katman.children];
    const balon = balonlar[Math.floor(Math.random() * balonlar.length)];
    const gorsel = balon?.querySelector('img');
    if (!gorsel) return;

    const yeni = gorselYolu(havuz[sonraki++ % havuz.length]);
    if (gorsel.getAttribute('src') === yeni) return;

    gorsel.style.opacity = '0';
    setTimeout(() => {
      gorsel.src = yeni;
      gorsel.style.opacity = '1';
    }, 450);
  }, BALON_DEGISIM_ARALIGI);
}

/* ── kutlama ekranındaki kolaj ── */

let kolajSayaci = null;

function kolajBaslat(havuz) {
  const gorsel = $('#kutlama-gorsel img');
  clearInterval(kolajSayaci);
  if (!gorsel || !havuz.length) return; // fotoğraf yoksa Stitch çizimi kalsın

  let sira = 0;
  const goster = () => {
    gorsel.style.opacity = '0';
    setTimeout(() => {
      gorsel.src = gorselYolu(havuz[sira++ % havuz.length]);
      gorsel.alt = 'Bizden bir kare';
      gorsel.style.opacity = '1';
    }, 500);
  };

  goster();
  if (havuz.length > 1) kolajSayaci = setInterval(goster, 3400);
}

/* ── havuzu kur ── */

/** Üretilmiş tüm ortam görselleri. */
function uretilenGorseller(veri) {
  return Object.values(veri?.yapayZeka?.ortamlar || {})
    .filter((o) => o.durum === 'hazir' && o.gorsel)
    .map((o) => o.gorsel);
}

function havuzuKur(veri) {
  gorselHavuzu = [
    veri?.hedef?.avatar,
    veri?.gonderen?.avatar,
    ...(veri?.galeri || []),
    ...uretilenGorseller(veri),
  ].filter(Boolean);

  arkaPlanBaslat(gorselHavuzu);
  kolajBaslat([...(veri?.galeri || []), ...uretilenGorseller(veri)].filter(Boolean));
}

/* ─────────────────────────── yapay zekâ görseli ─────────────────────────── */

let aiSayaci = null;

/** Seçili aktiviteye ait ortam kaydı. */
function aktifOrtamKaydi(veri) {
  const anahtar = plan.aktivite?.anahtar || veri?.cevap?.aktivite || 'kahve';
  return veri?.yapayZeka?.ortamlar?.[anahtar] || { durum: 'yok' };
}

function aiDurumuUygula(kayit) {
  const kart = $('#ai-kart');
  const iskelet = $('#ai-iskelet');
  const gorsel = $('#ai-gorsel');
  const altyazi = $('#ai-altyazi');
  if (!kart) return;

  const durum = kayit?.durum || 'yok';

  if (durum === 'hazir' && kayit.gorsel) {
    kart.classList.remove('hidden');
    iskelet.classList.add('hidden');
    gorsel.src = gorselYolu(kayit.gorsel);
    gorsel.classList.remove('hidden');
    altyazi.textContent = plan.aktivite ? `${plan.aktivite.etiket} · işte o an 💗` : 'İşte o an 💗';
    clearInterval(aiSayaci);
    return;
  }

  if (durum === 'uretiliyor') {
    kart.classList.remove('hidden');
    iskelet.classList.remove('hidden');
    gorsel.classList.add('hidden');
    altyazi.textContent = 'Fotoğrafımız hazırlanıyor…';
    return;
  }

  // 'yok' ve 'hata' durumlarında kartı hiç göstermiyoruz — kimse hatayı görmesin.
  kart.classList.add('hidden');
  clearInterval(aiSayaci);
}

/**
 * Seçilen aktivitenin görseli hazırsa onu gösterir; değilse üretim isteği yollayıp
 * hazır olana kadar sunucuyu yoklar.
 */
async function aiGorseliIste() {
  if (ONIZLEME || !davet) return;

  const hazirKayit = aktifOrtamKaydi(davet);
  if (hazirKayit.durum === 'hazir') return aiDurumuUygula(hazirKayit);

  try {
    const cevap = await fetch(`/api/invites/${DAVET_ID}/ai-gorsel`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ aktivite: plan.aktivite?.anahtar || 'kahve' }),
    });
    if (!cevap.ok) return; // anahtar yok / referans yetersiz → kartı hiç açma
  } catch {
    return;
  }

  aiDurumuUygula({ durum: 'uretiliyor' });
  aiYoklamayaBasla();
}

function aiYoklamayaBasla() {
  clearInterval(aiSayaci);
  let kalanDeneme = 45; // ~3 dakika

  aiSayaci = setInterval(async () => {
    if (kalanDeneme-- <= 0) return aiDurumuUygula({ durum: 'hata' });

    const guncel = await davetiYukle();
    if (!guncel) return;

    davet = guncel;
    const kayit = aktifOrtamKaydi(guncel);
    aiDurumuUygula(kayit);

    if (kayit.durum === 'hazir') {
      havuzuKur(guncel);
      konfetiAt(20);
    }
  }, 4000);
}

/* ─────────────────────────── kişiselleştirme ─────────────────────────── */

function kisisellestir(veri) {
  const ad = veri?.hedef?.adSoyad || veri?.hedef?.kullaniciAdi || '';
  const benimAdim = veri?.gonderen?.ad || veri?.gonderen?.kullaniciAdi || '';

  $('#selamlama').textContent = ad ? `Selam ${ad}! ☕✨` : 'Selam! ☕✨';
  document.title = ad ? `${ad} için tatlı bir teklif 💌` : 'Buluşalım — Tatlı Bir Teklif';

  fotoYerlestir('#avatar', '#avatar-yedek', veri?.hedef?.avatar, ad ? `${ad} profil fotoğrafı` : 'Profil fotoğrafı');

  // Eşleşme ekranı: solda o, sağda ben.
  fotoYerlestir('#eslesme-sol-foto', '#eslesme-sol-yedek', veri?.hedef?.avatar, ad);
  fotoYerlestir('#eslesme-sag-foto', '#eslesme-sag-yedek', veri?.gonderen?.avatar, benimAdim);

  if (ad && benimAdim) {
    $('#eslesme-baslik').textContent = `${ad} 💘 ${benimAdim}`;
    $('#eslesme-alt').textContent = 'Bu ikili bir şeyler yapmalı bence 👀';
  } else if (ad) {
    $('#eslesme-baslik').textContent = `${ad}, eşleştik! 💘`;
  }

  havuzuKur(veri);
}

/** Sayfa yenilenirse kullanıcıyı kaldığı adıma geri koy. */
function durumuGeriYukle(veri) {
  const cevap = veri?.cevap;
  if (!cevap) return;

  if (cevap.tarih) {
    const [yil, ay, gun] = cevap.tarih.split('-').map(Number);
    plan.tarih = new Date(yil, ay - 1, gun);
    gosterilenAy = new Date(yil, ay - 1, 1);
  }
  if (cevap.saat) plan.saat = cevap.saat;
  if (cevap.saatEtiket) {
    plan.saatEtiket = cevap.saatEtiket;
    const secim = $('#saat-secimi');
    if ([...secim.options].some((o) => o.value === cevap.saat)) secim.value = cevap.saat;
  }
  if (cevap.aktivite) {
    plan.aktivite = AKTIVITELER.find((a) => a.anahtar === cevap.aktivite) || null;
    const kart = $(`#aktivite-listesi [data-anahtar="${cevap.aktivite}"]`);
    if (kart) {
      kart.classList.add('selected');
      kart.setAttribute('aria-pressed', 'true');
    }
  }
  if (cevap.mekan) plan.mekan = cevap.mekan;
  if (cevap.not) {
    plan.not = cevap.not;
    $('#not-alani').value = cevap.not;
  }
  if (cevap.kacisSayisi) plan.kacisSayisi = cevap.kacisSayisi;

  takvimCiz();
  takvimDurumuGuncelle();
  aktiviteDurumuGuncelle();

  const aiKaydi = aktifOrtamKaydi(veri);
  aiDurumuUygula(aiKaydi);
  if (aiKaydi.durum === 'uretiliyor') aiYoklamayaBasla();

  if (veri.durum === 'tamamlandi') {
    ozetiDoldur();
    ekranaGit('ozet');
    // Hazır değilse (ör. anahtar sonradan eklendi) bir kez dene.
    if (aiKaydi.durum === 'yok') aiGorseliIste();
  } else if (veri.durum === 'kabul') {
    ekranaGit(plan.aktivite ? 'aktivite' : 'takvim');
  }
}

/* ─────────────────────────── olay bağlantıları ─────────────────────────── */

function olaylariBagla() {
  $('#btn-geri').addEventListener('click', geriGit);

  $('#btn-kalp').addEventListener('click', () => {
    konfetiAt(20);
    balonGoster('Kalpler yolda 💕', 1500);
  });

  $('#btn-evet').addEventListener('click', () => {
    olayGonder('kabul', { kacisSayisi: plan.kacisSayisi });
    ekranaGit('eslesme');
    konfetiAt(40);
    titret(20);
  });

  $('#btn-eslesme-devam').addEventListener('click', () => {
    ekranaGit('kutlama');
    konfetiAt();
  });

  $('#btn-plan-yapalim').addEventListener('click', () => {
    konfetiAt(30);
    ekranaGit('takvim');
  });

  $('#saat-secimi').addEventListener('change', (olay) => {
    plan.saat = olay.target.value;
    plan.saatEtiket = olay.target.selectedOptions[0].textContent.trim();
    takvimDurumuGuncelle();
  });

  $('#ay-onceki').addEventListener('click', () => {
    gosterilenAy = new Date(gosterilenAy.getFullYear(), gosterilenAy.getMonth() - 1, 1);
    takvimCiz();
  });

  $('#ay-sonraki').addEventListener('click', () => {
    gosterilenAy = new Date(gosterilenAy.getFullYear(), gosterilenAy.getMonth() + 1, 1);
    takvimCiz();
  });

  $('#btn-takvim-ileri').addEventListener('click', () => {
    if (!plan.tarih) return;
    olayGonder('tarih', {
      tarih: isoTarih(plan.tarih),
      saat: plan.saat,
      saatEtiket: plan.saatEtiket,
    });
    ekranaGit('aktivite');
  });

  $('#not-alani').addEventListener('input', (olay) => {
    plan.not = olay.target.value.trim();
  });

  $('#btn-plani-tamamla').addEventListener('click', () => {
    if (!plan.aktivite) return;
    olayGonder('aktivite', {
      aktivite: plan.aktivite.anahtar,
      aktiviteEtiket: plan.aktivite.etiket,
      not: plan.not,
    });
    olayGonder('tamamlandi');
    ozetiDoldur();
    ekranaGit('ozet');
    konfetiAt(80);
    aiGorseliIste(); // seçilen aktiviteye göre "birlikte" fotoğrafımızı üret
  });

  $('#btn-kopyala').addEventListener('click', async () => {
    const dugme = $('#btn-kopyala');
    const oldu = await panoyaKopyala(planMetni());
    dugme.querySelector('span:last-child').textContent = oldu ? 'Kopyalandı! 💝' : 'Kopyalanamadı 😢';
    dugme.querySelector('.material-symbols-outlined').textContent = oldu ? 'check_circle' : 'error';
    if (oldu) konfetiAt(25);
    setTimeout(() => {
      dugme.querySelector('span:last-child').textContent = 'Planı Kopyala & Bana At 📱';
      dugme.querySelector('.material-symbols-outlined').textContent = 'content_copy';
    }, 2200);
  });

  $('#btn-bastan').addEventListener('click', () => {
    plan.tarih = null;
    plan.aktivite = null;
    plan.mekan = null;
    plan.not = '';
    $('#not-alani').value = '';
    $$('#aktivite-listesi .selectable-card').forEach((kart) => {
      kart.classList.remove('selected');
      kart.setAttribute('aria-pressed', 'false');
    });
    gosterilenAy = new Date(bugun.getFullYear(), bugun.getMonth(), 1);
    takvimCiz();
    takvimDurumuGuncelle();
    aktiviteDurumuGuncelle();
    ekranaGit('takvim');
  });

  // Keşfet ekranındaki öneri kartları
  $$('[data-mekan]').forEach((dugme) => {
    dugme.addEventListener('click', () => {
      plan.mekan = dugme.dataset.mekan;
      const aktivite = AKTIVITELER.find((a) => a.anahtar === dugme.dataset.aktivite);
      if (aktivite) {
        plan.aktivite = aktivite;
        const kart = $(`#aktivite-listesi [data-anahtar="${aktivite.anahtar}"]`);
        $$('#aktivite-listesi .selectable-card').forEach((oge) => {
          oge.classList.toggle('selected', oge === kart);
          oge.setAttribute('aria-pressed', String(oge === kart));
        });
        aktiviteDurumuGuncelle();
      }
      olayGonder('mekan', { mekan: plan.mekan });
      balonGoster(`${plan.mekan} seçildi 💕`);
      ekranaGit(plan.tarih ? 'aktivite' : 'takvim');
    });
  });

  $$('.nav-item').forEach((oge) => {
    oge.addEventListener('click', () => {
      if (oge.dataset.hedef === 'profil') return balonGoster('Profil yakında ✨');
      ekranaGit(oge.dataset.hedef);
    });
  });
}

/* ─────────────────────────── başlangıç ─────────────────────────── */

async function baslat() {
  ilerlemeCiz();
  takvimCiz();
  takvimDurumuGuncelle();
  aktiviteleriCiz();
  aktiviteDurumuGuncelle();
  kacanButonuKur();
  olaylariBagla();
  menuVurgula('teklif');

  if (!AZ_HAREKET) setInterval(ucanKalp, 900);

  if (ONIZLEME) {
    $('#selamlama').textContent = 'Selam! ☕✨';
    return;
  }

  davet = await davetiYukle();
  if (!davet) {
    balonGoster('Bu davet bulunamadı 💔', 6000);
    return;
  }

  kisisellestir(davet);
  olayGonder('goruldu');
  durumuGeriYukle(davet);
}

document.addEventListener('DOMContentLoaded', baslat);
