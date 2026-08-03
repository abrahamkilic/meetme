# Proje: Kişiselleştirilmiş & Etkileşimli Buluşma Davet Platformu

## Proje Özeti
Hem Masaüstü hem de Mobil uyumlu (responsive), eğlenceli ve sevimli bir "Buluşma / Kahve Teklifi" web uygulaması geliştiriyoruz. 
Proje 2 ana rolden oluşmaktadır:
1. **Yönetici Paneli (Erkek Tarafı / Admin):** Özel link oluşturma ve verilen yanıtları takip etme ekranı.
2. **Davet Ekranı (Kız Tarafı / Client):** Özel link ile girilen, kaçan butonlu ve aşamalı davet/planlama ekranı.

---

## Mimari & Teknoloji Yığını (Local Development)
- **Frontend:** React / Next.js (veya HTML5/TailwindCSS/JS - projeye uygun minimalist yapı)
- **Backend:** Node.js (Express)
- **Veritabanı / State:** SQLite veya JSON tabanlı hafif bir local veritabanı (Oluşturulan davetleri ve verilen cevapları tutmak için).
- **Instagram Entegrasyonu:** Admin tarafından girilen Instagram profil URL'sinden kullanıcı adı, isim ve profil resmini çekebilmek için web scraping / API çözümü (Puppeteer, Cheerio veya Instagram public GraphQL/OEmbed servisleri).

---

## Detaylı Modül & Akış Gereksinimleri

### 1. Yönetici Paneli (Erkek Tarafı / Admin Dashboard)
- **Instagram Profil Girdisi:** Admin, davet etmek istediği kişinin Instagram profil linkini girer.
- **Kişiselleştirme:** Sistem profil resmini, adını ve kullanıcı adını çekerek önizleme gösterir.
- **Özel Link Üretici:** `http://localhost:3000/invite/[unique-id]` formatında benzersiz bir davet linki oluşturur.
- **Canlı Cevap Takibi:** 
  - Kızın hangi aşamada olduğu (Teklifi kabul etti mi?, Tarih/Saat ne seçti?, Etkinlik/Yemek ne seçti?).
  - Yanıtlar anlık veya yenileme ile admin panelinde dinamik olarak görüntülenmelidir.

---

### 2. Davet / Buluşma Ekranı (Kız Tarafı - Client View)
Stitch üzerinde üretilen frontend tasarımları bu ekrana entegre edilecektir. Ekran akışı:

#### **Adım 1: Landing / Teklif Ekranı**
- Admin paneli üzerinden çekilen Instagram profil fotoğrafı ve ismi ile kişiselleştirilmiş karşılama (Örn: "Selam [İsim]! ☕✨").
- **Soru:** "Benimle küçük bir buluşmaya var mısın?"
- **Butonlar:** "Evet! 💕" ve "Hayır 💔"
- **Kaçan Buton Mantığı (Hayır Butonu):**
  - **Masaüstü:** `onmouseover` / hover gerçekleştiğinde "Hayır" butonu ekran üzerinde rastgele rastgele (X, Y) koordinatlarına kaçar.
  - **Mobil:** `ontouchstart` / dokunulduğu an buton anında farklı bir yere sıçrar, tıklanamaz.

#### **Adım 2: Tepki Ekranı (Evet'e basılınca)**
- Sevimli animasyon/konfeti efekti.
- Metin: "Yok artık, GERÇEKTEN Mİ?! 🎉" ("Hayır dersen diye hazırladığım 10 sayfalık savunma çöp oldu...")
- Buton: "Hadi plan yapalım! ➡️"

#### **Adım 3: Tarih & Saat Seçimi**
- Tarih seçici (Calendar) ve Saat seçici (Dropdown / Kartlar).

#### **Adım 4: Etkinlik / Yemek Seçimi**
- Görsel simgeler içeren seçim grid'i (Kahve & Tatlı, Pizza, Burger, Yürüyüş vb.).

#### **Adım 5: Özet & Onay Ekranı**
- Seçilen tüm bilgilerin özeti gösterilir.
- "Planı Tamamla ✨" butonuna basıldığında yanıtlar veritabanına kaydedilir ve Admin Paneline düşer.

---

## Claude Code İçin Görev Talimatı:
1. Bu mimariye uygun bir proje klasör yapısı oluştur.
2. Instagram profilinden bilgi çekme servisini (Scraper/API) local ortama uygun şekilde yaz.
3. Admin paneli ve dinamik routing (`/invite/:id`) yapısını kurgula.
4. Kaçan buton (evasive button) mantığını hem Touch (Mobil) hem Mouse (Desktop) olaylarına duyarlı hale getir.
5. Stitch üzerinden göndereceğim HTML/CSS/Tailwind UI kodlarını entegre edebileceğim temiz bir bileşen yapısı sağla.