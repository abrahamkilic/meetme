/** Yönetici paneli — davet üretimi ve canlı cevap takibi. */

const $ = (secici, kok = document) => kok.querySelector(secici);
const $$ = (secici, kok = document) => [...kok.querySelectorAll(secici)];

const YENILEME_ARALIGI = 3000;

const AKTIVITE_IKON = {
  kahve: 'local_cafe',
  pizza: 'local_pizza',
  burger: 'lunch_dining',
  yuruyus: 'icecream',
  sohbet: 'forum',
};

/** Yapay zekâ istemindeki ortam tanımlarının panel karşılıkları (server/gemini.js ile aynı anahtarlar). */
const ORTAMLAR = [
  { anahtar: 'kahve', etiket: '☕ Butik kafe — kahve & tatlı' },
  { anahtar: 'pizza', etiket: '🍕 İtalyan pizzacı' },
  { anahtar: 'burger', etiket: '🍔 Retro burger dükkânı' },
  { anahtar: 'yuruyus', etiket: '🍦 Sahil parkı — dondurmalı yürüyüş' },
  { anahtar: 'sohbet', etiket: '🌆 Teras kafe — uzun sohbet' },
];

const DURUMLAR = {
  bekliyor: { etiket: 'Link açılmadı', renk: 'bg-surface-container-high text-on-surface-variant', ikon: 'schedule' },
  goruldu: { etiket: 'Görüldü', renk: 'bg-secondary-container text-on-secondary-container', ikon: 'visibility' },
  kabul: { etiket: 'Kabul etti! 💕', renk: 'bg-primary-container text-on-primary-container', ikon: 'favorite' },
  tamamlandi: { etiket: 'Plan hazır 🎉', renk: 'bg-tertiary-container text-on-tertiary-container', ikon: 'task_alt' },
};

let secilenProfil = null; // onun profili
let benimProfilim = null; // senin profilin
let sonImza = '';
let yuklemeHedefi = null; // "Görsel yükle"ye basılan davetin id'si
let yuklemeRolu = 'arkaplan'; // o yüklemenin rolü
let yapayZekaAcik = false;

/* Yüklenen fotoğrafları küçültme sınırları — telefon fotoğrafları 8 MB olabiliyor. */
const EN_UZUN_KENAR = 1280;
const JPEG_KALITE = 0.86;

/* ─────────────────────────── yardımcılar ─────────────────────────── */

let balonZamanlayici;
function balonGoster(mesaj, sure = 2200) {
  const balon = $('#balon');
  balon.textContent = mesaj;
  balon.classList.remove('opacity-0');
  clearTimeout(balonZamanlayici);
  balonZamanlayici = setTimeout(() => balon.classList.add('opacity-0'), sure);
}

async function panoyaKopyala(metin) {
  try {
    await navigator.clipboard.writeText(metin);
    return true;
  } catch {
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

async function api(yol, secenekler = {}) {
  const cevap = await fetch(yol, {
    headers: secenekler.body ? { 'content-type': 'application/json' } : undefined,
    ...secenekler,
  });
  if (cevap.status === 204) return null;
  const govde = await cevap.json().catch(() => ({}));
  if (!cevap.ok) throw new Error(govde.hata || `İstek başarısız (${cevap.status})`);
  return govde;
}

function zamanMetni(isoMetin) {
  if (!isoMetin) return '—';
  const tarih = new Date(isoMetin);
  const fark = Math.round((Date.now() - tarih) / 1000);
  if (fark < 60) return 'az önce';
  if (fark < 3600) return `${Math.floor(fark / 60)} dk önce`;
  if (fark < 86400) return `${Math.floor(fark / 3600)} sa önce`;
  return tarih.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
}

function tarihMetni(isoGun) {
  if (!isoGun) return null;
  const [yil, ay, gun] = isoGun.split('-').map(Number);
  return new Date(yil, ay - 1, gun).toLocaleDateString('tr-TR', {
    day: 'numeric',
    month: 'long',
    weekday: 'long',
  });
}

const kacis = (metin) =>
  String(metin ?? '').replace(/[&<>"']/g, (k) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[k]);

function davetLinki(id) {
  return `${location.origin}/invite/${id}`;
}

/** Diske inen avatarlar doğrudan; dış CDN adresleri vekil sunucu üzerinden. */
function avatarUrl(adres) {
  if (!adres) return '';
  return adres.startsWith('/') ? adres : `/api/avatar?src=${encodeURIComponent(adres)}`;
}

/* ─────────────────────────── profil arama ─────────────────────────── */

function onizlemeyiGuncelle(profil) {
  const gorsel = $('#onizleme-avatar');
  const yedek = $('#onizleme-yedek');

  if (profil?.onizlemeAvatar || profil?.avatar) {
    gorsel.src = profil.onizlemeAvatar || profil.avatar;
    gorsel.onload = () => {
      gorsel.classList.remove('hidden');
      yedek.classList.add('hidden');
    };
    gorsel.onerror = () => {
      gorsel.classList.add('hidden');
      yedek.classList.remove('hidden');
    };
  } else {
    gorsel.classList.add('hidden');
    yedek.classList.remove('hidden');
  }

  $('#onizleme-ad').textContent = profil?.adSoyad || 'Henüz profil yok';
  $('#onizleme-kullanici').textContent = profil?.kullaniciAdi ? `@${profil.kullaniciAdi}` : '@—';

  const kaynakRozeti = $('#onizleme-kaynak');
  if (profil?.kaynak) {
    const etiketler = {
      'instagram-api': 'Instagram API',
      'instagram-meta': 'Instagram sayfası',
      unavatar: 'Yedek servis',
      manuel: 'Elle girildi',
    };
    kaynakRozeti.textContent = etiketler[profil.kaynak] || profil.kaynak;
    kaynakRozeti.classList.remove('hidden');
  } else {
    kaynakRozeti.classList.add('hidden');
  }
}

/** Senin (gönderenin) önizlemesi. */
function benimOnizlememiGuncelle(profil) {
  const gorsel = $('#ben-onizleme-avatar');
  const yedek = $('#ben-onizleme-yedek');

  if (profil?.onizlemeAvatar || profil?.avatar) {
    gorsel.src = profil.onizlemeAvatar || profil.avatar;
    gorsel.onload = () => {
      gorsel.classList.remove('hidden');
      yedek.classList.add('hidden');
    };
    gorsel.onerror = () => {
      gorsel.classList.add('hidden');
      yedek.classList.remove('hidden');
    };
  } else {
    gorsel.classList.add('hidden');
    yedek.classList.remove('hidden');
  }

  const ad = profil?.adSoyad || profil?.kullaniciAdi;
  $('#ben-onizleme-ad').textContent = ad ? `Sen: ${ad}` : 'Sen: —';
}

function olusturDugmesiniGuncelle() {
  const ad = $('#ad-girdi').value.trim();
  const hazir = Boolean(secilenProfil?.kullaniciAdi || ad);
  $('#btn-olustur').disabled = !hazir;

  if (!hazir) {
    $('#olustur-ipucu').textContent = 'Önce bir profil getir ya da ismi elle yaz.';
  } else if (!benimProfilim?.avatar) {
    $('#olustur-ipucu').textContent =
      'İpucu: kendi Instagram’ını da getirirsen eşleşme ekranı ve yapay zekâ fotoğrafı çalışır.';
  } else {
    $('#olustur-ipucu').textContent = 'Her şey hazır — link oluşturduktan sonra listeden takip et.';
  }
}

/**
 * @param {'hedef'|'ben'} taraf
 */
async function profilAra(taraf = 'hedef') {
  const hedefMi = taraf === 'hedef';
  const girdi = $(hedefMi ? '#ig-girdi' : '#ben-ig-girdi').value.trim();
  if (!girdi) return balonGoster('Önce bir profil linki yaz 🙂');

  const dugme = $(hedefMi ? '#btn-ara' : '#btn-ben-ara');
  const durum = $(hedefMi ? '#ara-durum' : '#ben-ara-durum');
  dugme.disabled = true;
  durum.classList.remove('hidden', 'text-error');
  durum.textContent = 'Instagram’a bakılıyor…';

  try {
    const profil = await api('/api/instagram/lookup', {
      method: 'POST',
      body: JSON.stringify({ profil: girdi }),
    });

    if (hedefMi) {
      secilenProfil = profil;
      onizlemeyiGuncelle(profil);
      if (!$('#ad-girdi').value.trim()) $('#ad-girdi').value = profil.adSoyad || '';
    } else {
      benimProfilim = profil;
      benimOnizlememiGuncelle(profil);
      if (!$('#gonderen-girdi').value.trim()) $('#gonderen-girdi').value = profil.adSoyad || '';
    }

    durum.textContent = profil.uyari || 'Profil bulundu ✨';
    durum.classList.toggle('text-error', Boolean(profil.uyari));
  } catch (hata) {
    if (hedefMi) {
      secilenProfil = null;
      onizlemeyiGuncelle(null);
    } else {
      benimProfilim = null;
      benimOnizlememiGuncelle(null);
    }
    durum.textContent = `${hata.message} — bilgileri elle de girebilirsin.`;
    durum.classList.add('text-error');
  } finally {
    dugme.disabled = false;
    olusturDugmesiniGuncelle();
  }
}

/* ─────────────────────────── davet oluşturma ─────────────────────────── */

async function davetOlustur() {
  const dugme = $('#btn-olustur');
  dugme.disabled = true;

  try {
    const davet = await api('/api/invites', {
      method: 'POST',
      body: JSON.stringify({
        kullaniciAdi: secilenProfil?.kullaniciAdi || '',
        adSoyad: $('#ad-girdi').value.trim() || secilenProfil?.adSoyad || '',
        avatar: secilenProfil?.avatar || '',
        profilUrl: secilenProfil?.profilUrl || '',
        kaynak: secilenProfil?.kaynak || 'manuel',
        gonderenAdi: $('#gonderen-girdi').value.trim(),
        gonderenKullaniciAdi: benimProfilim?.kullaniciAdi || '',
        gonderenAvatar: benimProfilim?.avatar || '',
        gonderenProfilUrl: benimProfilim?.profilUrl || '',
        gonderenKaynak: benimProfilim?.kaynak || 'manuel',
      }),
    });

    const link = davetLinki(davet.id);
    $('#uretilen-link').value = link;
    $('#link-ac').href = link;
    $('#link-kutusu').classList.remove('hidden');

    await panoyaKopyala(link);
    balonGoster('Link oluşturuldu ve kopyalandı 💌');

    $('#ig-girdi').value = '';
    $('#ad-girdi').value = '';
    secilenProfil = null;
    onizlemeyiGuncelle(null);
    $('#ara-durum').classList.add('hidden');
    // Kendi profilini bırakıyoruz — çoğunlukla aynı kişi arka arkaya davet üretiyor.

    await listeyiYenile(true);
  } catch (hata) {
    balonGoster(hata.message, 4000);
  } finally {
    olusturDugmesiniGuncelle();
  }
}

/* ─────────────────────────── liste ─────────────────────────── */

function cevapSatiri(ikon, etiket, deger) {
  return `
    <div class="flex items-center gap-2">
      <span class="material-symbols-outlined text-lg text-primary shrink-0">${ikon}</span>
      <span class="font-label-sm text-label-sm text-on-surface-variant shrink-0">${etiket}</span>
      <span class="font-body-md text-body-md text-on-surface truncate">${kacis(deger)}</span>
    </div>`;
}

/** Tek bir galeri kutucuğu — rol rozeti + silme düğmesi. */
function galeriKutusu(davetId, kayit) {
  const referansMi = kayit.rol === 'referans';
  const yol = kacis(kayit.yol);

  return `
    <div class="relative w-20 h-20 shrink-0 rounded-md overflow-hidden group
                border-2 ${referansMi ? 'border-primary' : 'border-surface-container-high'}">
      <img src="${yol}" alt="" class="w-full h-full object-cover" loading="lazy" />

      <button class="absolute top-0 left-0 right-0 py-0.5 font-label-sm text-[11px] leading-tight text-center
                     ${referansMi ? 'bg-primary text-on-primary' : 'bg-black/45 text-white'}"
              data-rol="${davetId}" data-yol="${yol}" data-yeni-rol="${referansMi ? 'arkaplan' : 'referans'}"
              title="${referansMi ? 'Arka plana çevir' : 'Yüz referansı yap'}">
        ${referansMi ? '👤 Referans' : 'Arka plan'}
      </button>

      <button class="absolute bottom-0 right-0 w-7 h-7 bg-black/55 text-white opacity-0 group-hover:opacity-100 focus:opacity-100
                     transition-opacity flex items-center justify-center rounded-tl-md"
              data-gorsel-sil="${davetId}" data-yol="${yol}" title="Görseli sil" aria-label="Görseli sil">
        <span class="material-symbols-outlined text-base">delete</span>
      </button>
    </div>`;
}

/** Galeri şeridi — yüz referansları ve arka plan görselleri ayrı ayrı. */
function galeriSeridi(davet) {
  const galeri = davet.galeri || [];
  const referanslar = galeri.filter((g) => g.rol === 'referans');
  const arkaPlanlar = galeri.filter((g) => g.rol !== 'referans');

  const grup = (baslik, liste, bosMetin) => `
    <div class="space-y-1">
      <p class="font-label-sm text-[11px] uppercase tracking-wider text-on-surface-variant/70">${baslik}</p>
      ${liste.length
        ? `<div class="flex gap-2 overflow-x-auto pb-1">${liste.map((k) => galeriKutusu(davet.id, k)).join('')}</div>`
        : `<p class="font-label-sm text-label-sm text-on-surface-variant/60">${bosMetin}</p>`}
    </div>`;

  return `
    <div class="pt-2 border-t border-outline-variant/40 space-y-3">
      <div class="flex items-center justify-between gap-2 flex-wrap">
        <p class="font-label-sm text-label-sm text-on-surface-variant">
          Fotoğraflar ${galeri.length ? `(${galeri.length}/12)` : ''}
        </p>
        <div class="flex gap-2">
          <button class="bouncy bg-primary-container text-on-primary-container px-3 py-1.5 rounded-full font-label-sm text-label-sm flex items-center gap-1"
                  data-yukle="${davet.id}" data-rol-yeni="referans">
            <span class="material-symbols-outlined text-base">face</span> Yüz referansı
          </button>
          <button class="bouncy border-2 border-primary text-primary px-3 py-1.5 rounded-full font-label-sm text-label-sm flex items-center gap-1"
                  data-yukle="${davet.id}" data-rol-yeni="arkaplan">
            <span class="material-symbols-outlined text-base">add_photo_alternate</span> Arka plan
          </button>
        </div>
      </div>

      ${grup(
        `Yüz referansı (${referanslar.length}/2)`,
        referanslar,
        'Yapay zekânın kimlikleri koruyabilmesi için iki net portre ekle — biri o, biri sen.',
      )}
      ${grup(
        'Arka plan görselleri',
        arkaPlanlar,
        'Davet ekranının arka planında kalpler ve dairelerin içinde dönecek fotoğraflar.',
      )}

      <p class="font-label-sm text-label-sm text-on-surface-variant/60">
        Rozete tıklayarak bir fotoğrafı referans ↔ arka plan arasında taşıyabilirsin.
        Referanslar da arka planda görünür.
      </p>
    </div>`;
}

/** Tek bir ortamın satırı: küçük önizleme + durum + üret düğmesi. */
function ortamSatiri(davet, ortam) {
  const kayit = davet.yapayZeka?.ortamlar?.[ortam.anahtar] || { durum: 'yok' };
  const onunSectigi = davet.cevap?.aktivite === ortam.anahtar;

  const onizleme =
    kayit.durum === 'hazir' && kayit.gorsel
      ? `<a href="${kacis(kayit.gorsel)}" target="_blank" rel="noopener"
            class="block w-14 h-14 shrink-0 rounded-md overflow-hidden border-2 border-tertiary-container">
           <img src="${kacis(kayit.gorsel)}" alt="${kacis(ortam.etiket)} için üretilen fotoğraf"
                class="w-full h-full object-cover" loading="lazy" />
         </a>`
      : kayit.durum === 'uretiliyor'
        ? '<div class="ai-iskelet w-14 h-14 shrink-0 rounded-md"></div>'
        : `<div class="w-14 h-14 shrink-0 rounded-md bg-surface-container-low border-2 border-dashed border-outline-variant/60
                      flex items-center justify-center text-on-surface-variant/40">
             <span class="material-symbols-outlined text-lg">image</span>
           </div>`;

  const durumMetni =
    kayit.durum === 'hazir'
      ? '<span class="text-tertiary">Hazır 🎨</span>'
      : kayit.durum === 'uretiliyor'
        ? '<span class="text-primary">Üretiliyor…</span>'
        : kayit.durum === 'hata'
          ? `<span class="text-error">${kacis((kayit.hata || 'Üretilemedi.').slice(0, 110))}</span>`
          : '<span class="text-on-surface-variant/50">Henüz üretilmedi</span>';

  return `
    <div class="flex items-center gap-3 ${onunSectigi ? 'bg-primary-container/25 -mx-2 px-2 py-1 rounded-md' : ''}">
      ${onizleme}
      <div class="flex-grow min-w-0">
        <p class="font-label-sm text-label-sm text-on-surface truncate">
          ${ortam.etiket}${onunSectigi ? ' <span class="text-primary">· onun seçtiği</span>' : ''}
        </p>
        <p class="font-label-sm text-[11px] leading-tight">${durumMetni}</p>
      </div>
      <button class="bouncy shrink-0 w-9 h-9 rounded-full flex items-center justify-center
                     ${yapayZekaAcik ? 'bg-tertiary-container text-on-tertiary-container' : 'bg-surface-container-high text-on-surface-variant/50 cursor-not-allowed'}"
              data-ai="${davet.id}" data-ortam="${ortam.anahtar}" ${yapayZekaAcik ? '' : 'disabled'}
              title="${kayit.durum === 'hazir' ? 'Yeniden üret' : 'Bu ortam için üret'}"
              aria-label="${kacis(ortam.etiket)} için üret">
        <span class="material-symbols-outlined text-lg">${kayit.durum === 'hazir' ? 'refresh' : 'auto_awesome'}</span>
      </button>
    </div>`;
}

/** Yapay zekâ bölümü — beş ortamın her biri için ayrı görsel. */
function yapayZekaBolumu(davet) {
  const ortamlar = davet.yapayZeka?.ortamlar || {};
  const hazirSayisi = ORTAMLAR.filter((o) => ortamlar[o.anahtar]?.durum === 'hazir').length;
  const calisiyor = ORTAMLAR.some((o) => ortamlar[o.anahtar]?.durum === 'uretiliyor');

  return `
    <div class="pt-2 border-t border-outline-variant/40 space-y-2">
      <div class="flex items-center justify-between gap-2 flex-wrap">
        <p class="font-label-sm text-label-sm text-on-surface-variant">
          Ortama göre fotoğraflar · ${hazirSayisi}/${ORTAMLAR.length} hazır
        </p>
        <button class="bouncy px-3 py-1.5 rounded-full font-label-sm text-label-sm flex items-center gap-1
                       ${yapayZekaAcik && !calisiyor ? 'bg-tertiary text-on-tertiary' : 'bg-surface-container-high text-on-surface-variant/50 cursor-not-allowed'}"
                data-ai-hepsi="${davet.id}" ${yapayZekaAcik && !calisiyor ? '' : 'disabled'}>
          <span class="material-symbols-outlined text-base">auto_awesome_motion</span>
          ${calisiyor ? 'Üretiliyor…' : `Eksikleri üret (${ORTAMLAR.length - hazirSayisi})`}
        </button>
      </div>

      <div class="space-y-1.5">
        ${ORTAMLAR.map((o) => ortamSatiri(davet, o)).join('')}
      </div>

      <p class="font-label-sm text-label-sm text-on-surface-variant/60">
        Hepsini önceden üretirsen, o hangi aktiviteyi seçerse seçsin fotoğraf anında çıkar.
      </p>
    </div>`;
}

function davetKarti(davet) {
  const durum = DURUMLAR[davet.durum] || DURUMLAR.bekliyor;
  const cevap = davet.cevap || {};
  const ad = davet.hedef.adSoyad || davet.hedef.kullaniciAdi || 'İsimsiz';

  const avatar = davet.hedef.avatar
    ? `<img src="${kacis(avatarUrl(davet.hedef.avatar))}" alt="" class="w-full h-full object-cover" referrerpolicy="no-referrer" />`
    : '<span class="material-symbols-outlined text-primary">person</span>';

  const benimAvatarim = davet.gonderen?.avatar
    ? `<div class="w-8 h-8 rounded-full overflow-hidden border-2 border-surface-container-lowest -ml-3 bg-secondary-container shrink-0" title="Sen">
         <img src="${kacis(avatarUrl(davet.gonderen.avatar))}" alt="" class="w-full h-full object-cover" referrerpolicy="no-referrer" />
       </div>`
    : '';

  const satirlar = [
    cevap.tarih ? cevapSatiri('calendar_today', 'Tarih', tarihMetni(cevap.tarih)) : '',
    cevap.saat ? cevapSatiri('schedule', 'Saat', cevap.saatEtiket || cevap.saat) : '',
    cevap.aktiviteEtiket ? cevapSatiri(AKTIVITE_IKON[cevap.aktivite] || 'celebration', 'Aktivite', cevap.aktiviteEtiket) : '',
    cevap.mekan ? cevapSatiri('location_on', 'Mekân', cevap.mekan) : '',
    cevap.not ? cevapSatiri('sticky_note_2', 'Not', cevap.not) : '',
  ]
    .filter(Boolean)
    .join('');

  const kacisRozeti = cevap.kacisSayisi
    ? `<span class="px-3 py-1 rounded-full bg-error-container text-on-error-container font-label-sm text-label-sm">
         "Hayır" ${cevap.kacisSayisi} kez kaçtı 🏃
       </span>`
    : '';

  return `
    <article class="bg-surface-container-lowest rounded-lg p-6 kawaii-shadow border-2 border-surface-container-high flex flex-col gap-4" data-id="${davet.id}">
      <div class="flex items-start gap-4">
        <div class="flex items-center shrink-0">
          <div class="w-14 h-14 rounded-full bg-primary-container overflow-hidden flex items-center justify-center z-10">${avatar}</div>
          ${benimAvatarim}
        </div>
        <div class="flex-grow min-w-0">
          <p class="font-title-md text-title-md text-on-surface truncate">${kacis(ad)}</p>
          ${davet.hedef.kullaniciAdi
            ? `<a href="${kacis(davet.hedef.profilUrl || '#')}" target="_blank" rel="noopener"
                  class="font-label-sm text-label-sm text-on-surface-variant hover:text-primary transition-colors">@${kacis(davet.hedef.kullaniciAdi)}</a>`
            : ''}
        </div>
        <button class="w-9 h-9 shrink-0 flex items-center justify-center rounded-full text-on-surface-variant hover:bg-error-container hover:text-on-error-container transition-colors" data-sil="${davet.id}" title="Daveti sil" aria-label="Daveti sil">
          <span class="material-symbols-outlined text-lg">delete</span>
        </button>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <span class="inline-flex items-center gap-1 px-3 py-1 rounded-full font-label-sm text-label-sm ${durum.renk}">
          <span class="material-symbols-outlined text-base">${durum.ikon}</span> ${durum.etiket}
        </span>
        ${kacisRozeti}
      </div>

      ${satirlar ? `<div class="space-y-2 pt-2 border-t border-outline-variant/40">${satirlar}</div>` : ''}

      ${galeriSeridi(davet)}
      ${yapayZekaBolumu(davet)}

      <div class="flex items-center gap-2 mt-auto pt-2">
        <code class="flex-grow min-w-0 truncate px-3 py-2 bg-surface-container-low rounded-sm font-label-sm text-label-sm text-on-surface-variant">/invite/${davet.id}</code>
        <button class="bouncy w-10 h-10 shrink-0 flex items-center justify-center rounded-full bg-primary-container text-on-primary-container" data-link="${davet.id}" title="Linki kopyala" aria-label="Linki kopyala">
          <span class="material-symbols-outlined text-lg">content_copy</span>
        </button>
        <a class="bouncy w-10 h-10 shrink-0 flex items-center justify-center rounded-full border-2 border-primary text-primary" href="/invite/${davet.id}" target="_blank" rel="noopener" title="Daveti aç" aria-label="Daveti aç">
          <span class="material-symbols-outlined text-lg">open_in_new</span>
        </a>
      </div>

      <p class="font-label-sm text-label-sm text-on-surface-variant/70">
        Oluşturuldu ${zamanMetni(davet.olusturmaTarihi)}${
          cevap.tamamlanmaTarihi ? ` · Tamamlandı ${zamanMetni(cevap.tamamlanmaTarihi)}` : ''
        }
      </p>
    </article>`;
}

async function listeyiYenile(zorla = false) {
  try {
    const davetler = await api('/api/invites');
    $('#canli-nokta').classList.replace('bg-error', 'bg-tertiary');
    $('#canli-metin').textContent = 'Canlı';

    // Değişiklik yoksa DOM'a dokunma (kopyala düğmeleri, odak vs. bozulmasın).
    const imza = JSON.stringify(davetler.map((d) => [d.id, d.durum, d.cevap, d.galeri, d.yapayZeka]));
    if (!zorla && imza === sonImza) return;
    sonImza = imza;

    $('#davet-listesi').innerHTML = davetler.map(davetKarti).join('');
    $('#bos-durum').classList.toggle('hidden', davetler.length > 0);
  } catch {
    $('#canli-nokta').classList.replace('bg-tertiary', 'bg-error');
    $('#canli-metin').textContent = 'Bağlantı yok';
  }
}

/* ─────────────────────────── görsel yükleme ─────────────────────────── */

/**
 * Telefon fotoğrafları 8 MB olabiliyor; tarayıcıda küçültüp JPEG'e çeviriyoruz.
 * Hem yükleme hızlanıyor hem de Gemini'ye giden referans makul boyutta kalıyor.
 */
function dosyayiKucult(dosya) {
  return new Promise((coz, reddet) => {
    const okuyucu = new FileReader();
    okuyucu.onerror = () => reddet(new Error(`${dosya.name} okunamadı.`));
    okuyucu.onload = () => {
      const gorsel = new Image();
      gorsel.onerror = () => reddet(new Error(`${dosya.name} çözülemedi.`));
      gorsel.onload = () => {
        const olcek = Math.min(1, EN_UZUN_KENAR / Math.max(gorsel.width, gorsel.height));
        const tuval = document.createElement('canvas');
        tuval.width = Math.round(gorsel.width * olcek);
        tuval.height = Math.round(gorsel.height * olcek);
        const bicak = tuval.getContext('2d');
        bicak.drawImage(gorsel, 0, 0, tuval.width, tuval.height);
        coz(tuval.toDataURL('image/jpeg', JPEG_KALITE));
      };
      gorsel.src = okuyucu.result;
    };
    okuyucu.readAsDataURL(dosya);
  });
}

async function gorselleriYukle(davetId, dosyalar, rol = 'arkaplan') {
  if (!dosyalar.length) return;
  balonGoster(`${dosyalar.length} görsel hazırlanıyor…`, 4000);

  try {
    const kucultulmus = [];
    for (const dosya of dosyalar) {
      if (!dosya.type.startsWith('image/')) continue;
      kucultulmus.push(await dosyayiKucult(dosya));
    }
    if (!kucultulmus.length) return balonGoster('Görsel bulunamadı 🤔');

    const sonuc = await api(`/api/invites/${davetId}/gorsel`, {
      method: 'POST',
      body: JSON.stringify({ dosyalar: kucultulmus, rol }),
    });

    balonGoster(
      rol === 'referans'
        ? `${sonuc.eklenen.length} yüz referansı yüklendi 👤`
        : `${sonuc.eklenen.length} arka plan görseli yüklendi 📸`,
    );
    await listeyiYenile(true);
  } catch (hata) {
    balonGoster(hata.message, 4500);
  }
}

/* ─────────────────────────── olaylar ─────────────────────────── */

$('#btn-ara').addEventListener('click', () => profilAra('hedef'));
$('#ig-girdi').addEventListener('keydown', (olay) => {
  if (olay.key === 'Enter') profilAra('hedef');
});
$('#btn-ben-ara').addEventListener('click', () => profilAra('ben'));
$('#ben-ig-girdi').addEventListener('keydown', (olay) => {
  if (olay.key === 'Enter') profilAra('ben');
});

$('#dosya-secici').addEventListener('change', async (olay) => {
  const dosyalar = [...olay.target.files];
  olay.target.value = ''; // aynı dosya tekrar seçilebilsin
  if (yuklemeHedefi) await gorselleriYukle(yuklemeHedefi, dosyalar, yuklemeRolu);
});
$('#ad-girdi').addEventListener('input', olusturDugmesiniGuncelle);
$('#btn-olustur').addEventListener('click', davetOlustur);
$('#btn-yenile').addEventListener('click', () => listeyiYenile(true));

document.addEventListener('click', async (olay) => {
  const kopyalaHedef = olay.target.closest('[data-kopyala]');
  if (kopyalaHedef) {
    const oldu = await panoyaKopyala($(kopyalaHedef.dataset.kopyala).value);
    return balonGoster(oldu ? 'Kopyalandı 💌' : 'Kopyalanamadı 😢');
  }

  const linkDugmesi = olay.target.closest('[data-link]');
  if (linkDugmesi) {
    const oldu = await panoyaKopyala(davetLinki(linkDugmesi.dataset.link));
    return balonGoster(oldu ? 'Link kopyalandı 💌' : 'Kopyalanamadı 😢');
  }

  const yukleDugmesi = olay.target.closest('[data-yukle]');
  if (yukleDugmesi) {
    yuklemeHedefi = yukleDugmesi.dataset.yukle;
    yuklemeRolu = yukleDugmesi.dataset.rolYeni || 'arkaplan';
    return $('#dosya-secici').click();
  }

  const rolDugmesi = olay.target.closest('[data-rol]');
  if (rolDugmesi) {
    const { rol: id, yol, yeniRol } = rolDugmesi.dataset;
    try {
      await api(`/api/invites/${id}/gorsel-rol`, {
        method: 'POST',
        body: JSON.stringify({ yol, rol: yeniRol }),
      });
      await listeyiYenile(true);
    } catch (hata) {
      balonGoster(hata.message, 4000);
    }
    return;
  }

  const gorselSilDugmesi = olay.target.closest('[data-gorsel-sil]');
  if (gorselSilDugmesi) {
    const { gorselSil: id, yol } = gorselSilDugmesi.dataset;
    try {
      await api(`/api/invites/${id}/gorsel?yol=${encodeURIComponent(yol)}`, { method: 'DELETE' });
      balonGoster('Görsel silindi');
      await listeyiYenile(true);
    } catch (hata) {
      balonGoster(hata.message, 4000);
    }
    return;
  }

  const aiDugmesi = olay.target.closest('[data-ai]');
  if (aiDugmesi && !aiDugmesi.disabled) {
    const ortam = aiDugmesi.dataset.ortam;
    try {
      await api(`/api/invites/${aiDugmesi.dataset.ai}/ai-gorsel`, {
        method: 'POST',
        body: JSON.stringify({ aktivite: ortam }),
      });
      balonGoster('Gemini çizmeye başladı 🎨', 3000);
      await listeyiYenile(true);
    } catch (hata) {
      balonGoster(hata.message, 6000);
    }
    return;
  }

  const hepsiDugmesi = olay.target.closest('[data-ai-hepsi]');
  if (hepsiDugmesi && !hepsiDugmesi.disabled) {
    try {
      const sonuc = await api(`/api/invites/${hepsiDugmesi.dataset.aiHepsi}/ai-gorsel-hepsi`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      balonGoster(`${sonuc.kuyruk.length} ortam sırayla üretiliyor 🎨 Birkaç dakika sürebilir.`, 5000);
      await listeyiYenile(true);
    } catch (hata) {
      balonGoster(hata.message, 6000);
    }
    return;
  }

  const silDugmesi = olay.target.closest('[data-sil]');
  if (silDugmesi) {
    if (!confirm('Bu davet ve tüm cevapları silinsin mi?')) return;
    try {
      await api(`/api/invites/${silDugmesi.dataset.sil}`, { method: 'DELETE' });
      balonGoster('Davet silindi');
      await listeyiYenile(true);
    } catch (hata) {
      balonGoster(hata.message, 4000);
    }
  }
});

/* ─────────────────────────── başlangıç ─────────────────────────── */

async function sunucuDurumu() {
  const satir = $('#ai-durum-satiri');
  try {
    const durum = await api('/api/durum');
    yapayZekaAcik = Boolean(durum.yapayZeka);
    satir.classList.remove('hidden');
    if (yapayZekaAcik) {
      satir.textContent = `Yapay zekâ açık · ${durum.model}`;
      satir.className = 'font-label-sm text-label-sm mt-1 text-tertiary';
    } else {
      satir.textContent = 'Yapay zekâ kapalı — .env dosyasına GEMINI_API_KEY ekleyip sunucuyu yeniden başlat.';
      satir.className = 'font-label-sm text-label-sm mt-1 text-on-surface-variant';
    }
  } catch {
    satir.classList.add('hidden');
  }
}

onizlemeyiGuncelle(null);
benimOnizlememiGuncelle(null);
olusturDugmesiniGuncelle();
sunucuDurumu().then(() => listeyiYenile(true));
setInterval(listeyiYenile, YENILEME_ARALIGI);
