# 00 — Kurulum: monorepo, strict TypeScript, CI

## Monorepo nedir, neden kullanıyoruz?

Tek bir git reposunda birden fazla paket barındırmaya **monorepo** denir. Bu projede:

- `packages/core` → saf iş mantığı: güneş hesabı, hava verisi, skor
- `apps/web` → (sonraki aşama) arayüz ve API

`pnpm-workspace.yaml` bu paketleri birbirine bağlar. Web uygulaması `@afterglow/core` paketini
npm'den indirilmiş gibi import eder, ama kod aynı repodan gelir. Kazanç: skor motoru tek bir yerde
durur ve web, cron ve ileride mobil uygulama aynı kodu kullanır (bkz. ADR 0003).

## `strict` TypeScript ayarları ne işe yarıyor?

`tsconfig.base.json` içinde normalden daha sıkı birkaç ayar var:

| Ayar                         | Ne yakalar?                                                              |
| ---------------------------- | ------------------------------------------------------------------------ |
| `strict`                     | `null`/`undefined` kontrolü, örtük `any` yasağı vb.                      |
| `noUncheckedIndexedAccess`   | `arr[5]` ifadesinin tipi `T                                              | undefined` olur. Dizi sınır dışı hatalarını derleme anında yakalar. |
| `exactOptionalPropertyTypes` | `{ x?: number }` ile `{ x: undefined }` arasındaki farkı zorunlu kılar.  |
| `verbatimModuleSyntax`       | Sadece tip olan importların `import type` ile yazılmasını zorunlu kılar. |

İlk başta can sıkıcı gelebilir. Ama her biri, üretimde `Cannot read properties of undefined`
olarak patlayacak bir hatayı daha derleme anında yakalar.

## ESLint `strictTypeChecked`

ESLint, TypeScript'in tip bilgisini kullanarak kodu analiz eder. Bu projede gerçekten yakaladığı
şeyler:

- Gereksiz `as` tip dönüşümleri. Bunlar ya hiçbir işe yaramaz ya da yanlış bir şeyi gizler.
- `!` (non-null assertion) kullanımı. Bu operatör derleyiciye "bana güven, null değil" der.
  Üretim kodunda yasak, null durumunu açıkça ele alıyoruz. Testlerde ise serbest, çünkü yanlışsa
  test zaten patlar ve bu da istediğimiz şey (`eslint.config.js`).

## Tedarik zinciri güvenliği: `onlyBuiltDependencies`

npm paketleri kurulurken `postinstall` script'leri çalıştırabilir, yani bilgisayarında kod
çalıştırabilirler. Gerçek saldırılar bu yolla yapıldı (ör. 2018'deki event-stream olayı). pnpm 10
bu script'leri varsayılan olarak engeller. Biz yalnızca ihtiyaç duyduğumuz `esbuild` paketine izin
veriyoruz (`pnpm-workspace.yaml`).

## CI (Continuous Integration)

`.github/workflows/ci.yml` her push ve PR'da sırayla şunları çalıştırır:

1. `prettier --check` → format
2. `eslint` → kod kalitesi
3. `tsc` → tip kontrolü
4. `vitest --coverage` → testler ve kapsam eşiği (%90 altına düşerse CI kırmızı olur)

Böylece "benim makinemde çalışıyordu" durumu ortadan kalkar: kodun doğruluğunu temiz bir makine
kanıtlar. Workflow'daki `permissions: contents: read` satırı da önemli. Saldırıya uğramış bir
bağımlılık bile CI içinden repoya yazamaz (en az yetki ilkesi, _least privilege_).

## Alıştırmalar

1. `tsconfig.base.json` dosyasından `noUncheckedIndexedAccess` ayarını kaldır, `pnpm typecheck`
   çalıştır ve tekrar ekle. Hangi satırlarda neden `as` ya da `??` kullandığımızı gör.
2. Bir dosyada bilerek gereksiz bir `as number` yaz ve `pnpm lint` çalıştır.
3. `pnpm check` komutu CI'daki adımların hepsini yerelde çalıştırır. Commit'ten önce alışkanlık
   haline getir.
