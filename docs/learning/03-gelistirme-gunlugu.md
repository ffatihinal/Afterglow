# 03 — Geliştirme günlüğü: bu proje adım adım nasıl yapıldı?

`00`–`02` numaralı notlar **kavramları** anlatıyor. Bu dosya ise **süreci** anlatıyor: neyi hangi
sırayla yaptık, neden o sırayla yaptık, nerede takıldık ve nasıl çıktık.

Çıkan sorunların her birinin ayrıntılı kaydı [sorun-cozum.md](sorun-cozum.md) dosyasında. Burada
sadece hikâyenin akışı içinde anılıyorlar, `[S-xx]` numarasıyla.

---

## Oturum 1 — 2 Aralık 2026

### Adım 1: Fikirden probleme (kod yok)

Başlangıç noktası Gemini'de kurulmuş basit bir hatırlatıcıydı: "hava güneşli ya da az bulutluysa
haber ver". İlk iş kod yazmak değil, **problemi doğru tanımlamak** oldu:

> Güneşli gün ≠ güzel gün batımı.

Tamamen açık gökyüzü genelde sade geçer. Etkileyici gün batımı için iki şey aynı anda gerekir:
batı ufkunda ışığın geçebileceği açıklık, tepede de ışığı yakalayacak orta/yüksek bulut. Bu tek
cümlelik içgörü bütün algoritmanın iskeletini belirledi.

**Ders:** Bir şeyi "daha iyi" yapmak istiyorsan önce eskisinin _neden_ yetersiz olduğunu tek
cümleyle söyleyebilmelisin.

### Adım 2: Kararları sahibine sormak

Kod yazmadan önce üç karar sana soruldu, çünkü bunlar teknik değil **ürün** kararlarıydı:

1. Site kimin için? → Herkese açık.
2. Bildirim hangi kanaldan? → Web push ve takvim.
3. Algoritma ne kadar iddialı? → Kural tabanlı, sonra kullanıcı puanlarıyla kalibrasyon.

Sonra bir kısıt daha geldi: **sıfır maliyet, sadece açık kaynak.** Bu kısıt mimarinin yarısını
belirledi (Open-Meteo, OpenFreeMap, GitHub Actions; bkz. ADR 0001).

**Ders:** "Nasıl yapılır" sorusundan önce "ne yapılacak ve hangi sınırlar içinde" sorusu
cevaplanmalı. Bu cevaplar plan dosyasına yazıldı: [docs/proje-plani.md](../proje-plani.md).

### Adım 3: Altyapı engelleri (henüz tek satır kod yok)

Kod yazmadan önce üç altyapı sorunu çıktı:

- GitHub reposu bu oturumdan açılamadı [S-01]. Repoyu sen açtın, sonra Claude GitHub App'e
  erişim vermen gerekti [S-02].
- Bulut ortamının ağ politikası Open-Meteo'yu engelliyordu [S-03]. Sadece gereken host'lara
  izin veren ayrı bir ortam oluşturuldu.
- Node'un `fetch`'i proxy ayarını okumuyordu [S-04].

**Ders:** Gerçek projelerde ilk saat çoğu zaman kod yazarak değil **ortamı çalışır hale
getirerek** geçer. Bu normaldir ve bu sorunları not etmek, bir sonraki seferi hızlandırır.

### Adım 4: Kod yazmadan önce kalite kapısını kurmak

İlk commit hiçbir özellik içermiyordu (`0b5cff6`): sadece monorepo, strict TypeScript, ESLint,
Prettier, Vitest ve CI.

**Neden önce bu?** Kalite kapısı sonradan kurulursa o ana kadar yazılmış yüzlerce satır birden
hata verir ve "sonra düzeltiriz" denir; hiç düzeltilmez. Baştan kurulursa her yeni satır kapıdan
geçmek zorundadır.

### Adım 5: Veriye bakmadan kod yazmamak

Open-Meteo istemcisini yazmadan önce API'ye elle bir istek atıp **gerçek yanıtın şekline
bakıldı**. İki önemli şey öğrenildi:

1. Birden fazla konum istenince yanıt dizi oluyor, birden fazla model istenince değişken adlarına
   model adı ekleniyor (`cloud_cover_low_ecmwf_ifs025`).
2. ECMWF modeli görüş mesafesini `null` döndürüyor [S-05].

İkincisi dokümanda yazmıyordu. Ancak gerçek veriye bakınca görüldü.

**Ders:** Dış bir API ile çalışırken önce elle bir istek at ve yanıtı gözünle gör. Dokümantasyon
eksik olabilir, veri yalan söylemez.

### Adım 6: Çekirdeği katman katman inşa etmek

Sıralama bilinçliydi; her katman bir öncekine dayanıyor:

1. **Matematik yardımcıları** (`clamp`, `piecewise`…): bağımlılığı yok, en kolay test edilen.
2. **Küresel geometri:** "Bu noktadan bu yönde 200 km gidersem neredeyim?"
3. **Güneş:** Gün batımı saati ve yönü.
4. **Hava verisi:** API istemcisi, Zod şemaları, yeniden deneme.
5. **Skor:** Faktörler, birleştirme, modeller arası ortalama.

Her katman kendi testleriyle birlikte yazıldı. Bir katman yeşil olmadan bir sonrakine geçilmedi.

Bu aşamada ortaya çıkanlar:

- Hesaplanan gün batımı saati (17:43) ilk bakışta yanlış göründü, ama doğruydu [S-06].
- Bir test, mock'un kendisindeki bir hata yüzünden kırıldı [S-07].
- Tip uyumsuzluğu testleri gevşeterek değil, kaynağı düzelterek çözüldü [S-08].
- Gerçek API yanıtları dosyaya kaydedildi (fixture). Testler artık internetsiz ve her seferinde
  aynı sonuçla çalışıyor.

### Adım 7: Sezgiye değil kaynağa güvenmek

İlk planda "orta düzey aerosol kırmızıyı güçlendirir" diye yazmıştık. Kaynak taraması (NOAA'dan
Corfidi) **tersini** gösterdi: alt atmosferdeki pus renkleri soldurur. Kod düzeltildi, karar
`docs/algorithm.md`'ye yazıldı ve "aerosol artınca skor asla artmaz" kuralı bir testle
sabitlendi [S-09].

**Ders:** Popüler bir inanış kod içine "gerçek" olarak girebilir. Bir kuralı koda yazmadan önce
kaynağını bul. Kaynak yoksa onu bir **varsayım** olarak işaretle.

### Adım 8: Backtest — algoritmayı geçmişte denemek

`pnpm backtest`, geçmiş günleri **o gün yayınlanmış tahminlerle** skorluyor. Bugünün verisiyle
geçmişi skorlamak hile olurdu, çünkü o gün bu veriyi bilemezdik. Bu ayrıma "ileriye dönük
sızıntı" (_look-ahead bias_) denir.

### Adım 9: GitHub'a yükleme ve CI

Push sonrası GitHub üzerinde CI ve CodeQL ilk denemede yeşil geçti. Repo adının büyük harfle
yazılması küçük bir uyarı çıkardı [S-10].

### Adım 10: Model değişikliği (Opus → Sonnet)

Zor düşünme gerektiren kısım (algoritma tasarımı, mimari) bittiği için Sonnet'e geçildi. Hangi
noktalarda tekrar Opus'a dönüleceği `CLAUDE.md`'ye yazıldı: güvenlik incelemesi, kalibrasyon,
skor formülünde değişiklik, inatçı hatalar.

**Ders:** Araç seçimi de bir mühendislik kararıdır. Her işe en pahalı aracı kullanmak gerekmez,
ama riskli işlerde tasarruf yapılmaz.

### Adım 11: Web uygulaması — içten dışa

Sıralama yine bilinçliydi:

1. **API route** (`/api/forecast`): Önce sunucu tarafı. Tarayıcı olmadan `curl` ile test edildi:
   geçerli istek 200, bozuk girdi 400, kutup gecesi 422.
2. **Saf yardımcılar:** çeviriler, gökyüzü rengi, tarih fonksiyonları. React'ten bağımsız, kolay
   test edilir.
3. **Bileşenler:** skor kartı, arama kutusu, 7 günlük şerit.
4. **Harita:** En son, çünkü en karmaşık ve tarayıcıya en bağımlı parça.

Bu aşamada çıkan sorunlar:

- Next.js, çekirdek paketteki `.js` uzantılı import'ları çözemedi [S-11].
- Next.js build'i ESLint'i de çalıştırdığı için birkaç kural ihlali build'i durdurdu [S-12].
- Gereksiz yere eklenmiş bir güvenlik izni fark edilip geri alındı [S-13].

### Adım 12: Gerçek tarayıcıda görmek

Testlerin geçmesi yetmez; uygulama **gerçek bir tarayıcıda açılıp ekran görüntüsü alındı**.
Masaüstü ve mobil görünüm kontrol edildi. Burada üç sorun çıktı:

- Sayfa hiç "tamamlandı" sinyali vermediği için ilk ekran görüntüsü zaman aşımına uğradı [S-14].
- Harita görünmedi. Sebep kodda değil, portta takılı kalmış eski bir sunucudaydı [S-15].
- Bir ESLint yorumu, kurulu olmayan bir kurala işaret ettiği için build'i kırdı [S-16].

### Adım 13: Güvenlik başlıkları ve CSP

Content-Security-Policy eklendi. Politika yazmak kolay; **doğrulamak** için haritanın ve aramanın
CSP altında bir tarayıcıda gerçekten çalıştığına, konsolda tek bir ihlal olmadığına bakıldı.
Bilinen taviz (`'unsafe-inline'`) ADR 0005'e yazıldı.

### Adım 14: Testleri katman katman yazmak

| Katman           | Ne test eder?                               | Sayı |
| ---------------- | ------------------------------------------- | ---- |
| Birim (çekirdek) | Fonksiyonlar, fizik senaryoları, kurallar   | 106  |
| Birim (web)      | Çeviriler, tarihler, depolama, API, bileşen | 57   |
| E2E (Playwright) | Gerçek tarayıcıda kullanıcı akışları        | 16   |

Bu aşamada çıkanlar:

- `fast-check` web paketinde bulunamadı [S-17].
- `sed` ile yapılan bir düzenleme sessizce hiçbir şey değiştirmedi [S-18].
- E2E testinde bir yarış durumu (race condition) vardı [S-19], [S-20].
- Erişilebilirlik taramasının **gerçekten hata yakalayabildiği**, bilerek hata eklenerek
  doğrulandı [S-21].

### Adım 15: Sonuçlara şüpheyle bakmak

Altı gün üst üste skorun 0–4 çıkması dikkat çekti. "Algoritma bozuk mu?" sorusuna sezgiyle değil
**veriyle** bakıldı: 30 günlük backtest'te ortalama 26, en yüksek 70, 15 gün sönük, 7 gün
yağmurlu. Kasım İstanbul'u için mantıklı. Ama hiçbir gün "Muhteşem" olmaması eşiklerin fazla sıkı
olabileceğini düşündürüyor. **Elle ayar yapılmadı**, kalibrasyon aşamasına açık soru olarak
yazıldı [S-22].

### Adım 16: CI'ın çalışmadığını fark etmek

Branch push'landı ama GitHub'da hiç CI koşusu çıkmadı. Sebep: CI sadece `main`'e push'ta ve
PR'da tetikleniyor [S-23].

### Adım 17: Süreci belgelemek

Fatih "her şeyi okudum ama hepsini anlamadım" dedi. Bunun üzerine bu günlük, sorun kataloğu ve
sözlük yazıldı. Bundan sonra her oturumun sonunda güncellenmeleri `CLAUDE.md`'de kural yapıldı.

Bu sırada iki sorun daha çıktı:

- İlk onaylanan planın oturumun geçici plan dosyasında kaldığı ve üzerine yazıldığı fark edildi.
  Plan `docs/proje-plani.md` olarak repoya geri kondu [S-24].
- Mimari diyagramını güncellerken bir metin değiştirme diyagramı bozdu. Blok baştan yazıldı
  [S-25].

---

## Oturum 2 — 2 Aralık 2026 (devam): PR ve Faz 3 hazırlığı

### Adım 1: Faz 2'yi PR olarak açmak

Kod artık bir dalda (`feat/web-mvp`) duruyordu ve CI orada çalışmıyordu [S-23]. PR açmak hem
CI'yı çalıştırdı hem de değişikliği **incelemeye** sundu:
[ffatihinal/Afterglow#6](https://github.com/ffatihinal/Afterglow/pull/6).

PR açıklaması bir şablonu izliyor (`.github/pull_request_template.md`): **Ne** yapıldı, **neden**
yapıldı, **nasıl test edildi**. Bilinen açıklar da gizlenmeden yazıldı. İyi bir PR açıklaması,
inceleyen kişinin kodu okumadan önce neye bakacağını bilmesini sağlar.

**Merge'ü kim yapar?** PR'ı açan değil, inceleyen. Bu projede inceleyen Fatih. Claude kendi PR'ını
merge etmez.

### Adım 2: Beklenmedik numara: #6

PR'ın numarası 1 değil 6 çıktı. Bakıldığında #1–#5'in **Dependabot**'un açtığı otomatik PR'lar
olduğu görüldü: GitHub Actions sürümlerini yükseltmek istiyorlar. İlk push sonrası görülen
"10 CI koşusu" da böylece açıklandı: her Dependabot PR'ı kendi CI'ını çalıştırmıştı.

**Ders:** Açıklanamayan küçük bir tuhaflığı ("neden 10 koşu var?") not et. Çoğu zaman daha sonra
başka bir ipucuyla çözülür.

### Adım 3: CI'ı zaman sınırıyla beklemek

S-23'te bekleme döngüsü hiç bitmemişti. Bu sefer döngüye 25 dakikalık bir üst sınır konuldu.
Sonuç: `check`, `e2e` ve CodeQL ilk denemede yeşil. E2E testleri GitHub'ın makinelerinde de
geçti; testlerin ağı sahtelemesi [02-web.md §6] burada işe yaradı.

### Adım 4: Faz 3'e kod yazmadan başlamak

Faz 3 projeye ilk kez **kullanıcı verisi**, **secret'lar** ve **yazma yapan public endpoint'ler**
getiriyor. Bu yüzden ilk iş kod değil, bir **tehdit modeli**: neyi, kime karşı koruyoruz?

Şimdiden alınan kararlar:

- Tarayıcı veritabanına hiç doğrudan bağlanmayacak. Tablolarda RLS açık olacak ama hiçbir
  politika tanımlanmayacak; yani dışarıdan erişim tamamen kapalı.
- Kullanıcı hesabı olmayacak. Rastgele token'lar üretilecek ve veritabanında sadece **özetleri
  (hash)** tutulacak.
- Veritabanı şifresi ve secret key sohbete hiç yazılmayacak. Secret key güvenli bir formla
  verilecek, migration SQL'ini Fatih kendisi çalıştıracak.
- Supabase'te mevcut hesap kullanılacak ama bu proje için **ayrı bir proje** açılacak.

**Ders:** Güvenlik sonradan eklenen bir özellik değil, tasarımın ilk adımıdır. "Bu veri sızsa ne
olur?" sorusunu kod yazmadan önce sor.

Remote adresinin yine küçük harfe döndüğü görüldü ve [S-10]'a eklenen not bir kez daha
doğrulandı.

Sözlüğe yeni terimler eklenirken bir betik dosyanın başlığını da girdi sanıp sıraladı. `git diff`
ile fark edildi ve dosya sağlam sürümden yeniden kuruldu [S-26].

---

## Oturum 3 — 2 Aralık 2026: merge, bot PR'ları, tehdit modeli

### Adım 1: İlk merge

Fatih PR #6'yı merge etti: 2. aşama artık `main`'de. Bu, ilk kez **bir dalın inceleme sonrası ana
koda alınması** demek. Akış: dal → PR → CI yeşil → merge.

### Adım 2: Kullanıcıyı kaybetmek ve iletişimi düzeltmek

Fatih "neredeyiz, ne yapıyoruz hiç kalmadı bende" dedi. Haklıydı: aynı anda 6 PR, yarım düzine
terim ve uzun mesajlar vardı. İletişim kuralı değiştirildi (`CLAUDE.md`): her adımın sonunda sadece
**Neredeyiz / Ne yaptık / Senden ne lazım** yazılacak.

**Ders:** Teknik olarak doğru iş yapmak yetmez. İşin sahibi neyin olduğunu takip edemiyorsa süreç
başarısızdır. Ayrıntı yazılı notlara gider, sohbet kısa kalır.

### Adım 3: Beş bot PR'ını tek PR'da toplamak

Dependabot'un 5 PR'ı ayrı ayrı merge edilseydi her biri diğerlerini yeniden taşıyıp CI'ı tekrar
çalıştıracaktı. Üstelik E2E işini (PR #6) bilmiyorlardı. Hepsi tek bir PR'da (#7) toplandı.

Önce **sürüm notları** (release notes) okundu. Büyük sürüm atlamalarında "kırıcı değişiklik"
(breaking change) olabilir. Notlar başka repolarda olduğu için bu oturumdan okunamadı, ama
Dependabot onları kendi PR açıklamalarına kopyaladığı için oradan okundu. Bulunanlar: Node 24'e
geçiş (GitHub'ın makineleri hazır), `pull_request_target` değişikliği (kullanmıyoruz).

### Adım 4: Kod yazmadan önce tehdit modeli

Faz 3'ün ilk dosyası kod değil, `docs/security/threat-model.md` oldu. Sırayla şunlar yazıldı:
neyi koruyoruz (varlıklar), kimden (aktörler), güven sınırları nerede, ve 14 tehdit. Her tehdidin
yanında bir önlem ve o önlemin **nasıl test edileceği** var. STRIDE adlı kontrol listesi
kullanıldı.

Açık bir soru da kapandı: CSP'deki `'unsafe-inline'`. Hesap ve oturum olmadığı için bir XSS'in en
kötü etkisi sınırlı. Bu yüzden şimdilik kalıyor, gerekçesi yazıldı (ADR 0006, tehdit modeli §6).

**Ders:** Güvenlik testleri, tehdit listesinden türetilir. "Hangi saldırıya karşı test ediyorum?"
sorusunun cevabı olmayan güvenlik testi rastgeledir.

---

## Oturum 4 — 2 Aralık 2026: bot PR'ları ve veritabanı şeması

### Adım 1: Bot PR'ları kendiliğinden kapandı

#7 saat 12:26'da merge edildi. Dependabot kendi 5 PR'ını 12:28'de, değişikliklerin `main`'de
olduğunu görünce kapattı. 12:27'deki kontrolde açık görünmeleri sadece **iki dakika erken bakmaktan**
kaynaklanıyordu. Elle bir şey yapmaya gerek kalmadı.

**Ders:** Otomatik sistemler "hemen" değil "birazdan" çalışır. Bekleyip tekrar bakmak, hemen elle
müdahale etmekten çoğu zaman daha doğrudur.

### Adım 2: Supabase projesi

Fatih Supabase'te `afterglow` projesini açtı. Arayüz ülke değil kıta sordu, bölge otomatik olarak
**İrlanda** oldu (planda Frankfurt vardı). Avrupa içinde gecikme farkı önemsiz. Vercel'e geçince
sunucu fonksiyonları da Dublin'e konacak ki veritabanının yanında dursun. Değişiklik
`docs/proje-plani.md` sapmalar tablosuna yazıldı.

### Adım 3: Migration'ı Supabase'e göndermeden önce yerelde test etmek

Tablo tanımları (`supabase/migrations/0001_init.sql`) yazıldı. Fatih'in SQL Editor'de hata almaması
için önce sandbox'taki **gerçek bir PostgreSQL**'de denendi. Supabase'in rolleri (`anon`,
`authenticated`, `service_role`) ve varsayılan "her şeye izin ver" ayarları taklit edildi. Böylece
bizim kısıtlamalarımızın o varsayılanlara rağmen çalıştığı kanıtlandı.

Testler neyi kontrol ediyor?

- Tarayıcı rolü hiçbir tabloyu okuyamıyor ya da yazamıyor. Biri yanlışlıkla "herkese açık" bir
  politika eklese bile.
- Geçersiz veri (ör. `http://` adresi, enlem 91, 6 puan) veritabanı tarafından reddediliyor.
- Aynı gün için bildirim "kapma" işlemi sadece bir kez başarılı oluyor.
- Migration iki kez çalıştırılınca bozulmuyor (idempotent).

Testler ilk seferde geçti. Bu yüzden migration bilerek 8 farklı şekilde bozuldu. Biri yakalanmadı
[S-27]: test doğru sonucu yanlış sebeple veriyordu. Düzeltildi, artık 8'i de yakalanıyor. Bu testler
CI'da her PR'da gerçek bir PostgreSQL ile çalışacak (`db` işi).

**Ders:** Veritabanı da kod gibi test edilir. Güvenlik kuralları "yazdım, çalışır" denerek değil,
saldırı denenerek doğrulanır.

---

## Oturum 5 — 2 Aralık 2026: gizlilik (KVKK) kararı

Tablolar Supabase'te oluşturulduktan sonra Fatih iki soru sordu: "abonelik" ne demek, ve kullanıcı
konumu bizde mi kalıyor?

İkinci sorunun dürüst cevabı: **bildirim isteyenlerin yaklaşık konumu sunucuda saklanıyor.** Öğlen
telefon kapalıyken hava durumunu hesaplayan sunucu, nereye bakacağını bilmek zorunda. Bu da büyük
ihtimalle kişisel veri.

Alınan kararlar:

- **Konum 1 km değil ~10 km hassasiyetle saklanıyor.** Fatih'in gözlemi doğruydu: gün batımı
  mahalleden mahalleye değişmez, hava modelleri de zaten 9–25 km çözünürlükte. Hassasiyet
  düşünce tahmin kalitesi değişmiyor, ama veri artık "mahalle" değil "bölge" seviyesinde. Bunu
  sağlayan ikinci SQL dosyası (`0002_coarser_location.sql`) yazıldı ve testi bilerek
  kaldırılarak doğrulandı: o dosya olmadan test kırılıyor.
- **Rıza ekranı, gizlilik sayfası, kolay silme** eklenecek.
- **Yer arama kendi sunucumuzdan geçecek**, böylece kullanıcının IP adresi üçüncü tarafa gitmeyecek.

Bir de yanlış anlama düzeltildi: "konum kutucuğa yazılınca kişisel veri sayılmaz" doğru değil.
Belirleyici olan verinin kaynağı değil, bir kişiye bağlanıp bağlanamayacağı.

Ardından Fatih bir karar daha verdi: **GPS ("Konumumu kullan") tamamen kaldırılsın.** Konum
sadece arama listesinden seçilerek belirlenecek. İki faydası var: yazım hatası yüzünden yanlış yer
seçilemez ve cihazın gerçek konumu hiç kullanılmaz. Kod zaten serbest metni hiçbir zaman konum olarak
kullanmıyordu (sadece öneri listesi dolduruluyordu). Butonun yanında tarayıcıya da
`Permissions-Policy: geolocation=()` başlığıyla konum izni tamamen yasaklandı. Böylece ileride
yanlışlıkla konum isteyen bir kod yazılsa bile tarayıcı reddeder. Bunu bir E2E testi kontrol ediyor.

Bu belgeleri güncellerken yarım kalmış bir commit push'landı [S-28].

**Ders:** Gizlilik, "ne kadar az veri toplarsam o kadar az risk taşırım" ilkesiyle başlar. Önce
"bu veriye bu hassasiyette gerçekten ihtiyacım var mı?" diye sor.

---

## Oturum 6 — 2 Aralık 2026: sunucu tarafı (API)

Sırayla şunlar yazıldı, her biri kendi testleriyle:

1. **Saf yardımcılar:** Rastgele anahtar üretimi ve özetleme, sabit sürede karşılaştırma, push adresi
   izin listesi (SSRF koruması), IP'yi saklamayan istek sayacı anahtarı.
2. **Veritabanı istemcisi:** Supabase'in REST API'siyle konuşan, her yanıtı Zod'la doğrulayan, hata
   mesajlarına asla veri sızdırmayan küçük bir katman. Gerçek PostgREST'i burada çalıştırmak engellendi
   [S-31]; istemci, gönderdiği istekleri birebir kontrol eden sahte bir `fetch` ile test edildi.
3. **Uç noktalar (endpoints):**
   - Bildirim aç (rıza zorunlu)
   - Ayarları oku / değiştir
   - Kapat
   - Puan ver
   - Yer arama aracısı (kullanıcının IP'si üçüncü tarafa gitmesin diye)

Testler bellekte çalışan sahte bir veritabanı kullanıyor. Bu sahte veritabanı, gerçek veritabanının
kurallarını taklit ediyor (aynı cihaz tekrar kaydolursa eski kayıt silinir, günde bir puan vb.).
Gerçek veritabanının bu kuralları gerçekten uyguladığını ise SQL testleri kanıtlıyor. İki test
katmanı birbirini tamamlıyor.

Güvenlik testleri yine **bilerek bozarak** doğrulandı: takvim anahtarıyla yönetim, istek sınırının
kapatılması, konumun yuvarlanmaması ve rızanın zorunlu olmaması. Dördü de testlerce yakalandı. Bu
sırada kendi yazdığım bir kontrolün hiçbir şey kanıtlamadığını fark ettim [S-32].

Diğer sorunlar: test aracının mock'ları dosyanın başına taşıması [S-29], testlerin tip hatasına
rağmen geçmesi [S-30], 204 yanıtının gövdesi [S-33]. Bir de S-28'in dersi işe yaradı: format
kontrolü başarısız olunca `set -e` commit'i durdurdu.

Son adımda kod **gerçek Supabase projesine** karşı denendi. İlk denemede yanlış tür anahtar
girildiği anlaşıldı [S-34]. Doğru anahtarla 7 entegrasyon testinin 7'si geçti: konum veritabanında
gerçekten ~10 km'ye yuvarlanıyor (41.0789 → 41.1), "bildirim kapma" günde bir kez başarılı oluyor,
günde bir puan kuralı işliyor. Test kendi oluşturduğu her şeyi sildi; geride veri kalmadığı ayrıca
kontrol edildi.

**Ders:** Güvenlik özellikleri "çalışıyor" diye değil, "kapatınca test kırılıyor" diye kabul edilir.

---

## Oturum 7 — 2 Aralık 2026: saatlik bildirim, takvim, push

Sırayla:

1. **Takvim dosyası (ICS) yazıcısı:** Takvim uygulamalarının katı olduğu iki kural (özel karakterleri
   kaçırma ve 75 baytta satır katlama) property testleriyle doğrulandı.
2. **Saatlik bildirim çalışması:** Her abonenin kendi saat dilimindeki saati ve tarihi hesaplanıyor.
   Aynı ~10 km alandaki aboneler tek bir hava tahminini paylaşıyor. Bildirim önce "alınıyor", sonra
   gönderiliyor: hata olursa o günün bildirimi kaybolabilir ama **asla iki kez gitmez**.
   Property testi "zaman geri giderse" hatasını buldu [S-35].
3. **Uç noktalar:** Saatlik tetikleyici (`/api/cron`, gizli anahtarla), özel takvim bağlantısı ve
   tarayıcının abone olmak için ihtiyaç duyduğu açık anahtar.
4. **GitHub Actions zamanlayıcısı:** Her saat başı +5 dakikada tetikleyiciyi çağırıyor. Site
   yayına girene kadar kapalı.

Bu turda çıkan diğer sorunlar: kabuğun bir hatada durmaması [S-36], kod ile testin aynı yerde aynı
hatayı yapması [S-37], kilit dosyasının commit'e girmemesi [S-38]. Üçü de bir **kontrol adımı**
sayesinde yakalandı: lint, `git status` ve çıkış kodlarının ayrı ayrı yazdırılması.

**Ders:** Hata yapmamak mümkün değil. Hatayı **erken yakalayan** kontrolleri her adıma koymak
mümkün.

---

## Oturum 8 — 2 Aralık 2026: bildirim arayüzü, gizlilik sayfası, uygulama (PWA)

1. **Tarayıcı tarafı:** Bildirim izni, arka plan betiği (service worker), push aboneliği ve API
   çağrıları. Sunucu hata verirse tarayıcıdaki abonelik de geri alınıyor; yarım kayıt kalmıyor.
2. **"Bana haber ver" paneli:** Saat ve skor seçimi, açık rıza kutusu (işaretlenmeden buton
   çalışmıyor), takvim bağlantısı, bildirimleri kapatma. iPhone'da bildirimlerin sadece ana ekrana
   eklenen uygulamadan çalıştığı açıkça anlatılıyor.
3. **"Nasıldı?" puanlaması:** Sadece bildirim açık olanlara ve sadece gün batımı civarında.
4. **Gizlilik sayfası (TR + EN):** Tehdit modelindeki gizlilik tablosuyla birebir.
5. **Uygulama olarak ekleme (PWA):** Manifest ve ikonlar. İkonlar ek bir araç kurmadan Python'un
   standart kütüphanesiyle çizildi.
6. **T11 kontrolü:** Tarayıcıya giden kodda gizli ayar adı ya da sunucu kodu olup olmadığını tarayan
   bir CI adımı. Bilerek bir gizli isim eklenince CI'ı kırdığı görüldü.

Ayrıca: test ayarlarında commit'lenmiş bir deneme VAPID anahtarı fark edildi. Gerçekte hiçbir yerde
kullanılmıyordu, ama "anahtar şeklinde" değerler repoda durmasın diye artık her test çalışmasında
yeniden üretiliyor. Git geçmişinde gerçek bir Supabase anahtarı olmadığı da tarandı.

Sorunlar: tekrarlanamayan bir test hatası [S-39], aynı yapılandırma hatasının iki kez yapılması
[S-40], bir CommonJS kütüphanesinin yanlış taklit edilmesi [S-41].

---

## Oturum 9 — 2 Aralık 2026: canlıya alma öncesi kontrol

Canlıya almadan önce `pnpm build` çalıştırıldı ve Vercel'de de patlayacak bir hata bulundu [S-42];
düzeltildi. Arayüz ilk kez ekran görüntüsüyle görüldü (hava servisi sandbox'ta engelli olduğundan
test verisiyle; harita da aynı sebeple boştu, canlıda dolması beklenir).

Sırayla yapılanlar:

1. Canlıya çıkış öncesi zorunlu Opus güvenlik incelemesi (push, ICS token, cron, RLS, rate limit)
   `CLAUDE.md`'de duruyordu. Bunun yapılmadığı fark edildi; Fatih "Sonnet ile devam" dedi ve inceleme
   **canlıya aldıktan sonraya ertelendi**. Bu açık bir risk: yapılması gerekiyor.
2. Düzeltme için PR #9 açıldı. CI'da iki şey oldu: not dosyası Prettier'a takıldı [S-43]; e2e işi
   GitHub makinesinde npm zaman aşımı yüzünden hiç başlamadı (geçici altyapı sorunu, işi yeniden
   çalıştırınca geçti). Beş kontrol yeşil olunca PR merge edildi (`7739f20`).
3. Gizli değerler (`RATE_LIMIT_SALT`, `CRON_SECRET`, VAPID çifti) üretildi, bulut oturumunun geçici
   klasöründe bir dosyaya yazıldı (sohbete yazılmadı). Bu dosya yeni oturumda kullanılmayacak; orada
   yeniden üretilecek.
4. **Bulut oturumunun sınırı:** GitHub'ın Actions secret/variable yolu bu ortamdan proxy tarafından
   engelli (403); Vercel için araç yok; Chrome eklentisi bulut oturumuna bağlanamıyor (Remote
   Control listesinde Afterglow klasörü de yok). Yani Vercel ve GitHub ayarları bulutta
   yapılamıyor.
5. **Karar:** Canlıya alma işi, Fatih'in bilgisayarında çalışan **local** bir oturumda, Chrome
   eklentisiyle yapılacak. Önce repo masaüstüne klonlanır, oturum o klasörde açılır.

Çıkan ders: "AI her şeyi yapsın" hedefi için önce **AI'ın hangi araçlara erişebildiğini** kontrol
et. Bulut oturumu ≠ senin tarayıcın. Erişim yoksa işi erişimi olan yere taşı.

## Bu oturumdan çıkan tekrar kullanılabilir yöntem: hata ayıklama döngüsü

Yukarıdaki 25 sorunun neredeyse hepsi aynı döngüyle çözüldü. Bu döngüyü ezberle:

1. **Hatayı yeniden üret.** Tek seferlik bir hatayı düzeltemezsin. Tekrar üretebiliyorsan
   yarısını çözmüşsün demektir.
2. **Hata mesajını gerçekten oku.** Çoğu zaman cevap mesajın içinde yazıyor. Örnek: "MIME type
   ('text/html') is not executable" mesajı, sunucunun JS yerine HTML döndürdüğünü söylüyordu
   [S-15].
3. **Kök neden hakkında bir hipotez kur.** "Harita çalışmıyor" bir belirtidir. "Portta eski
   sunucu var" ise bir hipotezdir, test edilebilir.
4. **Sorunu gizleme, düzelt.** Testi gevşetmek, kuralı kapatmak, `as any` yazmak sorunu saklar.
   Örnek: [S-08]'de test değil kaynak değiştirildi.
5. **Doğrula.** Düzelttim sanmak yetmez, aynı komutu tekrar çalıştır.
6. **Mümkünse test ekle.** Aynı hata bir daha gelirse test yakalasın.
7. **Yaz.** Bu dosya ve [sorun-cozum.md](sorun-cozum.md) tam olarak bunun için var.

## Bir de şüphecilik kuralı

Bu oturumda üç kez "sonuç doğru mu?" diye durup bakıldı:

- 17:43 gün batımı saati doğru mu? [S-06]
- Erişilebilirlik testi gerçekten hata yakalayabiliyor mu? [S-21]
- Altı gün üst üste sıfır normal mi? [S-22]

İyi bir geliştirici sadece "çalışıyor mu?" diye sormaz, **"çalışıyor gibi görünmesi beni
yanıltıyor olabilir mi?"** diye de sorar.
