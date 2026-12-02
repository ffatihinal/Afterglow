# 01 — Çekirdek: geometri, validasyon, dayanıklılık, test stratejisi

## 1. Küresel geometri: "batı" her gün farklı yerde

Güneş yılın her günü aynı yönde batmaz. İstanbul'da kışın yaklaşık **238°**'de (güneybatı),
yazın yaklaşık **302°**'de (kuzeybatı) batar. Bu yüzden ışık yolunu "tam batı" yerine gün batımı
**azimutu** boyunca örnekliyoruz.

`geo/geodesic.ts` içindeki `destination()` fonksiyonu "başlangıç noktası + yön + mesafe → varış
noktası" problemini, Dünya'yı küre kabul ederek çözer (büyük daire / _great circle_). Düz harita
üzerinde hesaplasaydık 300 km'de belirgin bir sapma oluşurdu.

**Neden 300 km'ye kadar bakıyoruz?** Ufka teğet giden bir güneş ışını, 10 km yükseklikteki bir
bulutu yaklaşık √(2·R·h) ≈ **357 km** uzakta yakalar. Yani senin tependeki bulutu aydınlatacak
ışık, yüzlerce km batıdan geliyor. Bu hesap testte de var (`tangentRayDistanceKm`).

## 2. Saat dilimi tuzağı

"Bugünün gün batımı" ifadesindeki "bugün", **gözlemcinin yerel tarihi** demek. Auckland'da
akşam, UTC'ye göre sabah saatlerine denk gelir. Honolulu'da ise UTC'de ertesi güne düşer. Bunun
için bir saat dilimi veritabanı kullanmadık. Bunun yerine yaklaşık **yerel güneş öğlesini**
(12:00 UTC − boylam/15 saat) hesaplayıp suncalc'a veriyoruz. `solar.test.ts` içindeki
Auckland/Honolulu testi tam olarak bu hatayı yakalamak için yazıldı.

## 3. Validasyon: "TypeScript tipleri runtime'da yoktur"

TypeScript tipleri derlenince silinir. API'den ne gelirse gelsin, `as ForecastResponse` dediğin
anda derleyici sana inanır. Bu yüzden dış dünyadan gelen her veri **Zod** şemasından geçiyor
(`weather/schema.ts`, `forecastRequestSchema`).

Gerçek veride yakaladığımız bir örnek: ECMWF modeli `visibility` alanını `null` olarak döndürüyor.
Bunu `0` kabul etseydik, "görüş mesafesi sıfır, sis var" sonucuna varıp skoru haksız yere
düşürürdük. Şema `null`'a izin veriyor ve kod bunu "bilinmiyor" olarak ele alıyor.

## 4. Dayanıklılık (reliability)

`weather/http.ts` içinde üç teknik var:

- **Timeout:** `AbortController` ile her istek en fazla 10 saniye sürer. Asılı kalan bir istek
  bütün cron'u kilitleyemez.
- **Yeniden deneme + exponential backoff:** Sadece geçici hatalar (ağ hatası, 429, 5xx) yeniden
  denenir. 400 gibi istemci hataları denenmez, çünkü tekrar denemek sonucu değiştirmez.
- **Jitter:** Bekleme süresi `random(0, base·2ⁿ)` olarak seçilir. Aynı anda hata alan çok sayıda
  istemcinin hep birlikte tekrar denemesi (_thundering herd_) böylece önlenir.

Bir de **zarif bozulma** (_graceful degradation_) var: hava kalitesi API'si çökerse tahmin
yine üretilir, sadece "aerosol bilinmiyor" uyarısı eklenir.

## 5. Bağımlılık enjeksiyonu (dependency injection)

`getJson(url, { fetch, sleep, random })`: dış dünyaya dokunan her şey parametre olarak
verilebiliyor. Testte sahte bir `fetch` veriyoruz ve "ilk istek 503 dönsün, ikincisi başarılı
olsun" gibi senaryoları ağa hiç çıkmadan, milisaniyeler içinde test ediyoruz. `FetchLike`
tipinin dar tutulmasının sebebi de bu: ihtiyacımız olan şey `fetch`'in tamamı değil, sadece
`(url, init) => Promise<Response>`.

Testte öğrendiğimiz bir ders: **`Response` gövdesi tek seferlik bir akıştır (stream).** Aynı
mock nesnesini iki kez döndürünce ikinci okuma patladı. Çözüm, her çağrıda yeni bir `Response`
üretmek.

## 6. Test stratejisi: dört katman

| Katman              | Ne test eder?                               | Örnek                                     |
| ------------------- | ------------------------------------------- | ----------------------------------------- |
| Birim (unit)        | Tek bir fonksiyon                           | `labelFor(74) === 'good'`                 |
| Senaryo             | Fiziksel beklenti                           | "Batıda alçak bulut varsa skor düşük"     |
| **Property-based**  | Her girdi için geçerli olması gereken kural | "Batıdaki bulut artınca skor asla artmaz" |
| Fixture / uçtan uca | Gerçek API yanıtıyla tüm boru hattı         | `forecast.test.ts`                        |

**Property-based test** (fast-check) bu projenin en değerli testleri. Tek bir örnek yazmak yerine
bir _kural_ yazıyorsun, kütüphane de binlerce rastgele gökyüzü üretip kuralı bozan bir örnek
arıyor. Bulursa onu en küçük hale indirip (_shrinking_) sana gösteriyor.

**Snapshot testi:** Kaydedilmiş gerçek İstanbul verisinin skoru bir dosyaya kaydedildi. Algoritmada
yapılan her değişiklik bu dosyada bir diff olarak görünür ve bilinçli olarak onaylanması gerekir
(`vitest -u`).

## 7. Literatür, varsayımları düzeltir

İlk planda "orta düzey aerosol kırmızıyı güçlendirir" diye yazmıştık. Kaynak taraması (Corfidi,
NOAA SPC) bunun tersini söyledi: alt atmosferdeki pus ve toz renkleri soldurur, en canlı gün
batımları temiz havada olur. Volkanik kırmızı gün batımları ise **stratosferdeki** aerosolden
kaynaklanır. Kodu kaynağa göre düzelttik ve "aerosol artınca skor asla artmaz" kuralını bir
property testiyle sabitledik. Ders: sezgiye değil kaynağa göre kodla, ve kararı belgele
(`docs/algorithm.md` §4).

## Alıştırmalar

1. `scoring/weights.ts` dosyasında `lightPathExponent` değerini 1.5'ten 3'e çıkar ve
   `pnpm test` çalıştır. Hangi testler kırıldı? Neden?
2. `scoring.test.ts` dosyasına "yağış başladıysa skor asla artmaz" kuralını property testi olarak
   ekle. İpucu: mevcut "humidity" testini kopyalayıp uyarla.
3. `pnpm backtest --days 14` çalıştır. Hatırladığın güzel bir gün batımının tarihine bak: skor
   ne demiş? Uyuşmayanları not et, bunlar kalibrasyon verisi olacak.
4. `geodesic.ts` içindeki `destination` formülünü kağıt üzerinde ekvatordan doğuya 1000 km için
   hesapla ve testteki sonuçla karşılaştır.
