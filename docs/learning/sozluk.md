# Sözlük

Notlarda geçen terimlerin kısa ve sade açıklamaları. Parantez içindeki link, terimin projede en
çok anlatıldığı yer.

**Kısaltmalar:** K = [00-kurulum](00-kurulum.md) · Ç = [01-cekirdek](01-cekirdek.md) ·
W = [02-web](02-web.md) · S = [sorun-cozum](sorun-cozum.md) · A = [algorithm.md](../algorithm.md)

---

**a11y (accessibility, erişilebilirlik):** Uygulamanın görme, motor ya da bilişsel engeli olan
kişilerce de kullanılabilmesi. "a" ile "y" arasında 11 harf olduğu için a11y. (W §5)

**Abonelik (push subscription):** Bu projede ödeme ya da üyelik **değil**. Web Push teknolojisinin teknik
terimi: "bu cihaz bildirim almak istiyor" kaydı. Kodda `subscriptions` tablosu; arayüzde kullanıcıya
"Bana haber ver" / "Bildirim ayarlarım" olarak gösterilir.

**ADR (Architecture Decision Record):** Önemli bir teknik kararın kısa kaydı: bağlam, karar,
sonuçlar. Aylar sonra "bu neden böyle?" sorusunun cevabıdır. (`docs/adr/`)

**AOD (Aerosol Optical Depth):** Havadaki toz, pus ve kirliliğin ışığı ne kadar engellediğinin
ölçüsü. 0'a yakınsa hava çok temiz. (A §4)

**API:** İki programın birbiriyle konuştuğu arayüz. Bizim `/api/forecast` adresimiz bir API.

**ARIA:** HTML'e eklenen, ekran okuyuculara bir öğenin ne olduğunu söyleyen nitelikler (`role`,
`aria-label`, `aria-valuenow`…). (W §5)

**At most once (en fazla bir kez):** Bir mesajın ya hiç ya da tek bir kez iletilmesi garantisi; iki kez
asla. Bildirimlerde bunu seçtik: geç gelen bir hata o günün bildirimini kaybettirebilir ama kullanıcıya
aynı bildirim iki kez gitmez.

**Azimut:** Pusula yönü, kuzeyden saat yönünde derece olarak. Güneş İstanbul'da kışın ~238°'de
(güneybatı), yazın ~302°'de (kuzeybatı) batar. (Ç §1)

**Backoff (exponential, üstel geri çekilme):** Başarısız bir isteği tekrar denerken her seferinde
daha uzun beklemek: 0.5 s, 1 s, 2 s… (Ç §4)

**Backtest:** Algoritmayı geçmiş günler üzerinde, o gün bilinen verilerle çalıştırıp ne
diyeceğini görmek.

**Branch (dal):** Ana koddan ayrılan paralel bir çalışma kolu. Örnek: `feat/web-mvp`.

**Breaking change (kırıcı değişiklik):** Bir kütüphanenin yeni sürümünde, eski kullanımı bozan değişiklik.
Büyük sürüm numarasının artması (4 → 5) genelde bunu haber verir.

**Build:** Kaynak kodun çalıştırılabilir, optimize edilmiş hale getirilmesi (`next build`).

**Büyük daire (great circle):** Küre üzerinde iki nokta arasındaki en kısa yol. Uçakların rotası.
(Ç §1)

**Capability token (yetki belirteci):** Hesap yerine kullanılan rastgele bir anahtar: elinde olan, o işi
yapabilir. Bu projede `manage_token` ve `ics_token`. (ADR 0006)

**CI (Continuous Integration, sürekli entegrasyon):** Her push ya da PR'da testlerin, lint'in ve
build'in temiz bir makinede otomatik çalışması. (K)

**Constant-time comparison (sabit sürede karşılaştırma):** İki gizli değeri, ilk farklı karakterin yerinden
bağımsız olarak hep aynı sürede karşılaştırmak. Yoksa saldırgan cevap süresini ölçerek secret'ı tahmin
edebilir. (`crypto.timingSafeEqual`)

**CORS:** Tarayıcının bir sitenin başka bir alan adındaki API'ye istek atmasına izin verip
vermeme kuralı. Open-Meteo'nun geocoding API'si buna izin veriyor, o yüzden tarayıcıdan
doğrudan çağırabiliyoruz.

**Coverage (kapsam):** Testlerin kodun yüzde kaçını çalıştırdığı. Yüksek olması iyi, ama tek
başına kaliteyi kanıtlamaz. (S-21'e bak)

**CSP (Content-Security-Policy):** Tarayıcıya "bu sayfa sadece şu kaynaklardan kod, resim ve
veri yükleyebilir" diyen güvenlik başlığı. XSS saldırılarının etkisini sınırlar. (ADR 0005)

**CSPRNG (kriptografik olarak güvenli rastgele sayı üreteci):** Tahmin edilemeyen rastgele sayılar
üretir. Token ve şifre üretmek için `Math.random()` değil bu kullanılır (`crypto.randomBytes`).

**Debounce:** Kullanıcı yazmayı bitirene kadar beklemek. Arama kutusu her tuşta değil, 300 ms
sessizlikten sonra arar. (W §4)

**Defense in depth (katmanlı savunma):** Tek bir önleme güvenmeyip birden fazla bağımsız koruma
katmanı kullanmak. Her katmanın ayrı testi olmalı. (S-27)

**Dependabot:** GitHub'ın, bağımlılıkların yeni sürümleri çıktığında otomatik PR açan botu. PR'ları
yine de incelenmeli; büyük sürüm atlamaları bir şeyleri bozabilir.

**Dependency injection (bağımlılık enjeksiyonu):** Bir fonksiyonun dış dünyaya dokunan şeyleri
(`fetch`, saat, rastgele sayı) kendisi oluşturmak yerine parametre olarak alması. Testi kolaylaştırır.
(Ç §5)

**E2E (end-to-end, uçtan uca) test:** Gerçek bir tarayıcıda, kullanıcı gibi tıklayıp yazarak
yapılan test (Playwright). (W §6)

**Ensemble:** Birden fazla modelin (ECMWF, ICON, GFS) sonucunu birleştirmek. Modeller arası fark,
güven skorunu belirler. (A §6)

**ESLint / lint:** Kodu çalıştırmadan inceleyip hata ya da kötü alışkanlıkları bulan araç. (K)

**Fake (sahte uygulama):** Gerçek bir bileşenin (ör. veritabanı) kurallarını taklit eden, bellekte çalışan
basit sürümü. Mock'tan farkı: sadece çağrıları kaydetmez, gerçekten çalışır. (`test/fake-db.ts`)

**Fixture:** Testlerde kullanılmak üzere kaydedilmiş gerçek veri (örneğin gerçek bir API
yanıtı). Testi internetsiz ve tekrarlanabilir yapar.

**Flaky test:** Bazen geçen, bazen kalan test. Genelde zamanlama ya da sıra bağımlılığından
olur. (S-19)

**Geocoding:** Yer adını ("Kadıköy") koordinata (40.99, 29.03) çevirmek.

**Hash (özet):** Bir veriden tek yönlü olarak üretilen sabit uzunlukta parmak izi (ör. SHA-256).
Özetten verinin kendisi geri elde edilemez. Token'ları veritabanında özet olarak saklarsan
veritabanı sızsa bile token'lar ele geçmez.

**Hoisting:** npm'in bağımlılıkları üst klasöre taşıyıp her pakete görünür kılması. pnpm bunu
yapmaz. (S-17)

**Hoisting (vi.mock):** Vitest'in `vi.mock` çağrılarını dosyanın en üstüne taşıması. Mock içinde kullanılan
değişkenler `vi.hoisted` ile tanımlanmalı. (S-29)

**Hydration:** Sunucunun gönderdiği hazır HTML'in tarayıcıda React tarafından "canlandırılması".
Sunucu ve tarayıcının ilk çıktısı aynı olmalı, yoksa uyuşmazlık hatası olur. (W §4)

**i18n (internationalization):** Uygulamanın birden çok dili desteklemesi. "i" ile "n" arasında
18 harf.

**Idempotent:** Aynı işlemi bir kez de yapsan on kez de yapsan sonucun değişmemesi. Cron aynı
gün iki kez çalışsa bile tek bildirim gitmeli. (ADR 0004)

**Jitter:** Yeniden deneme bekleme süresine rastgelelik eklemek, böylece binlerce istemci aynı
anda yeniden denemez. (Ç §4)

**Kişisel veri:** Belirli ya da belirlenebilir bir kişiyle ilişkilendirilebilen her bilgi (KVKK, GDPR).
Verinin nereden geldiği (GPS ya da elle yazılmış) belirleyici değildir; bir kişiye bağlanıp
bağlanamayacağı belirleyicidir.

**Lockfile (kilit dosyası):** Kurulan her paketin tam sürümünü kaydeden dosya (`pnpm-lock.yaml`). Herkesin
ve CI'ın birebir aynı sürümleri kurmasını sağlar. (S-38)

**Migration:** Veritabanı şemasındaki bir değişikliği (tablo oluşturma, sütun ekleme) tanımlayan, sırayla
çalıştırılan SQL dosyası. Bu projede `supabase/migrations/`.

**Mock / sahte:** Testte gerçek bir bağımlılığın (API, `fetch`) yerine koyulan kontrollü sahte
sürüm.

**Monorepo:** Birden fazla paketi tek bir git reposunda tutmak (`packages/core`, `apps/web`). (K)

**Monotonic (tek yönlü):** Sadece bir yönde değişebilen değer. Bildirimde "son işlenen tarih" sadece
ileri gidebilir. (S-35)

**Mutation testing:** Kodu bilerek bozup testlerin bunu yakalayıp yakalamadığını kontrol etmek.
(S-21)

**Null:** "Değer yok / bilinmiyor". `0` ile aynı şey değildir. (S-05)

**Ortam değişkeni (environment variable):** Koda dışarıdan verilen ayar ya da şifre (örn. `CRON_SECRET`). Kodun içine yazılmaz; Vercel gibi servislerin ayar ekranına girilir.

**PR (Pull Request):** Bir daldaki değişikliklerin ana dala alınması için açılan inceleme
talebi. CI genelde burada çalışır.

**Property-based test:** Tek bir örnek yerine bir **kural** yazıp kütüphanenin binlerce rastgele
girdiyle o kuralı denemesi (fast-check). (Ç §6)

**Proxy:** İstemci ile internet arasında duran, istekleri ileten (ve filtreleyebilen) ara
sunucu. (S-03, S-04)

**PWA (Progressive Web App):** Telefona uygulama gibi eklenebilen, bildirim alabilen web sitesi.

**Race condition (yarış durumu):** Sonucun, eşzamanlı işlerin hangisinin önce bittiğine bağlı
olması. Hata kaynağıdır. (W §4, S-19)

**Rate limit:** Bir servisin belirli sürede kabul ettiği en fazla istek sayısı. Open-Meteo'da
günde 10.000.

**Regression (gerileme):** Eskiden çalışan bir şeyin yeni bir değişiklikle bozulması. Testler
buna karşı sigortadır.

**Release notes (sürüm notları):** Bir kütüphanenin her sürümde neyin değiştiğini anlatan notları.
Güncellemeden önce okunur.

**Remote Control / local oturum:** Bulut oturumu uzak bir makinede çalışır ve senin tarayıcına/dosyalarına erişemez. Local oturum senin bilgisayarında çalışır; Chrome eklentisini kullanabilir.

**RLS (Row Level Security):** Postgres'in satır bazında erişim kuralı. Supabase'te RLS açık ve
hiç politika yoksa, dışarıdan gelen hiçbir istek o tabloyu okuyamaz veya yazamaz.

**Route (Next.js):** `src/app/api/.../route.ts` gibi bir API adresini tanımlayan dosya. Sadece `GET`, `POST` gibi izinli isimler export edilebilir [S-42].

**Schema / Zod:** Verinin beklenen şeklini tanımlayan ve runtime'da doğrulayan yapı. TypeScript
tipleri derlenince yok olur, Zod çalışırken de kontrol eder. (Ç §3)

**Snapshot test:** Bir çıktıyı dosyaya kaydedip sonraki çalıştırmalarda değişip değişmediğini
kontrol etmek. (Ç §6)

**SSR (Server-Side Rendering):** Sayfanın HTML'inin sunucuda üretilmesi.

**SSRF (Server-Side Request Forgery):** Saldırganın sunucumuzu, kendi seçtiği bir adrese istek
atmaya zorlaması. Kullanıcının verdiği URL'lere istek atan her kod (ör. push endpoint'i) bu
riski taşır; izin verilen alan adlarıyla sınırlanmalı.

**Stream (akış):** Verinin parça parça okunduğu yapı. `Response` gövdesi bir akıştır ve bir kez
okunabilir. (S-07)

**Strict mode (TypeScript):** Derleyicinin en sıkı kontrolleri yapması. Örnek: `null` olabilecek
değerleri kontrol etmeden kullanmaya izin vermemek. (K)

**STRIDE:** Tehdit modelinde kullanılan kontrol listesi: Spoofing (kimlik taklidi), Tampering (verinin
kurcalanması), Repudiation (inkâr), Information disclosure (bilgi sızması), Denial of service (hizmet
engelleme), Elevation of privilege (yetki yükseltme).

**Tehdit modeli (threat model):** Bir sistemde neyin korunduğunu, kime karşı korunduğunu,
hangi saldırıların mümkün olduğunu ve nasıl engellendiğini yazan belge. Kod yazmadan önce yapılır.

**Timeout:** Bir işlemin en fazla ne kadar sürebileceği. Aşılırsa iptal edilir. (Ç §4)

**Typecheck:** TypeScript derleyicisinin kodu çalıştırmadan tip hatalarını bulması (`tsc --noEmit`).

**VAPID:** Web push bildirimlerinde sunucunun kendini tarayıcının push servisine tanıtmasını
sağlayan anahtar çifti. Özel anahtar bir secret'tır.

**Vercel:** Next.js sitelerini ücretsiz (Hobby planı) yayınlayan servis. GitHub reposunu bağlarsın, her `main` güncellemesinde siteyi yeniden kurar (deploy).

**Veri minimizasyonu:** Sadece gerçekten gereken veriyi, gereken hassasiyette toplamak. Örnek: hava
modelleri 10 km çözünürlükteyken konumu 1 km hassasiyetle saklamamak.

**WCAG:** Web erişilebilirlik standartları. AA seviyesi yaygın hedeftir. (W §5)

**Workspace (pnpm):** Monorepo'daki paketleri birbirine bağlayan pnpm özelliği
(`pnpm-workspace.yaml`). (K)

**XSS (Cross-Site Scripting):** Saldırganın bir sayfaya kendi JavaScript'ini enjekte etmesi. CSP
bunun etkisini sınırlar.
