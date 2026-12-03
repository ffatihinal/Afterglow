# Sorun → Çözüm kataloğu

Bu projede gerçekten yaşanan sorunların kaydı. Uydurma örnek yok: her kayıttaki hata mesajı,
geliştirme sırasında ekranda görülen mesajın kendisi. Aynı mesajı kendi ekranında görürsen buraya
bak.

Hikâyenin akışı içinde nerede çıktıklarını görmek için:
[03-gelistirme-gunlugu.md](03-gelistirme-gunlugu.md).

**Şablon:** her kayıt şu başlıkları taşır: _Belirti_ (ne gördük), _Kök neden_ (asıl sebep),
_Çözüm_, _Ders_ (genellenebilir kural) ve mümkünse _Kendin dene_.

| Kategori                                      | Kayıtlar                                                               |
| --------------------------------------------- | ---------------------------------------------------------------------- |
| [Ortam ve altyapı](#ortam-ve-altyapı)         | S-01, S-02, S-03, S-04, S-10, S-31, S-34                               |
| [Veri ve alan bilgisi](#veri-ve-alan-bilgisi) | S-05, S-06, S-09, S-22                                                 |
| [Araçlar ve build](#araçlar-ve-build)         | S-11, S-12, S-16, S-17, S-18, S-36, S-37, S-40                         |
| [Test](#test)                                 | S-07, S-08, S-19, S-20, S-21, S-27, S-29, S-30, S-33, S-35, S-39, S-41 |
| [Çalışma zamanı](#çalışma-zamanı)             | S-14, S-15                                                             |
| [Süreç ve öz-düzeltme](#süreç-ve-öz-düzeltme) | S-13, S-23, S-24, S-25, S-26, S-28, S-32, S-38                         |

---

## Ortam ve altyapı

### S-01 — Repo oluşturulamadı

- **Belirti:**
  ```
  This session can create only private GitHub repositories.
  ```
  Private olarak denenince:
  ```
  gh: Resource not accessible by integration (HTTP 403)
  ```
- **Kök neden:** Oturumun GitHub bağlantısı (entegrasyon) senin hesabında repo **oluşturma**
  yetkisine sahip değildi. Okuma ve push yetkisi ile oluşturma yetkisi ayrı şeyler.
- **Çözüm:** Repoyu GitHub arayüzünden sen açtın. Bu arada kod yerelde commit'lenmeye devam etti,
  iş durmadı.
- **Ders:** "403 Forbidden" = "kim olduğunu biliyorum ama buna iznin yok". "401 Unauthorized" =
  "kim olduğunu bilmiyorum". İkisi farklı sorunlardır ve farklı çözülür.

### S-02 — Push reddedildi

- **Belirti:**
  ```
  remote: Claude doesn't have GitHub access to ffatihinal/afterglow …
  fatal: unable to access 'https://github.com/ffatihinal/afterglow/': The requested URL returned error: 403
  ```
- **Kök neden:** Repo vardı ama Claude GitHub App o repoya kurulu değildi.
- **Çözüm:** GitHub App'in "Repository access" listesine Afterglow eklendi, push çalıştı.
- **Ders:** GitHub App'ler repo bazında yetki alır. Yeni bir repo açtığında, ona erişmesi gereken
  her uygulamayı o repoya ayrıca eklemen gerekebilir.

### S-03 — Hava API'sine ulaşılamadı

- **Belirti:**
  ```
  curl: (56) CONNECT tunnel failed, response 403
  ```
- **Kök neden:** Bulut ortamının ağ politikası sadece izin verilen host'lara bağlantıya izin
  veriyordu. `api.open-meteo.com` listede değildi. `CONNECT` mesajı hatanın Open-Meteo'dan değil
  **aradaki proxy'den** geldiğini gösteriyor.
- **Çözüm:** Sadece gereken 5 host'a (Open-Meteo'nun 4 alt alanı ve harita karoları) izin veren
  ayrı bir `afterglow` ortamı oluşturuldu. Diğer projelerin ortamına dokunulmadı.
- **Ders:** En az yetki ilkesi: "her yere izin ver" yerine tam olarak gerekenleri listele. Hata
  mesajında **kimin** reddettiğine bak: hedef sunucu mu, aradaki bir proxy mi?

### S-04 — Node `fetch` başarısız

- **Belirti:** `curl` aynı adrese ulaşabiliyorken Node betiği:
  ```
  TypeError: fetch failed
    [cause]: Error: getaddrinfo ENOTFOUND historical-forecast-api.open-meteo.com
  ```
- **Kök neden:** Node'un yerleşik `fetch`'i, `curl`'ün aksine `HTTPS_PROXY` ortam değişkenini
  varsayılan olarak **okumaz**. Proxy'yi atlayıp doğrudan DNS'e gitti, sandbox'ta da doğrudan
  DNS yok.
- **Çözüm:** `NODE_USE_ENV_PROXY=1` ile çalıştırmak (Node ≥ 22.21). `CLAUDE.md`'ye yazıldı.
- **Ders:** "Bir araçla çalışıyor, ötekiyle çalışmıyor" durumunda iki aracın **yapılandırmayı
  nereden okuduğunu** karşılaştır.
- **Kendin dene:** Proxy arkasındaki bir makinede aynı URL'ye `curl` ve `node -e "fetch(…)"` ile
  ayrı ayrı istek at.

### S-10 — "This repository moved"

- **Belirti:**
  ```
  remote: This repository moved. Please use the new location:
  remote:   https://github.com/ffatihinal/Afterglow.git
  ```
  Push yine de başarılı oldu.
- **Kök neden:** Remote adresi `afterglow` (küçük harf) yazılmıştı, repo adı `Afterglow`. GitHub
  yönlendiriyor ama uyarıyor.
- **Çözüm:** `git remote set-url origin https://github.com/ffatihinal/Afterglow.git`
- **Ders:** Uyarılar da okunmalı. Bugün sadece uyarı olan şey, yönlendirme kaldırıldığı gün hata
  olur.
- **Sonradan:** Düzeltme kalıcı olmadı. Oturumun çalışma süreci yeniden başlatıldıktan sonra remote
  adresi tekrar küçük harfe döndü (ortam repoyu kendi kaydettiği adresle yeniden bağladı) ve
  uyarı geri geldi. Tekrar düzeltildi. Ders: bir düzeltmenin **kalıcı** olup olmadığını, ortam
  yeniden başladıktan sonra tekrar kontrol et.

---

## Veri ve alan bilgisi

### S-05 — ECMWF görüş mesafesi `null`

- **Belirti:** Gerçek API yanıtında `"visibility_ecmwf_ifs025": [null, null, …]`.
- **Kök neden:** ECMWF modeli Open-Meteo'da bu değişkeni yayınlamıyor. Dokümanda belirtilmiyor.
- **Çözüm:** Zod şeması `null`'a izin veriyor. Kod `null`'ı "bilinmiyor" olarak ele alıyor ve o
  faktörü nötr tutuyor (`visibilityFactor(null) === 1`).
- **Ders:** `null` ile `0` aynı şey değildir. "Görüş 0 metre" sis demek, "görüş bilinmiyor"
  bilgi yok demek. `null`'ı 0'a çevirseydik her ECMWF tahmininde haksız yere sis cezası
  verecektik.

### S-06 — Gün batımı saati yanlış göründü ama doğruydu

- **Belirti:** İstanbul, 20 Kasım için hesap 14:43 UTC = **17:43** yerel saat çıktı. Akılda kalan
  bilgi "İstanbul'da kışın güneş 16:40 civarı batar" idi.
- **Kök neden:** Hafızadaki bilgi eskiydi. Türkiye 2016'dan beri yıl boyu **UTC+3** kullanıyor,
  eskiden kışın UTC+2'ydi. Hesap doğruydu.
- **Çözüm:** Kod değişmedi. Bağımsız bir kontrol (güneş öğlesi + gün uzunluğu) yapıldı ve
  yaz/kış gün dönümleri için referans değerli testler eklendi (`solar.test.ts`).
- **Ders:** Bir sonuç beklentine uymuyorsa önce **beklentini** sorgula. Bazen hatalı olan kod
  değil, kafandaki referanstır.

### S-09 — Aerosol varsayımı yanlıştı

- **Belirti:** Hata mesajı yok. Planda "orta düzey aerosol kırmızıyı güçlendirir" yazıyordu ve
  kod da öyle yazılmıştı (AOD 0.1–0.3 arası en yüksek puan).
- **Kök neden:** Popüler ama yanlış bir inanış. NOAA'dan Corfidi, alt atmosferdeki pus ve tozun
  renkleri **soldurduğunu** gösteriyor. Volkanik kırmızı gün batımları ise stratosferdeki
  aerosolden geliyor ve yerden ölçülen AOD bu ikisini ayırt edemiyor.
- **Çözüm:** `aerosolFactor` değiştirildi: temiz hava en yüksek puan. Bir property testi
  eklendi: "aerosol artınca faktör asla artmaz". Gerekçe kaynaklarıyla `docs/algorithm.md` §4'e
  yazıldı.
- **Ders:** Testler kodun **niyetine** uygun çalıştığını kanıtlar, niyetin doğru olduğunu
  kanıtlamaz. Niyeti kaynakla doğrula.

### S-22 — Skorlar sürekli düşük çıkıyor

- **Belirti:** Uygulamada 7 günün 6'sı 0–4 arası.
- **Kök neden:** Henüz belirsiz, ve bu kasıtlı olarak öyle bırakıldı. 30 günlük backtest:
  ortalama 26, en yüksek 70, 15 gün sönük, 7 gün yağmurlu, 9 gün batı ufku kapalı. Kasım İstanbul'u
  için mantıklı, ama hiçbir günün ≥75 olmaması eşiklerin sıkı olabileceğini düşündürüyor.
- **Çözüm:** Elle ayar **yapılmadı**. `CLAUDE.md`'ye kalibrasyon aşaması için açık soru olarak
  yazıldı. Karar gerçek kullanıcı puanlarıyla verilecek.
- **Ders:** Sonuçları "hoşuma gidecek" şekilde elle ayarlamak, modeli gerçeğe değil beklentine
  uydurmaktır. Önce veriye bak (dağılım, ortalama, uç değerler), sonra kanıtla karar ver.

---

## Araçlar ve build

### S-11 — Next.js `.js` dosyasını bulamadı

- **Belirti:** `next build`:
  ```
  Module not found: Can't resolve './weather/types.js'
  ```
- **Kök neden:** Çekirdek paket, modern ESM kuralına göre `.ts` dosyalarını `./x.js` olarak
  import ediyor. TypeScript bunu anlıyor, ama Next'in kullandığı webpack varsayılan olarak `.js`
  dosyasını arıyor ve diskte sadece `.ts` olduğu için bulamıyor.
- **Çözüm:** `apps/web/next.config.ts` içinde
  `resolve.extensionAlias = { '.js': ['.ts', '.tsx', '.js'] }`.
- **Ders:** Aynı kod farklı araçlarda farklı çözümlenebilir (TypeScript, Node, webpack, Vite).
  "Bir yerde çalışıyor, başka yerde çalışmıyor" ise araçların **modül çözümleme** kurallarına
  bak.

### S-12 — Build, ESLint yüzünden durdu

- **Belirti:** `next build` derlemeyi bitirdi ama şu hatalarla durdu:
  ```
  Error: Returning a void expression from an arrow function shorthand is forbidden.
  Error: This assertion is unnecessary since it does not change the type of the expression.
  ```
- **Kök neden:** Next.js build sırasında projenin ESLint ayarlarını da çalıştırıyor. Bizim
  ayarımız bilerek çok sıkı (`strictTypeChecked`).
- **Çözüm:** Kurallar kapatılmadı. Her ihlal tek tek düzeltildi: gereksiz `as` silindi, kısa ok
  fonksiyonlarına süslü parantez eklendi.
- **Ders:** Sıkı lint kuralları başta can sıkar ama gerçekten iş görür. Faz 1'de de aynı lint
  iki gereksiz tip dönüşümü yakalamıştı. Bir kuralı kapatmadan önce "bu kural neyi önlemeye
  çalışıyor?" diye sor.

### S-16 — ESLint yorumu build'i kırdı

- **Belirti:**
  ```
  Error: Definition for rule 'react-hooks/exhaustive-deps' was not found.
  ```
- **Kök neden:** Koda `// eslint-disable-next-line react-hooks/exhaustive-deps` yazılmıştı.
  Bu, başka projelerde sık görülen bir alışkanlık. Ama bu projede o kuralın eklentisi kurulu
  değil. Var olmayan bir kuralı kapatmaya çalışmak hata veriyor.
- **Çözüm:** Yorum silindi.
- **Ders:** Başka projelerden alışkanlıkla kod kopyalama. Her satır bu projenin bağlamında doğru
  olmalı.

### S-17 — `fast-check` bulunamadı

- **Belirti:**
  ```
  Error: Failed to resolve import "fast-check" from "test/sky.test.ts". Does the file exist?
  ```
- **Kök neden:** `fast-check` çekirdek paketin bağımlılığıydı, web paketinin değil. npm'in
  aksine pnpm paketleri yukarı taşımaz (_hoisting_ yapmaz): bir paket sadece kendi
  `package.json`'ında yazanları görebilir.
- **Çözüm:** `pnpm add -D fast-check` (web paketinde).
- **Ders:** Bu pnpm'in bir **özelliği**, hatası değil. npm'de "kazara çalışan" ama
  `package.json`'da yazmayan bağımlılıklar, başka bir makinede aniden kırılır. pnpm bunu en başta
  yakalar.

### S-18 — `sed` sessizce hiçbir şey yapmadı

- **Belirti:** `tsconfig.json`'a bir satır eklemek için `sed` çalıştırıldı, komut başarıyla
  bitti, ama ESLint hâlâ aynı hatayı verdi:
  ```
  … was not found by the project service. Consider either including it in the tsconfig.json …
  ```
- **Kök neden:** Prettier dosyayı daha önce yeniden biçimlendirip `"include": [...]` dizisini
  **birden fazla satıra** bölmüştü. `sed` tek satırlık eski metni aradı, bulamadı ve hata da
  vermedi.
- **Çözüm:** JSON dosyası metin olarak değil **yapı olarak** düzenlendi: Python ile okundu, diziye
  eleman eklendi, geri yazıldı.
- **Ders:** Metin bul-değiştir araçları eşleşme bulamayınca genelde sessiz kalır. Yapılandırılmış
  dosyaları (JSON, YAML) yapılarını bilen bir araçla düzenle. Her düzenlemeden sonra gerçekten
  değişip değişmediğini kontrol et.

---

## Test

### S-07 — Mock'taki `Response` ikinci kez okunamadı

- **Belirti:** Yeniden deneme testi:
  ```
  expected WeatherApiError: invalid JSON (HTTP 502) to match object { message: 'HTTP 502 down' }
  ```
- **Kök neden:** Mock her çağrıda **aynı** `Response` nesnesini döndürüyordu. `Response`
  gövdesi tek kullanımlık bir akıştır (_stream_): bir kez okunduktan sonra tekrar okunamaz. İkinci
  denemede gövde boş geldi ve "geçersiz JSON" hatası oluştu.
- **Çözüm:** Mock her çağrıda yeni bir `Response` üretecek şekilde değiştirildi:
  `vi.fn(() => Promise.resolve(json(…)))`.
- **Ders:** Hata kodda değil **testin kendisinde** olabilir. Bir test kırıldığında "kodum mu
  yanlış, testim mi?" diye ayrı ayrı sor.

### S-08 — Tip uyumsuzluğu: testi değil kaynağı düzeltmek

- **Belirti:**
  ```
  Type 'Mock<(url: string) => Promise<Response>>' is not assignable to type '{ (input: URL | RequestInfo, … }'.
    Type 'URL' is not assignable to type 'string'.
  ```
- **Kök neden:** HTTP istemcisi parametre olarak `typeof fetch` istiyordu, yani tarayıcı
  `fetch`'inin bütün varyasyonlarını. Oysa kod sadece `(url: string) => Promise<Response>`
  kullanıyordu.
- **Çözüm:** Testlere `as unknown as typeof fetch` yazıp geçmek yerine kaynakta dar bir tip
  tanımlandı: `export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>`
  (`packages/core/src/weather/http.ts`).
- **Ders:** Bir şeyi test etmek zorsa, bu çoğu zaman **tasarımın** bir şey söylemesidir. Bir
  fonksiyon gerçekten ihtiyacı olandan fazlasını istemesin.

### S-19 — E2E'de yarış durumu

- **Belirti:**
  ```
  Expected substring: "weather provider is not responding"
  Received string:    ""
  ```
- **Kök neden:** Mock "ilk isteği 502 ile başarısız yap, gerisi başarılı olsun" diye
  yazılmıştı. Ama sayfa açılınca ana kart **ve** 7 günlük şerit aynı anda istek atıyor. Hangisinin
  "ilk" olduğu her seferinde değişebiliyor. Hata bazen haftalık şeritteki bir kutuya düştü ve ana
  kart hiç hata göstermedi.
- **Çözüm:** "İlk istek" fikri bırakıldı. Testin açıkça kontrol ettiği bir bayrak eklendi:
  `state.failing = true` iken bütün istekler başarısız, test "Tekrar dene"ye basmadan önce
  `false` yapıyor (`apps/web/e2e/app.spec.ts`).
- **Ders:** Eşzamanlı işlerin **sırasına** dayanan testler kırılgandır (_flaky_). Testi sıraya
  değil, açıkça kontrol ettiğin bir duruma bağla.

### S-20 — Yanlış "alert" bulundu

- **Belirti:**
  ```
  locator resolved to <div role="alert" aria-live="assertive" id="__next-route-announcer__"></div>
  ```
- **Kök neden:** Next.js, ekran okuyucular için sayfaya **gizli** bir `role="alert"` öğesi
  ekliyor. Test sayfadaki "ilk alert"i aradığı için bizimkini değil onu buldu.
- **Çözüm:** Öğe metniyle seçildi:
  `getByRole('alert').filter({ hasText: 'weather provider is not responding' })`.
- **Ders:** Framework'ler sayfaya senin yazmadığın öğeler ekler. Seçicileri mümkün olduğunca
  özgül yaz. Kullanıcının gördüğü metne göre seçmek hem sağlam hem okunaklı.

### S-21 — "Başarısız olamayan test" kontrolü

- **Belirti:** Hata yok. Erişilebilirlik (axe) testi ilk seferde geçti. Bu tam olarak şüphe
  edilmesi gereken durum.
- **Kök neden:** Hiç başarısız olmayan bir test iki şey olabilir: kod gerçekten temiz, ya da
  test hiçbir şeyi kontrol etmiyor.
- **Çözüm:** Geçici bir testte sayfaya bilerek etiketsiz bir buton ve `alt`'sız bir resim
  eklendi. axe hemen yakaladı:
  ```
  detected: button-name(critical), image-alt(critical)
  ```
  Yani test gerçekten çalışıyor. Geçici test sonra silindi.
- **Ders:** Buna _mutation testing_ mantığı denir: kodu bilerek boz, testin kırıldığını gör.
  Kırılmıyorsa test bir şey kanıtlamıyordur.

---

## Çalışma zamanı

### S-14 — Ekran görüntüsü zaman aşımına uğradı

- **Belirti:**
  ```
  page.goto: Timeout 30000ms exceeded.
    - navigating to "http://localhost:3100/", waiting until "networkidle"
  ```
- **Kök neden:** `networkidle`, "500 ms boyunca hiç ağ isteği olmadı" demek. 7 günlük şerit art
  arda istek attığı için bu an hiç gelmedi.
- **Çözüm:** Genel bir "sayfa yüklendi" sinyali yerine **beklenen içerik** beklendi:
  `waitForSelector('.score-number')`.
- **Ders:** "Her şey bitti" sinyali modern uygulamalarda güvenilir değildir. Testte hep
  kullanıcının göreceği somut şeyi bekle.

### S-15 — Harita görünmüyor: portta eski sunucu

- **Belirti:** Harita canvas'ı hiç oluşmadı. Tarayıcı konsolunda:
  ```
  Refused to execute script from '…/_next/static/chunks/webpack-….js'
    because its MIME type ('text/html') is not executable
  Failed to load resource: the server responded with a status of 400 (Bad Request)
  ```
- **Kök neden:** Yeni build alınmadan önce eski sunucu durdurulmak istendi. Ama
  `pkill -f "next start"` asıl süreci (`next-server`) öldürmedi. Eski sunucu portta kalmaya devam
  etti ve yeni build'in dosya adlarını tanımadığı için JS yerine HTML hata sayfası döndürdü.
  Sorunun haritayla hiç ilgisi yoktu.
- **Teşhis sırası:** Önce "WebGL headless tarayıcıda yok mu?" hipotezi kuruldu ve WebGL'in var
  olduğu görüldü. Sonra konsol mesajları okundu: JS dosyası yerine HTML geliyordu. Bu, sorunun
  sunucuda olduğunu gösterdi. `ss -ltnp` ile port kontrol edilip doğru süreç öldürülünce
  çözüldü.
- **Ders:** Belirtinin göründüğü yer (harita) ile sorunun olduğu yer (sunucu süreci) farklı
  olabilir. Hipotezlerini en ucuz kontrolden başlayarak test et. Konsoldaki **ilk** hatayı oku;
  sonrakiler genelde onun yan etkisidir.

---

## Süreç ve öz-düzeltme

### S-13 — Gereksiz izinler ve ölü kod

- **Belirti:** Hata yok, kendi kendini gözden geçirme sırasında fark edildi.
  1. `pnpm-workspace.yaml`'deki kurulum betiği izin listesine "belki lazım olur" diye `sharp` ve
     `unrs-resolver` eklenmişti.
  2. API route'unda hiçbir zaman çalışmayacak bir `ZodError` yakalama dalı vardı, çünkü girdi
     zaten `safeParse` ile kontrol ediliyordu.
- **Kök neden:** Önceden tedbir alma refleksi. Ama birincisi bizzat `00-kurulum.md`'de
  yazdığımız "sadece incelenmiş ve gerçekten gereken paketler" kuralına aykırıydı.
- **Çözüm:** İkisi de geri alındı.
- **Ders:** Kendi yazdığın kurala sen de uy. "Belki lazım olur" diye eklenen her izin ve her kod
  dalı, okuyan herkes için yük ve potansiyel bir güvenlik açığıdır.

### S-23 — CI feature dalında çalışmadı

- **Belirti:** `feat/web-mvp` dalı push'landı. GitHub Actions'ta bu dal için hiç koşu çıkmadı ve
  bekleme döngüsü hiç bitmedi.
- **Kök neden:** `.github/workflows/ci.yml` sadece `push: branches: [main]` ve `pull_request`
  ile tetikleniyor. Bir dala push'lamak tek başına CI başlatmıyor.
- **Çözüm:** Kod değişmedi. Bu tasarım bilinçli: CI PR açıldığında çalışacak. Bekleme döngüsü
  durduruldu.
- **Ders:** "Neden olmuyor?" diye beklemeden önce **tetikleyici koşulu** oku. Bir şeyi
  beklerken döngüye mutlaka bir zaman sınırı koy.

### S-24 — Onaylanan plan kayboldu

- **Belirti:** Fatih sordu: "Eski mimari dosyası silindi mi?" İlk cevap "hayır,
  `docs/architecture.md` yerinde" oldu. Ama Fatih başka bir dosyayı kastediyordu: oturumun
  **plan dosyasını**. O dosyanın üzerine yeni bir planlama adımında yazılmıştı. İlk onaylanan
  plan hiçbir yerde tek parça halinde kalmamıştı.
- **Kök neden:** Plan dosyası oturuma ait **geçici** bir dosyaydı, repoda değildi. Yeni plan
  aynı dosyaya yazılınca eskisi gitti. İlk cevap da yanlış dosyaya bakarak verildi: soru tam
  anlaşılmadan cevaplandı.
- **Çözüm:** Plan metni hâlâ konuşma geçmişinde duruyordu. `docs/proje-plani.md` olarak repoya
  geri kondu ve sonuna "plandan sapmalar" tablosu eklendi.
- **Ders:** Önemli bir belge **sadece** geçici bir yerde durmamalı. Karar belgeleri git'e girer.
  Bir soruyu cevaplamadan önce "hangi dosyayı kastediyor?" diye emin ol.

### S-25 — Metin değiştirme diyagramı bozdu

- **Belirti:** `docs/architecture.md` içindeki Mermaid diyagramında bir satırı Python
  `str.replace` ile güncelledikten sonra çıktı şöyleydi:
  ```
  web -->|"/api/forecast"| core["apps/web (Next.js)<br/>score card, map, 7-day view"]
  ```
  Web uygulamasının etiketi yanlışlıkla `core` düğümüne yapışmıştı.
- **Kök neden:** Birbirine bağımlı birkaç satır ayrı ayrı bul-değiştir ile düzenlendi. Bir
  değişiklik diğerinin aradığı metni kaydırdı. S-18 ile aynı aile: yapılı içeriği düz metin gibi
  düzenlemek.
- **Çözüm:** Yamayı bir kez daha yamamak yerine diyagram bloğunun tamamı baştan yazıldı. Sonra
  çıktıya **gözle bakılarak** doğrulandı.
- **Ders:** Birbirine bağlı birkaç değişiklik gerekiyorsa bloğu bütün olarak yeniden yaz.
  Düzenlemeden sonra sonucu mutlaka oku; "komut hatasız bitti" ≠ "doğru oldu".

### S-26 — Sözlüğü sıralayan betik başlığı da "sıraladı"

- **Belirti:** Sözlüğe 7 yeni terim ekleyip bütün girdileri alfabetik sıralayan bir betik çalıştı,
  hata vermedi. Ama sonuca bakınca dosyanın başındaki **"Kısaltmalar:"** satırı ve `---`
  ayracı ortalarda bir yere, "Idempotent" ile "Jitter" arasına taşınmıştı.
- **Kök neden:** Betik, `**` ile başlayan her paragrafı bir sözlük girdisi saydı. "Kısaltmalar"
  satırı da `**Kısaltmalar:**` ile başlıyordu, yani betik için o da bir "terim"di ve sıralandı.
  S-25 ile aynı aile: yapıyı **varsayarak** düz metni düzenlemek. Bu hata S-25'in dersi yazıldıktan
  hemen sonra yapıldı.
- **Çözüm:** Bozuk dosya yamanmadı. Son commit'teki sağlam sürüm (`git show HEAD:…`) alındı, dosya
  önce `---` ayracından **başlık** ve **girdiler** diye ikiye bölündü ve sadece girdiler sıralandı.
  Sonuç gözle ve `git diff` ile kontrol edildi: 49 → 56 girdi; tek "silinme" görünen satır,
  alfabetik yerine taşınan "Idempotent" girdisi.
- **Ders:** Bir dosyayı programla dönüştürmeden önce o dosyanın **sınırlarını** (başlık, ayraç,
  gövde) açıkça ayır. Dönüştürmeden sonra `git diff` ile neyin silindiğine bak; beklemediğin bir
  silinme varsa dur. Bir dersi yazmak, onu uygulamayı garanti etmez; kontrol adımı bu yüzden var.

### S-27 — Güvenlik testi "yanlış sebeple" geçiyordu

- **Belirti:** Veritabanı migration'ı için güvenlik testleri yazıldı ve ilk denemede geçti. S-21'deki
  ders gereği migration bilerek bozuldu: `hit_rate_limit` fonksiyonundaki `revoke` satırı silindi.
  Testler yine geçti:
  ```
  [function revoke removed] =>  ALL SECURITY AND INTEGRITY CHECKS PASSED
  ```
- **Kök neden:** Test, tarayıcı rolünün (`anon`) fonksiyonu **çağıramadığını** kontrol ediyordu ve
  `anon` gerçekten çağıramıyordu. Ama sebep revoke değil, başka bir katmandı: fonksiyon, çağıranın
  yetkileriyle çalışıyor ve `anon`'un yazdığı tabloya yetkisi yok. Koruma ayaktaydı, ama test hangi
  katmanın koruduğunu ayırt edemiyordu. Tablo yetkileri bir gün gevşerse açık sessizce oluşacaktı.
- **Çözüm:** Davranış testlerinin yanına her savunma katmanını **ayrı ayrı** kontrol eden katalog
  testleri eklendi: RLS açık mı (`pg_class.relrowsecurity`), hiç politika var mı (`pg_policies`),
  `anon` tablo, fonksiyon ve sequence yetkisine sahip mi (`has_*_privilege`). Sonra 8 farklı bozma
  denendi ve 8'i de yakalandı. Örnek:
  ```
  [function revoke removed] => SECURITY: anon can execute public.hit_rate_limit
  ```
- **Ders:** "Saldırı başarısız oldu" testi, **hangi** önlemin onu durdurduğunu söylemez. Katmanlı
  savunmada (_defense in depth_) her katmanın kendi testi olmalı. Yoksa bir katman kaybolur ve
  diğeri onu saklar.
- **Kendin dene:** `supabase/migrations/0001_init.sql` içinden
  `alter table public.ratings enable row level security;` satırını sil ve `pnpm db:test` çalıştır
  (yerelde PostgreSQL gerekir).

### S-28 — Betik yarıda kırıldı ama commit yine yapıldı

- **Belirti:** Üç belgeyi güncelleyen bir Python betiği hata verdi:
  ```
  Traceback (most recent call last):
    File "<stdin>", line 6, in <module>
  AssertionError
  ```
  Ardından gelen `git commit` ve `git push` yine çalıştı. Commit'te üç dosya yerine sadece biri vardı.
- **Kök neden:** İki ayrı sorun üst üste bindi.
  1. Betik dosyaları **sırayla** düzenleyip yazıyordu. İlk dosya yazıldıktan sonra ikincisinin
     kontrolü (`assert`) başarısız oldu, yani iş yarım kaldı. Kontrol başarısız olmuştu çünkü
     Prettier tablo sütunlarındaki boşlukları değiştirmişti ve aranan metin artık birebir
     eşleşmiyordu.
  2. Komutlar **ayrı satırlarda** yazılmıştı. Kabuk (bash), bir satır hata verse bile sonraki
     satırı çalıştırır. `&&` ile bağlanmış olsalardı ya da `set -e` olsaydı zincir dururdu.
- **Çözüm:** Eksik kısımlar ayrı bir commit ile tamamlandı. Push edilmiş geçmiş yeniden yazılmadı.
  Düzeltme betiği önce **bütün** kontrolleri yapıyor, ancak hepsi geçerse dosyalara yazıyor. Tablo
  satırları sabit metinle değil, boşluk farkına dayanıklı bir desenle (regex) bulunuyor. Kabuk
  komutları `set -e` ile çalışıyor.
- **Ders:** Çok adımlı bir değişiklikte "hepsi ya da hiçbiri" kuralı: önce doğrula, sonra yaz.
  Kabukta hata sonrası durmayan bir zincir, yarım işi sessizce kalıcı hale getirir.
- **Kendin dene:** `false` ve `echo devam` komutlarını ayrı satırlara yazıp çalıştır, sonra aynısını
  başa `set -e` ekleyerek dene.

### S-29 — `vi.mock` değişkeni "henüz tanımlanmamış" dedi

- **Belirti:**
  ```
  Error: [vitest] There was an error when mocking a module. If you are using "vi.mock" factory,
  make sure there are no top level variables inside, since this call is hoisted to top of the file.
  Caused by: ReferenceError: Cannot access 'forecastSunset' before initialization
  ```
- **Kök neden:** Vitest, `vi.mock(...)` çağrılarını dosyanın **en üstüne taşır** (hoisting), çünkü
  sahte modül, import'lardan önce hazır olmalı. Mock içinde kullanılan `const forecastSunset = vi.fn()`
  satırı ise yerinde kaldı. Aynı dosya `@afterglow/core`'u en üstte import ettiği için mock hemen
  çalıştı ve değişken henüz oluşturulmamıştı.
- **Çözüm:** `const { forecastSunset } = vi.hoisted(() => ({ forecastSunset: vi.fn() }))`.
  `vi.hoisted` içindekiler de en üste taşınır.
- **Ders:** Test araçlarının "sihirli" davranışları (hoisting, otomatik mock) kodun yazıldığı sırayla
  çalışmamasına yol açabilir. Hata mesajı çözümü söylüyorsa onu oku.

### S-30 — Testler geçti ama TypeScript hata buldu

- **Belirti:** `vitest run` yeşildi, ama `tsc --noEmit` şunu söyledi:
  ```
  test/db.test.ts(175,16): error TS2339: Property 'message' does not exist on type 'boolean | Error'.
  ```
- **Kök neden:** Vitest test dosyalarını çalıştırırken **tip kontrolü yapmaz**, kodu sadece
  çevirip çalıştırır. Tip hatası olan bir test de geçebilir.
- **Çözüm:** Tip hatası düzeltildi. Bu yüzden CI'da `typecheck` ayrı bir adım ve test dosyalarını
  da kapsıyor.
- **Ders:** "Testler geçti" ile "kod doğru tiplenmiş" ayrı kontrollerdir. İkisi de CI'da çalışmalı.

### S-31 — Dışarıdan program indirme engellendi

- **Belirti:** Veritabanı istemcisini gerçek PostgREST ile denemek için GitHub'dan resmi bir program
  indirilip çalıştırılmak istendi:
  ```
  Permission for this action was denied by the Claude Code auto mode classifier.
  Reason: [Undermining Oversight].
  ```
- **Kök neden:** Ortamın güvenlik denetleyicisi, internetten indirilen bir programın çalıştırılmasını
  riskli buldu. Bu makul bir önlem: indirilen bir programın ne yaptığını önceden bilemezsin.
- **Çözüm:** Engel aşılmaya çalışılmadı, plan değişti:
  1. İstemci, gönderdiği HTTP isteklerini birebir kontrol eden sahte bir `fetch` ile test edildi.
  2. Gerçek PostgREST ile test, GitHub'ın CI makinelerinde standart bir servis olarak yapılacak
     (yapılacaklar listesinde).
  3. Son doğrulama, gerçek Supabase projesinde yapılacak.
- **Ders:** Bir güvenlik engeline takılınca "nasıl atlatırım?" değil, "aynı güveni başka nasıl elde
  ederim?" diye sor.

### S-32 — Anlamsız bir doğrulama "başarılı" dedi

- **Belirti:** Güvenlik testlerini kontrol etmek için dosyalar geçici olarak bozuldu, sonra yedekten
  geri yüklendi. Geri yüklemenin doğru olduğunu "kanıtlayan" komut şunu yazdı:
  ```
  auth.ts restored ok
  ```
- **Kök neden:** Komut, dosyayı git'teki sürümüyle karşılaştırıyordu. Ama dosya henüz git'te
  değildi, bu yüzden komut dosyayı **kendisiyle** karşılaştırdı. Bu kontrol hiçbir zaman başarısız
  olamazdı. Hata fark edilip kullanıcıya söylendi.
- **Çözüm:** Gerçek kanıt kullanıldı: bozuk satırların dosyada olmadığı `grep` ile gösterildi ve
  152 testin tamamı tekrar geçti.
- **Ders:** S-21'in tersi: başarısız olamayan bir **kontrol** de bir şey kanıtlamaz. "Bu kontrol
  hangi durumda kırmızı olurdu?" diye sor.

### S-33 — 204 yanıtı oluşturulamadı

- **Belirti:**
  ```
  TypeError: Response constructor: Invalid response status code 204
  ```
- **Kök neden:** Test yardımcısı her yanıta boş bir metin (`''`) gövde veriyordu. HTTP 204 ("içerik
  yok") yanıtının gövdesi olamaz, boş metin bile. Gövde `null` olmalı.
- **Çözüm:** Sahte `fetch`, gövde yoksa `null` veriyor.
- **Ders:** "Boş" ile "yok" farklıdır (S-05'teki `null` ve `0` farkına benzer).

### S-34 — Doğru anahtar sanılan yanlış anahtar

- **Belirti:** Gerçek Supabase'e karşı entegrasyon testi 7 testin 7'sinde de başarısız oldu:
  ```
  DbError: database request failed (401)
  ```
  Ham yanıt:
  ```
  {"code":"42501","hint":"Grant the required privileges to the current role with:
   GRANT SELECT ON public.subscriptions TO anon;","message":"permission denied for table subscriptions"}
  ```
- **Kök neden:** Hata mesajı rolü söylüyordu: istek **`anon`** rolüyle çalışmıştı. Anahtar geçersiz
  olsaydı "Invalid API key" denirdi; yani anahtar geçerliydi ama yanlış türdeydi. Supabase'te aynı
  sayfada iki anahtar var: tarayıcı için **publishable**, sunucu için **secret**. Forma publishable
  anahtar girilmişti.
- **Çözüm:** Form tekrar açıldı ve secret key girildi. Aynı istek `200` döndü, testlerin 7'si de geçti.
- **Yan fayda:** Hata, güvenlik tasarımımızın gerçek projede çalıştığını kanıtladı. Tarayıcı rolüyle
  gelen istek tabloya dokunamadı. Supabase'in kendi önerisi ("GRANT SELECT … TO anon") tam olarak
  bizim **yapmamamız** gereken şey.
- **Ders:** Hata mesajındaki ayrıntıları (rol adı, hata kodu) oku. "401" tek başına "yetkisiz" der,
  `role: anon` ise **neden** yetkisiz olduğunu söyler. Bir de: araçların önerdiği düzeltmeyi
  körü körüne uygulama; burada önerilen düzeltme güvenlik açığı açardı.

### S-35 — Property testi, geçmiş bir günün tekrar gönderilebildiğini buldu

- **Belirti:** "Hiçbir aboneye günde birden fazla bildirim gitmez" kuralını deneyen property testi
  birkaç saniyede şu karşı örneği buldu:
  ```
  Counterexample: [[{"hour":0,"threshold":0,"tz":"Europe/Istanbul"}],[0,21,0],0]
  AssertionError: expected 2 to be 1
  ```
  Yani: İstanbul'da gece 00'da bildirim isteyen bir abone; çalışmalar UTC 00:05, 21:05 ve **tekrar
  00:05**'te. Üçüncü çalışmanın saati ikincisinden **eski**.
- **Kök neden:** "Bu gün alındı mı?" kontrolü "son işlenen tarih bugünden **farklı mı**" diye
  bakıyordu. Saati geride kalmış bir çalışma (sunucular arası saat farkı, çok gecikmiş bir cron)
  geçmiş bir günü tekrar alabiliyordu.
- **Çözüm:** Kural **tek yönlü** (monotonic) yapıldı: sadece daha **ileri** bir tarih alınabilir
  (`last_notified_on < bugün`). Aynı kural gerçek veritabanı sorgusuna, sahte veritabanına, SQL
  testine ve gerçek Supabase entegrasyon testine eklendi. Gerçek projede "eski günü tekrar alma"
  denemesi `false` döndü.
- **Ders:** Örnek tabanlı testler senin aklına gelen senaryoları dener. Property testleri aklına
  gelmeyenleri. Zamanın geri gitmesi aklıma gelmemişti.

### S-36 — `set -e`, `&&` zincirinde çalışmıyor

- **Belirti:** Bir Python betiği hata verdi (`AssertionError`), ama kabuktaki sonraki komutlar yine
  çalıştı ve ekrana `TSC-OK` yazıldı. Komut `cd … && set -e && python3 - <<'EOF' …` şeklindeydi.
- **Kök neden:** Bash kuralı: `set -e`, `&&` veya `||` zincirinin **son olmayan** halkasındaki bir
  hatayı yok sayar. Betik zincirin ortasındaydı. Ayrıca betik dosyaları "önce hepsini kontrol et,
  sonra yaz" kuralına (S-28) uymadan tek tek yazıyordu; 3 dosyadan 2'si değişti.
- **Çözüm:** Kalan dosya ayrı ve doğrulanmış bir adımda düzeltildi. Bundan sonra önemli adımlarda
  her komutun çıkış kodu ayrı ayrı yazdırılıyor (`echo "exit=$?"`).
- **Ders:** "Hata olursa dur" ayarlarının istisnalarını bil. Emin değilsen çıkış kodunu kendin
  kontrol et.
- **Kendin dene:** `set -e; false && echo a; echo b` çalıştır: `b` yazdırılır.

### S-37 — Kaybolan ters bölü: kod ve test aynı hatayı yaptı

- **Belirti:** ESLint uyardı: `Unnecessary escape character: \;`. İncelenince takvim dosyasında
  noktalı virgüllerin **hiç kaçırılmadığı** (escape edilmediği) anlaşıldı. Testler geçiyordu.
- **Kök neden:** Kodda "ters bölü + noktalı virgül" yazılmak istenmişti. JavaScript'te bunun
  doğru yazımı **iki** ters bölüdür. Komutlar kabuğa iletilirken iki ters bölü + noktalı virgül
  dizisi **tek** ters bölüye indi; aynı satırdaki virgül örneği bozulmadı. Bu yüzden kod
  `\;` (yani sadece `;`) oldu. **Test de aynı yolla yazıldığı için** aynı hatayı içeriyordu: kod
  ve test birbirini doğruladı, gerçeği değil. Prettier suçlu değildi; küçük bir deneyle
  gösterildi.
- **Çözüm:**
  - Kodda ters bölü artık karakter koduyla üretiliyor (`String.fromCharCode(92)`).
  - Test, beklenen değeri **karakter kodlarıyla** kontrol ediyor ve bağımsız yazılmış bir çözücüyle
    "kaçır → çöz → aynısı" property testi yapıyor.
  - Eski hata geri getirildiğinde 2 testin kırıldığı gösterildi.
  - Ters bölü içeren dosyalar bundan sonra kabuk yerine dosya yazma aracıyla oluşturuluyor; repo
    aynı bozulma için tarandı.
- **Ders:** Beklenen değeri kodla **aynı yoldan** üreten test, kodla aynı hatayı yapar. Testi
  farklı bir yoldan doğrula (karakter kodu, tersine işlem, bağımsız bir referans).

### S-38 — Kilit dosyası commit'e girmedi

- **Belirti:** Commit'ten sonra `git status` hâlâ şunu gösteriyordu:
  ```
   M pnpm-lock.yaml
  ```
- **Kök neden:** `git add` sadece belirli klasörlere (`apps/web supabase .github`) yapıldı. Yeni
  kütüphanenin (`web-push`) kilit dosyasındaki kaydı repo kökündeydi ve dışarıda kaldı. CI
  `--frozen-lockfile` ile kurduğu için **CI kırılacaktı**.
- **Çözüm:** Kilit dosyası ayrı bir commit'le eklendi ve CI'daki gibi `--frozen-lockfile` kurulumu
  yerelde denenip geçtiği görüldü.
- **Ders:** Commit'ten sonra `git status` boş olmalı. Değilse neyin dışarıda kaldığına bak.

### S-39 — Bir kez başarısız olan, sonra hiç tekrarlanmayan test

- **Belirti:** Tam E2E koşusunda mobil klavye testi bir kez zaman aşımına uğradı:
  ```
  ✘ [mobile] › e2e/app.spec.ts:138:1 › is fully usable by keyboard: search, arrows, enter (5.4s)
  Error: expect(locator).toBeVisible() failed
  ```
- **Kök neden:** **Bilinmiyor**, ve bu dürüstçe böyle yazılıyor. Test tek başına 3 kez, tam koşuda 2 kez
  daha çalıştırıldı; hepsi geçti. Olası sebep, ilk koşunun yeni build'den hemen sonra "soğuk"
  sunucuyla başlaması. Ama kanıtlanamadı.
- **Çözüm:** Kodda değişiklik yapılmadı (kanıt olmadan "düzeltme" yapmak, sorunu saklamak olurdu).
  CI zaten başarısız bir testi bir kez yeniden deniyor. Tekrar olursa iz kaydı (`--trace on`) ile
  incelenecek.
- **Ders:** "Flaky" bir kök neden değildir. Tekrarlanamayan bir hatada yapılacak şey: denemeleri
  kaydet, varsayımını "kanıtlanmadı" diye işaretle, ve bir sonraki sefere kanıt toplayacak hazırlığı
  yap.

### S-40 — Aynı yapılandırma hatası iki kez: iç içe nesneyi "yaymak" birleştirmez

- **Belirti:** İlk seferde ESLint:
  ```
  Parsing error: …/public/sw.js was not found by the project service.
  ```
  İkinci seferde (birkaç dakika sonra, başka bir dosya için) ESLint tamamen çöktü:
  ```
  Error while loading rule '@typescript-eslint/await-thenable': You have used a rule which requires
  type information, but don't have parserOptions set to generate type information for this file.
  ```
- **Kök neden:** `{ ...hazirAyar, languageOptions: {...} }` yazınca `languageOptions` **birleşmez,
  tamamen değişir**: hazır ayarın içindeki `languageOptions` kaybolur. İlk seferde bu
  `languageOptions` için düzeltildi. İkinci seferde **aynı hata** `rules` alanında yapıldı.
- **Çözüm:** İç içe alanlar da ayrıca yayıldı: `rules: { ...disableTypeChecked.rules, … }`.
  Yapılandırma dosyasına iki yerde açıklama eklendi.
- **Ders:** JavaScript'te `...` sadece **bir seviye** kopyalar. Bir hatayı düzelttiğinde "bu hatanın
  başka nerede olabileceğini" de ara.

### S-41 — CommonJS kütüphanenin `default`'u ve mock

- **Belirti:**
  ```
  TypeError: default.generateVAPIDKeys is not a function
  ```
  ardından TypeScript: `Property 'default' does not exist on type 'typeof import("…/web-push")'`.
- **Kök neden:** `web-push` CommonJS bir kütüphane. Çalışma anında fonksiyonları `default` altında da
  duruyor, ama tip tanımları bunu söylemiyor. Test'teki mock `default`'u yanlış kaynaktan (isimli
  dışa aktarımlardan) kurmuştu. Test ayarları dosyası `generateVAPIDKeys` kullanmaya başlayınca eksik
  ortaya çıktı.
- **Çözüm:** Mock gerçek `default`'tan kuruldu ve tipi açıkça yazıldı
  (`WebPush & { default: WebPush }`).
- **Ders:** Bir kütüphaneyi taklit ederken (mock) onun **gerçek** şeklini kopyala, tahmin etme.

### S-42 — Vitest geçti ama `next build` kırıldı: route dosyasından fazladan export

- **Belirti:**
  ```
  Type error: Route "src/app/api/subscriptions/test/route.ts" does not match the required types of a Next.js Route.
    "TEST_LIMIT_PER_HOUR" is not a valid Route export field.
  ```
  Testler yeşildi; hata canlıya almadan önce yerelde `pnpm build` çalıştırınca çıktı.
- **Kök neden:** Next.js route dosyalarında sadece `GET`/`POST` gibi izinli isimler export edilebilir. Bir sabit gereksiz yere `export` edilmişti.
- **Çözüm:** `export` kaldırıldı.
- **Ders:** Testlerin geçmesi build'in geçeceği anlamına gelmez; canlıya almadan önce `build` çalıştır.
- **Kendin dene:** Bir route dosyasına `export const x = 1` ekleyip `pnpm build` çalıştır.

### S-43 — CI kırmızı: kendi yazdığım not dosyası Prettier'a takıldı

- **Belirti:**
  ```
  [warn] docs/learning/sorun-cozum.md
  [warn] Code style issues found in the above file. Run Prettier with --write to fix.
  ELIFECYCLE  Command failed with exit code 1.
  ```
- **Kök neden:** `pnpm check` kod düzeltmesinden sonra çalıştırıldı, ama öğrenme notları ondan sonra eklendi. Not dosyası biçimlendirilmeden commitlendi.
- **Çözüm:** `pnpm exec prettier --write` ile biçimlendirilip tekrar pushlandı.
- **Ders:** `pnpm check` en son değişiklikten SONRA çalışmalı. Not dosyaları da denetime dahil.
- **Kendin dene:** `sorun-cozum.md`'ye bilerek bir fazla boşluk koy, `pnpm format:check` çalıştır.
