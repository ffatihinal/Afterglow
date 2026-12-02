# Proje planı (ilk onaylanan sürüm)

> Bu belge, kod yazılmaya başlanmadan önce Fatih'in onayladığı **ilk plandır**. Plan önce
> oturumun geçici plan dosyasında duruyordu. Sonraki bir planlama adımında o dosyanın üzerine
> yazıldı, bu yüzden metin buraya, kalıcı olarak geri kondu.
>
> Plan tarihi bir belge olarak korunuyor; uygulamada değişen noktalar en altta,
> **"Plandan sapmalar"** bölümünde listeleniyor. Güncel durum için `CLAUDE.md` ve
> `docs/algorithm.md` esas alınmalı.

## Bağlam

Eskiden Gemini ile "güneşli/az bulutlu mu?" diye bakan basit bir hatırlatıcı vardı. Fakat güzel
bir gün batımı "güneşli" olmakla aynı şey değil: tamamen açık gökyüzü genelde sönük geçer, en
etkileyici gün batımları doğru katmanda doğru miktarda bulut olduğunda yaşanır.

Hedef, herkese açık bir web sitesi (PWA) kurmak. Kullanıcı konumunu seçer, sistem o günün gün
batımı potansiyelini bilimsel faktörlerle skorlar. Kullanıcı gündüzden web push bildirimi alır ve
iyi günler takvimine düşer.

Proje Fatih'in **portfolyo projesi** olacak. Bu yüzden "vibe coding" değil, mühendislik
disipliniyle ilerleyecek: test, validasyon, güvenlik, CI ve dokümante edilmiş kararlar. Her aşama
Fatih'in teknik olarak bir şey öğrenmesini sağlayacak şekilde ilerleyecek.

**Kısıtlar**

- Sıfır maliyet: yalnızca ücretsiz katmanlar ve açık kaynak araçlar kullanılacak.
- Proje gelir amacı taşımıyor.

**Seçimler**

- Herkese açık site
- Bildirim: web push ve takvim
- Algoritma: kural tabanlı skor, kullanıcı geri bildirimiyle kalibre edilecek

**Proje adı:** `afterglow`. Kod ve README İngilizce yazılacak, çünkü portfolyoda daha geniş
kitleye ulaşır. Arayüz Türkçe ve İngilizce (i18n) olacak.

## 1. Skor algoritması (projenin çekirdeği)

**Temel fikir:** Gün batımının renkleri, güneş ışığının **batı ufkunun altından geçip**
gözlemcinin üstündeki **orta/yüksek bulutları alttan aydınlatmasıyla** oluşur. Bu yüzden iki
ayrı bölgeye bakmak gerekir:

- **Işık yolu (batı ufku):** Güneş yönünde, gözlemciden 50–300 km uzaktaki bölge. Burada
  **alçak bulut olmamalı**, yoksa ışık hiç ulaşmaz.
- **Tuval (gözlemcinin üstü ve yakını):** 0–100 km'lik bölge. Burada **%30–70 orta/yüksek
  bulut** (altocumulus, cirrus) olmalı ki ışık bir şeye çarpıp yansısın.

### Adımlar

1. **Güneş geometrisi:** NOAA formülleri ve `suncalc` ile gün batımı saati, gün batımı
   **azimutu**, altın saat ve mavi saat pencereleri hesaplanır.
2. **Örnekleme hattı:** Gözlemci noktası ve gün batımı azimutu boyunca 25, 50, 100, 150, 250
   km'deki noktalar seçilir. Noktalar büyük daire hesabıyla bulunur.
3. **Veri** (Open-Meteo: açık kaynak, API anahtarı yok, ticari olmayan kullanım ücretsiz):
   - Hava durumu: `cloud_cover_low/mid/high`, `relative_humidity_2m`, `visibility`, `precipitation`
   - Hava kalitesi: `aerosol_optical_depth`, `dust`, `pm2_5`
   - Birden fazla model (ECMWF, ICON, GFS) çekilir. Modeller arasındaki fark **güven skoru**
     olarak gösterilir.
4. **Faktörler** (her biri 0–1):

   | Faktör                     | Mantık                                                                                      |
   | -------------------------- | ------------------------------------------------------------------------------------------- |
   | **L – Işık yolu açıklığı** | Batıdaki alçak bulut skoru sert düşürür. Çarpan olarak çalışan bir "kapı".                  |
   | **C – Tuval**              | Gözlemcinin üstündeki orta+yüksek bulut oranı. Çan eğrisi, tepe noktası ~%50.               |
   | **O – Tepede alçak bulut** | Gözlemcinin üstü alçak bulutluysa ceza.                                                     |
   | **A – Aerosol/berraklık**  | Orta düzey aerosol kırmızıyı güçlendirir, çok yüksek aerosol soldurur. Yüksek nem soldurur. |
   | **P – Yağış dinamiği**     | Yağmur yeni dinmişse bonus, gün batımında yağıyorsa ceza.                                   |
   | **G – Sonrası ışıması**    | Yüksek bulut varsa "batımdan 10–20 dk sonra da izle" ipucu.                                 |

   **Skor** = 100 × L × (w₁·C + w₂·A + w₃·P) × (1 − O). Etiketler: _Sönük / Fena değil / İyi /
   Muhteşem_.

5. **Açıklanabilirlik:** Arayüz her faktörün katkısını gösterir.
6. **Kalibrasyon:** Gün batımından sonra "Nasıldı? (1–5)" sorulur. ~200+ puandan sonra ağırlıklar
   sıralı lojistik regresyonla yeniden fit edilir (Python/scikit-learn, offline).
7. **Literatür:** Corfidi (NOAA SPC), Lynch & Livingston, Zerefos ve diğ. Bulgular
   `docs/algorithm.md` dosyasına yazılacak.

## 2. Ürün ve arayüz

- Skora göre renklenen dinamik gökyüzü gradyanlı ana kart.
- MapLibre GL + OpenFreeMap haritası; gün batımı yönünde bir ışın ve bulut durumuna göre renklenen
  örnek noktaları.
- Zaman çizelgesi (altın saat, gün batımı, afterglow, mavi saat), 7 günlük şerit.
- Konum seçimi: arama, haritadan tıklama, "konumumu kullan".
- "Benim noktalarım": kayıtlı izleme yerleri.
- Erişilebilirlik: WCAG AA, klavye, renk körlüğüne uygun palet.

## 3. Bildirimler

- **Web push** (Web Push protokolü + VAPID, `web-push` kütüphanesi). Kullanıcı konum, eşik ve
  bildirim saati seçer.
- **Takvim:** Her abonelik için gizli token'lı bir ICS feed'i (`/api/cal/<token>.ics`).
  Google Calendar abone olunan feed'leri saatler gecikmeyle yenilediği için bildirimde ayrıca
  "Takvime ekle" butonu olacak.

## 4. Mimari (tamamen ücretsiz)

| Katman      | Seçim                                                   | Not                                                     |
| ----------- | ------------------------------------------------------- | ------------------------------------------------------- |
| Uygulama    | Next.js (TypeScript, App Router)                        | Açık kaynak                                             |
| Barındırma  | Vercel Hobby                                            | Hobby'de cron günde bir kez, bu yüzden zamanlayıcı ayrı |
| Zamanlayıcı | GitHub Actions, saatte bir, secret korumalı `/api/cron` | Public repoda ücretsiz, birkaç dk gecikebilir           |
| Veritabanı  | Supabase Free (Postgres)                                | 1 hafta hareketsizse durur; saatlik cron bunu engeller  |
| Hava verisi | Open-Meteo                                              | Günlük 10.000 istek; ~10 km grid ile önbellek           |
| Harita      | MapLibre + OpenFreeMap                                  | Ücretsiz                                                |

Skor motoru (`packages/core`) framework'ten bağımsız, saf TypeScript olacak.

## 5. Mühendislik kalitesi

- `strict` TypeScript; dış veriler ve kullanıcı girdileri Zod ile runtime'da doğrulanır.
- Vitest birim testleri, fast-check property testleri, fixture entegrasyon testleri, Playwright
  E2E; çekirdekte %90+ kapsam.
- Timeout, backoff ile yeniden deneme, önbellek; idempotent cron; yapılandırılmış loglar.
- Güvenlik: CSP, sabit süreli secret karşılaştırması, iptal edilebilir ICS token'ları, Supabase
  RLS, rate limiting, koordinat yuvarlama, repoda secret yok.
- CI'da lint, format, typecheck, test, build; CodeQL ve Dependabot.
- Her aşama ayrı branch ve PR; conventional commits; ADR'ler; MIT lisansı.
- Her aşamanın sonunda `docs/learning/` altına Türkçe öğrenme notu.

## 6. Aşamalar

0. **Kurulum:** GitHub reposu, monorepo iskeleti, CI, README, LICENSE, ilk ADR.
1. **Literatür ve çekirdek:** Güneş geometrisi, örnekleme, Open-Meteo istemcisi, skor motoru,
   testler, İstanbul backtest'i.
2. **Web MVP:** Skor kartı, harita ışını, 7 gün, i18n, erişilebilirlik, E2E.
3. **Bildirimler:** PWA ve web push, ICS, Supabase, GitHub Actions cron.
4. **Geri bildirim döngüsü:** Puanlama, kalibrasyon.
5. **(Sonra) İzleme noktası keşfi:** OSM `tourism=viewpoint` ve Copernicus DEM ile ufuk profili.

## 7. Doğrulama

- `pnpm test`: tam açık gökyüzü → orta skor; batı alçak bulutla kapalı → düşük; %50 cirrus +
  açık ufuk → yüksek.
- `pnpm backtest`: İstanbul'un geçmiş günleri.
- CI GitHub'da yeşil.
- Cron elle tetiklenir; push ulaşır, ICS takvimde açılır.
- Playwright ekran görüntüleri; Lighthouse skorları.

---

## Plandan sapmalar (uygulama sırasında değişenler)

| Plandaki                                                              | Uygulamada                                                                         | Neden                                                                                                                                                        |
| --------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| "Orta düzey aerosol kırmızıyı güçlendirir"                            | Temiz hava en iyisi; aerosol arttıkça skor asla artmaz                             | Kaynak taraması (Corfidi, NOAA) tersini gösterdi. Bkz. `docs/algorithm.md` §4                                                                                |
| Örnekleme: 25, 50, 100, 150, 250 km                                   | 0, 25, 50, 100, 200, 300 km                                                        | Teğet ışın hesabı: 10 km'deki cirrus'u aydınlatan ışık ~357 km batıdan geçiyor                                                                               |
| Repo Claude tarafından `gh` ile açılacaktı                            | Repoyu Fatih açtı, Claude GitHub App'e erişim verildi                              | Oturumun entegrasyonu repo oluşturamıyordu                                                                                                                   |
| Ağırlıklar `w₁, w₂, w₃`                                               | 0.7 / 0.2 / 0.1, `scoring/weights.ts` içinde tek yerde                             | Kalibrasyona kadar uzman tahmini (prior)                                                                                                                     |
| Faz 2'de "Nasıldı? 1–5" puanlaması                                    | Faz 3'e kaydı                                                                      | Puanları saklayacak veritabanı Faz 3'te geliyor                                                                                                              |
| CSP                                                                   | Eklendi, ama `script-src 'unsafe-inline'` içeriyor                                 | Next.js satır içi betikler gömüyor; nonce Faz 3 güvenlik incelemesinde değerlendirilecek (ADR 0005)                                                          |
| Supabase bölgesi Frankfurt                                            | İrlanda (eu-west-1)                                                                | Supabase arayüzü sadece kıta sordu, İrlanda'yı otomatik seçti; Avrupa içi gecikme farkı önemsiz. Vercel fonksiyonları Dublin'e konacak                       |
| "Konumumu kullan" (GPS)                                               | Kaldırıldı; konum sadece arama listesinden **seçilerek** belirlenir                | Fatih'in kararı: yazım hatası riskini kaldırır ve cihaz konumu hiç kullanılmaz (gizlilik). Tarayıcıya da `Permissions-Policy: geolocation=()` ile yasaklandı |
| Haritadan tıklayarak konum seçme, "Benim noktalarım", zaman çizelgesi | Henüz yok (arama ve "konumumu kullan" var; altın saat ve mavi saat kartta yazıyor) | Faz 2 kapsamı daraltıldı; sonraki fazlarda                                                                                                                   |
