# 💌 Buluşalım

Kişiselleştirilmiş ve etkileşimli buluşma davet platformu. Admin bir Instagram profili girer,
sistem benzersiz bir davet linki üretir; karşı taraf linki açtığında kaçan butonlu, aşamalı
planlama akışını görür ve verdiği cevaplar canlı olarak admin paneline düşer.

Arayüz Google Stitch'te üretilen `stitch_tatl_bulu_ma_planlay_c/` ekranlarından ve
`design.md` tasarım sisteminden türetildi.

---

## Kurulum

Gereken tek şey **Node.js 18.17+**.

```bash
npm install
npm start
```

### Yapay zekâ (isteğe bağlı ama tavsiye edilir)

Ortak fotoğrafı üretebilmek için bir Gemini anahtarı gerekiyor:

1. https://aistudio.google.com/apikey adresinden anahtar al.
2. `.env.example` dosyasını `.env` adıyla kopyala.
3. `GEMINI_API_KEY=...` satırına anahtarını yapıştır.
4. Sunucuyu yeniden başlat.

Anahtar yoksa uygulamanın geri kalanı sorunsuz çalışır; yalnızca ortak fotoğraf
kartı hiç görünmez. Panelin üstündeki satır anahtarın okunup okunmadığını söyler.

> ⚠️ **Faturalandırma şart.** Gemini'nin görsel üreten modellerinde ücretsiz katman
> **yok** (`free_tier_requests, limit: 0`). Anahtar geçerli olsa ve metin modelleri
> çalışsa bile, faturalandırma açık değilse görsel isteği `429` döner. Açmak için:
> https://aistudio.google.com/apikey → anahtarın projesini seç → **Set up billing**.
>
> Kullanılabilir görsel modelleri: `gemini-2.5-flash-image` (varsayılan),
> `gemini-3.1-flash-image`, `gemini-3.1-flash-lite-image` (en ucuz),
> `gemini-3-pro-image` (en kaliteli). Değiştirmek için `.env` içine
> `GEMINI_MODEL=...` yaz.

| Adres | Ne |
| --- | --- |
| `http://localhost:3000/` | Yönetici paneli |
| `http://localhost:3000/invite/<id>` | Kişiselleştirilmiş davet ekranı |
| `http://localhost:3000/onizleme` | Davet akışının veritabanına yazmayan demo hâli |

Geliştirirken otomatik yeniden başlatma için: `npm run dev`

---

## Klasör yapısı

```
project1/
├─ server/
│  ├─ index.js        Express uygulaması ve tüm uç noktalar
│  ├─ db.js           Bağımlılıksız JSON veritabanı (data/db.json)
│  ├─ instagram.js    Üç kademeli profil çekme zinciri
│  └─ gemini.js       İstem şablonu + Gemini görsel üretimi
├─ public/
│  ├─ admin.html      Yönetici paneli
│  ├─ invite.html     Davet akışının 6 ekranı + Keşfet
│  ├─ 404.html
│  └─ assets/
│     ├─ theme.js     design.md'den türetilen Tailwind tokenları
│     ├─ styles.css   Tailwind ile ifade edilemeyen detaylar
│     ├─ invite.js    Akış mantığı, takvim, kaçan buton, efektler
│     └─ admin.js     Profil arama, link üretimi, görsel yükleme, canlı takip
├─ .env               GEMINI_API_KEY (git'e girmez, .env.example'dan kopyala)
├─ data/              db.json, avatarlar ve yüklenen görseller (git'e girmez)
├─ design.md          Tasarım sistemi
└─ stitch_.../        Stitch'in ham HTML çıktıları (referans)
```

---

## Davet akışı

| # | Ekran | Ne yapar |
| --- | --- | --- |
| 1 | **Teklif** | Instagram avatarı + ismiyle kişiselleştirilmiş karşılama. "Evet" ve kaçan "Hayır" butonu. |
| 2 | **Eşleşme** | İki tarafın fotoğrafı yanlardan kayıp ortada kalp patlar: "Derya 💘 Mert". |
| 3 | **Kutlama** | Konfeti + "Yok artık, GERÇEKTEN Mİ?!" tepkisi ve yüklenen fotoğraflardan dönen kolaj. |
| 4 | **Takvim** | Gerçek çalışan takvim (geçmiş günler kapalı) + saat aralığı seçimi. |
| 5 | **Aktivite** | Kahve & Tatlı / Pizza / Burger / Yürüyüş / Sohbet + isteğe bağlı not. |
| 6 | **Özet** | Seçimlerin özeti, geri sayım, panoya kopyalama ve yapay zekâ ile üretilen ortak fotoğraf. |
| + | **Keşfet** | Stitch çıktısındaki mekân önerileri; seçim yapınca akışa geri döner. |

**Arka plan:** her ekranın arkasında 7 balon — kalp ve yuvarlak maskeler içinde
fotoğraflar — ekranı çaprazlama kat ederek süzülür (tur başına 7,5–12 sn) ve
1,5 saniyede bir fotoğraflarını değiştirir. Kaynak havuz iki tarafın Instagram avatarı,
panelden yüklenen görseller ve üretilen yapay zekâ fotoğraflarından oluşur. Hiç fotoğraf
yoksa katman boş kalır, tasarım bozulmaz. `prefers-reduced-motion` açıksa balonlar
sabit durur.

**Kaçan buton:** masaüstünde `mouseover` ve `focus`, mobilde `touchstart` ile tepki verir;
`click` de yakalandığı için hiçbir koşulda basılamaz. Işınlanmak yerine 70–150px'lik kısa
adımlarla sağa/sola/yukarı/aşağı veya çapraz kayar; ekran dışına taşmaz ve "Evet" butonunun
üstünü kapatmaz. Kaç kez kaçtığı sayılır ve admin panelinde rozet olarak görünür.

**Yenilemeye dayanıklı:** sayfa yenilenirse sunucudaki `durum` alanına bakılarak kullanıcı
kaldığı adıma geri konur.

---

## API

| Yöntem | Yol | Açıklama |
| --- | --- | --- |
| `POST` | `/api/instagram/lookup` | `{ profil }` → kullanıcı adı, isim, avatar |
| `GET` | `/api/avatar?src=` | Instagram CDN görselleri için vekil sunucu (host allowlist'li) |
| `GET` | `/api/invites` | Tüm davetler (panel) |
| `POST` | `/api/invites` | Yeni davet + link üretir |
| `GET` | `/api/invites/:id` | Tek davet, olay geçmişiyle |
| `DELETE` | `/api/invites/:id` | Daveti siler |
| `GET` | `/api/invites/:id/public` | Davet ekranının gördüğü sınırlı görünüm |
| `POST` | `/api/invites/:id/olay` | `goruldu`, `kacis`, `kabul`, `tarih`, `mekan`, `aktivite`, `tamamlandi` |
| `POST` | `/api/invites/:id/gorsel` | `{ dosyalar: [dataURL], rol }` → galeriye ekler (JPG/PNG/WebP, en fazla 12 adet) |
| `DELETE` | `/api/invites/:id/gorsel?yol=` | Tek görseli siler |
| `POST` | `/api/invites/:id/gorsel-rol` | `{ yol, rol }` → referans ↔ arka plan |
| `POST` | `/api/invites/:id/ai-gorsel` | `{ aktivite }` → o ortam için üretimi başlatır, hemen `202` döner |
| `POST` | `/api/invites/:id/ai-gorsel-hepsi` | Eksik ortamların hepsini sırayla üretir |
| `GET` | `/api/durum` | Gemini anahtarı okundu mu, hangi model kullanılıyor |

Panel her 3 saniyede bir `/api/invites` uç noktasını yoklar; veri değişmediyse DOM'a
dokunmaz.

---

## Ortak fotoğraf nasıl üretiliyor?

**Her ortam için ayrı bir görsel tutulur.** Beş ortamın (kahve / pizza / burger /
yürüyüş / sohbet) her biri kendi durumunu taşır:

```
davet.yapayZeka.ortamlar = {
  kahve:   { durum: 'hazir', gorsel: '/yuklenen/<id>/ai-kahve-x9k2p.png', ... },
  pizza:   { durum: 'yok',   gorsel: null, ... },
  ...
}
```

Panelde her ortamın kendi satırı ve **Üret** düğmesi var; **Eksikleri üret** hepsini
sırayla (biri bitmeden diğeri başlamadan) üretir. Böylece kız hangi aktiviteyi seçerse
seçsin, ona uygun fotoğraf **anında** çıkar — beklemez.

Kız planı tamamladığında davet ekranı önce seçtiği ortamın görselinin hazır olup
olmadığına bakar; hazırsa doğrudan gösterir, değilse o ortam için üretimi tetikleyip
sonucu yoklar.

Üretimde sunucu:

1. **İki yüz referansı seçer** — sırayla: panelde "referans" işaretlenen görseller →
   Instagram avatarları → kalan görseller. İki fotoğraf bulunamazsa istek `400` döner.
2. `server/gemini.js` içindeki istem şablonundaki `{{ORTAM}}`, `{{AKTİVİTE}}`,
   `{{ORTAM_DETAYI}}`, `{{ISIK}}` ve `{{ARKA_PLAN}}` alanlarını **o ortamın** tanımıyla doldurur.
3. İsteği arka planda çalıştırır — üretim 30–90 saniye sürebildiği için HTTP isteği
   beklemez, durum `uretiliyor → hazir | hata` şeklinde ilerler.
4. Sonuç `data/yuklenen/<id>/ai-<ortam>-*.png` altına iner; hem özet ekranında hem de
   arka plan balonlarında görünür.

Yeni bir ortam eklemek için `server/gemini.js` içindeki `ORTAMLAR` nesnesine kayıt ekle,
`server/db.js` içindeki `ORTAM_ANAHTARLARI` ve `public/assets/admin.js` içindeki
`ORTAMLAR` listesine de aynı anahtarı yaz.

### Görsel rolleri

Panelden yüklenen her görselin bir rolü vardır:

| Rol | Ne işe yarar |
| --- | --- |
| **👤 Referans** | Yapay zekâya yüz örneği olarak gider. En fazla 2 tane. Net portre olmalı. |
| **Arka plan** | Yalnızca davet ekranının arka planındaki kalp/daire balonlarında döner. |

Kutucuğun üstündeki rozete tıklayarak rolü değiştirebilirsin. Referanslar arka planda da
görünür — rol yalnızca yapay zekânın hangi fotoğrafları örnek alacağını belirler.

---

## Instagram entegrasyonu hakkında

Instagram, giriş yapmamış istekleri agresif biçimde engelliyor. `server/instagram.js`
sırayla üç yol dener:

1. **`web_profile_info` JSON uç noktası** — isim + kullanıcı adı + HD avatar.
   En iyi sonuç bu, ama IP kolayca `429` (hız sınırı) yiyor.
2. **`og:` meta etiketleri, crawler user-agent'ı ile.** Instagram normal tarayıcılara
   giriş duvarı gösterse bile link önizlemesi üreten botlara (`facebookexternalhit`)
   og etiketlerini açıyor — 429 yerken çalışan yol budur. Tek dezavantajı avatarın
   `100x100` gelmesi; URL imzalı olduğu için büyütülemiyor.
3. **`unavatar.io`** — yalnızca avatar. Yanıtın gerçekten görsel olduğu doğrulanır,
   servis kapalıysa (403/404) atlanır.

Üçü de tutmazsa panel açık bir uyarı gösterir (`429` ise ayrı metin) ve **isim elle
girilebilir**; davet oluşturmak için Instagram'ın yanıt vermesi şart değil. Çekilen avatar
davet oluşturulurken `data/avatars/` altına indirilir, böylece link ömrü CDN'e bağlı kalmaz.

Uç noktayı yormamak için IP başına 2 saniyelik bir gecikme uygulanır.

> **Yapay zekâ için not:** 2. yoldan gelen `100x100` avatar yüz referansı olarak zayıf.
> Bu yüzden ortak fotoğraf üretilirken **panelden yüklenen ilk iki görsel** avatarlardan
> önce gelir. İyi sonuç istiyorsan her iki kişinin net birer portresini yükle.

---

## Bilinmesi gerekenler

- Stitch çıktısındaki dekoratif fotoğraflar hâlâ Google'ın `lh3.googleusercontent.com`
  adreslerinden geliyor. Kalıcı olmaları gerekiyorsa indirip `public/assets/` altına
  taşımak gerekir.
- Tailwind CDN üzerinden yükleniyor (Stitch çıktısıyla aynı kurulum), yani internet bağlantısı
  gerekir ve konsolda üretim uyarısı görünür. Kalıcı bir dağıtım için Tailwind'i derlemek
  gerekir.
- Kimlik doğrulama yok: panele erişebilen herkes davetleri görebilir. Yalnızca yerel
  kullanım için tasarlandı.
