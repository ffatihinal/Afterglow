# Yayına alma rehberi (Faz 3)

Bu rehber Afterglow'u internete koyup telefonunda bildirim almana kadar olan adımları anlatır.
Tahmini süre: 20–30 dakika. Hepsi ücretsiz.

> **Gizli değerler hakkında tek kural:** Aşağıda üreteceğin gizli değerleri (secret) **hiçbir
> zaman sohbete, GitHub'a ya da bir dosyaya** yapıştırma. Sadece Vercel ve GitHub'ın "secret"
> alanlarına girilirler. Geçici olarak bir şifre yöneticisinde (ya da Notlar'da) tutup iş bitince
> silebilirsin.

## Adım 0 — PR'ı merge et

Faz 3'ün kodu `feat/notifications` dalında. CI yeşil olunca Claude sana haber verir. O zaman PR
sayfasında **Merge pull request → Confirm merge** de. Yayına alınan kod `main` dalındaki koddur.

## Adım 1 — Gizli değerleri üret (Mac Terminal, ~3 dk)

Terminal'i aç (Spotlight → "Terminal"). Her komutu ayrı ayrı yapıştırıp çalıştır.

**1a. İstek sınırlayıcı tuzu (`RATE_LIMIT_SALT`):**

```bash
openssl rand -base64 48
```

Çıkan satırı kopyala, "RATE_LIMIT_SALT" adıyla kaydet.

**1b. Saatlik tetikleyici şifresi (`CRON_SECRET`):** Aynı komutu bir kez daha çalıştır (farklı bir
değer çıkar), "CRON_SECRET" adıyla kaydet.

```bash
openssl rand -base64 48
```

**1c. Bildirim anahtar çifti (`VAPID_PUBLIC_KEY` ve `VAPID_PRIVATE_KEY`):** Önce anahtarı üret:

```bash
openssl ecparam -name prime256v1 -genkey -noout -out /tmp/vapid.pem
```

Açık anahtar (`VAPID_PUBLIC_KEY`, 87 karakter olmalı):

```bash
openssl ec -in /tmp/vapid.pem -pubout -outform DER 2>/dev/null | tail -c 65 | base64 | tr '/+' '_-' | tr -d '=\n'; echo
```

Özel anahtar (`VAPID_PRIVATE_KEY`, 43 karakter olmalı, **gizli**):

```bash
openssl ec -in /tmp/vapid.pem -outform DER 2>/dev/null | tail -c +8 | head -c 32 | base64 | tr '/+' '_-' | tr -d '=\n'; echo
```

İkisini de kaydettikten sonra geçici dosyayı sil:

```bash
rm /tmp/vapid.pem
```

> Bu tarif, sunucunun kullandığı kütüphaneyle denendi: üretilen çift geçerli imza atıyor ve açık
> anahtar özel anahtarla eşleşiyor.

**1d. Supabase secret key (`SUPABASE_SECRET_KEY`):** Supabase → Project Settings → API Keys →
**Secret keys** bölümündeki `sb_secret_…` ile başlayan anahtar (publishable değil, bkz. S-34).

## Adım 2 — Vercel (~10 dk)

1. <https://vercel.com/signup> → **Continue with GitHub**. Plan sorulursa **Hobby** (ücretsiz).
2. **Add New… → Project**. Listede `ffatihinal/Afterglow` yoksa **Adjust GitHub App
   Permissions** deyip bu repoya izin ver.
3. Afterglow'un yanındaki **Import**'a bas.
4. **Root Directory** satırında **Edit** → `apps/web` seç. Framework otomatik olarak **Next.js**
   görünmeli. Diğer ayarlara dokunma.
5. **Environment Variables** bölümüne şu 7 değeri tek tek ekle (Name / Value):

   | Name                  | Value                                      |
   | --------------------- | ------------------------------------------ |
   | `SUPABASE_URL`        | `https://rxfmakkohefwwbtqkszr.supabase.co` |
   | `SUPABASE_SECRET_KEY` | Adım 1d                                    |
   | `RATE_LIMIT_SALT`     | Adım 1a                                    |
   | `CRON_SECRET`         | Adım 1b                                    |
   | `VAPID_PUBLIC_KEY`    | Adım 1c, açık anahtar (87 karakter)        |
   | `VAPID_PRIVATE_KEY`   | Adım 1c, özel anahtar (43 karakter)        |
   | `VAPID_SUBJECT`       | `https://github.com/ffatihinal/Afterglow`  |

6. **Deploy**'a bas. 1–3 dakika sürer. Bitince bir adres verir, örneğin
   `https://afterglow-xxxx.vercel.app`. Bu adresi **sohbete yazabilirsin**, gizli değil.

## Adım 3 — GitHub'daki saatlik tetikleyici (~3 dk)

Repo sayfası → **Settings → Secrets and variables → Actions**.

1. **Secrets** sekmesi → **New repository secret**: Name `CRON_SECRET`, Value Adım 1b'deki
   değerin **aynısı**.
2. **Variables** sekmesi → **New repository variable**: Name `AFTERGLOW_URL`, Value Vercel'in
   verdiği adres (sonunda `/` olmadan).

Bundan sonra GitHub her saat başı +5 dakikada siteyi tetikler.

## Adım 4 — Telefonda dene (~5 dk)

- **iPhone:** Siteyi Safari'de aç → Paylaş → **Ana Ekrana Ekle**. Uygulamayı ana ekrandan aç
  (bildirimler iPhone'da sadece böyle çalışır).
- **Android:** Siteyi Chrome'da aç (istersen menüden "Ana ekrana ekle").

Sonra:

1. Bir yer seç, **Bana haber ver** panelinde rıza kutusunu işaretle → **Bildirimleri aç** →
   telefonun sorduğu bildirim iznine **İzin ver**.
2. **Deneme bildirimi gönder**'e bas. Birkaç saniye içinde "🌅 Afterglow deneme" bildirimi gelmeli.
3. Gelmezse Claude'a ne gördüğünü yaz. Telefonda bir hata mesajı çıktıysa aynen yaz.

## Sorun çıkarsa

- **Vercel build hatası:** Vercel'deki kırmızı log'un son 20 satırını Claude'a yapıştır (gizli
  değer içermez).
- **"Bildirimler bu sitede henüz etkin değil":** Vercel'de 7 değerden biri eksik ya da hatalı.
  Değer girdikten sonra Vercel'de **Redeploy** gerekir.
- **GitHub Actions'ta "Notify" kırmızı:** `CRON_SECRET` iki yerde aynı mı, `AFTERGLOW_URL` doğru mu?
