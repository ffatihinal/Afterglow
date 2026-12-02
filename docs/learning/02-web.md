# 02 — Web: Next.js, API tasarımı, erişilebilirlik, E2E testleri

## 1. Neden `apps/web` ayrı, `packages/core` ayrı?

Web uygulaması sadece **sunum ve HTTP** işini yapar; skor mantığı çekirdekte kalır
(`/api/forecast` route'u `forecastSunset()` fonksiyonunu çağırır). Bunun faydası testte
görünür: route testinde çekirdek tamamen sahte (`vi.mock`) ve sadece **HTTP kuralları**
doğrulanıyor (hangi hata → hangi durum kodu).

## 2. API tasarımı: hata → durum kodu

| Durum                         | Kod | Neden                                          |
| ----------------------------- | --- | ---------------------------------------------- |
| Geçersiz lat/lon/tarih        | 400 | İstemci hatası; tekrar denemek işe yaramaz     |
| Kutup gecesi (güneş batmıyor) | 422 | İstek geçerli ama bu girdiyle işlenemiyor      |
| Hiçbir model veri vermedi     | 503 | Geçici, sonra tekrar denenebilir               |
| Hava servisi çöktü            | 502 | _Bad Gateway_: bizim değil, upstream'in sorunu |
| Beklenmeyen hata              | 500 | Detay istemciye **sızdırılmaz** (testi var)    |

Hata gövdeleri hep `{ error, message }`. Arayüz `error` kodunu kendi dilindeki metne çevirir.

## 3. Önbellek ve gizlilik: tek hamlede ikisi

Koordinatlar sunucuya girer girmez **2 ondalığa (~1 km)** yuvarlanır. Bu iki işe yarar:

1. Gizlilik: kullanıcının tam konumunu hiçbir yerde tutmuyoruz.
2. Önbellek: aynı mahalledeki herkes aynı URL'yi ister, CDN tek bir yanıtı paylaşır.
   `Cache-Control: s-maxage=1800, stale-while-revalidate=7200` ile Open-Meteo'nun ücretsiz
   günlük limitinin altında kalırız.

## 4. React'te dikkat edilen yerler

- **Hydration:** `localStorage` render sırasında okunsaydı sunucu HTML'i ile tarayıcı
  uyuşmazdı. Bu yüzden varsayılan değerle başlayıp `useEffect` içinde tercihleri yüklüyoruz.
- **İptal edilebilir istekler:** `useForecast` ve arama kutusu `AbortController` kullanır.
  Kullanıcı hızlı yer değiştirirse eski isteğin cevabı yenisinin üstüne yazamaz (_race condition_).
- **Debounce:** arama kutusu 300 ms bekler. Her tuşta API'ye gitmeyiz.
- **Eşzamanlılık sınırı:** 7 günlük şerit istekleri `mapLimit(…, 3)` ile en fazla 3 paralel
  yapılır; ücretsiz API'yi dürtmeyelim.
- **Bozuk `localStorage`:** her okuma Zod'dan geçer; eski sürümden kalan çöp veri uygulamayı
  çökertmez, yok sayılır (`storage.test.ts`).
- **Harita:** WebGL tarayıcıda çalışır, bu yüzden `dynamic(…, { ssr: false })` ile ayrı bir
  pakete alındı ve ilk sayfa yüklemesini yavaşlatmaz.

## 5. Erişilebilirlik (a11y) — nasıl _kanıtlıyoruz_?

- Arama kutusu ARIA 1.2 **combobox** deseni: `role=combobox`, `aria-expanded`,
  `aria-activedescendant`, klavye (↑ ↓ Enter Esc).
- Faktör çubukları `role=meter` ve `aria-valuenow` taşır. Yani ekran okuyucu "Batı ufku, 90"
  der.
- İyi/kötü nedenler **yalnızca renkle** gösterilmez; ✓ / ✗ simgeleri de var (renk körlüğü).
- Harita bir görsel olduğu için altına aynı veriyi veren **metin listesi** konuldu.
- `prefers-reduced-motion` ve 44 px minimum dokunma alanı.
- **axe-core** ile her E2E koşusunda WCAG 2.1 AA taraması yapılır. Taramanın gerçekten
  başarısız olabildiğini, bilerek etiketsiz bir buton ekleyip `button-name (critical)`
  uyarısının çıktığını görerek doğruladık. Hiç başarısız olamayan bir test bir şey kanıtlamaz.

> Otomatik araçlar sorunların yalnızca bir kısmını yakalar. Gerçek ekran okuyucuyla
> (VoiceOver/NVDA) elle denemek hâlâ gerekli.

## 6. E2E testleri neden ağı sahte kullanıyor?

Playwright testleri `page.route()` ile `/api/forecast`, geocoding ve harita karolarını sahteler.
Böylece:

- Test **deterministik**: gerçek hava durumu değişse bile "82 / Muhteşem" hep aynı çıkar.
- Test **hızlı** ve CI'da Open-Meteo'nun yavaşlığından etkilenmez.
- Hata durumları (502) istediğimiz an üretilebilir.

Bunun bedeli: gerçek API'yle entegrasyon bu testlerde doğrulanmaz. O iş çekirdekteki
kaydedilmiş gerçek yanıtlar (fixture) ve `pnpm backtest` ile yapılıyor.

Yarışma (_race_) hatası dersi: ilk yazdığım "ilk istek 502 dönsün" mock'u güvenilmezdi, çünkü ana
kart ve haftalık şerit **aynı anda** istek atıyor ve hangisinin "ilk" olduğu belli değil. Çözüm:
başarısızlığı açıkça kontrol edilebilir bir bayrak yaptık (`state.failing`).

## 7. CSP (Content-Security-Policy)

Ayrıntı ve kabul edilen tavizler: [ADR 0005](../adr/0005-csp-and-security-headers.md).
Politikayı yazmak kolay, **doğrulamak** zor: harita blob worker'ları ve farklı host'lar
kullandığı için bir tarayıcıda gerçekten açıp "CSP ihlali yok" demek gerekti.

## Alıştırmalar

1. `next.config.ts` içindeki CSP'den `https://tiles.openfreemap.org` kaynağını `img-src`'den
   çıkar, `pnpm build && pnpm start` yap ve tarayıcı konsoluna bak. Hangi ihlal görünüyor?
2. `e2e/app.spec.ts` içindeki bir `aria-label`'ı kaldır ve axe testinin kırıldığını gör.
3. `useForecast` içindeki `controller.abort()` satırını sil, yer adını hızlı hızlı değiştir.
   Ekranda yanlış şehrin skoru kalabiliyor mu? (Yarış durumu.)
4. `WeekStrip` içindeki `mapLimit` sınırını 3'ten 7'ye çıkar ve ağ sekmesinde farkı izle.
