import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Gizlilik · Privacy — Afterglow',
  description: 'What Afterglow stores, why, where and for how long.',
};

/**
 * Privacy notice (KVKK aydınlatma metni / GDPR notice). Kept in sync with
 * docs/security/threat-model.md §8: every statement here must be true of the code.
 */
export default function PrivacyPage() {
  return (
    <main className="page prose">
      <p>
        <Link href="/">← Afterglow</Link>
      </p>

      <article lang="tr" aria-labelledby="tr-title">
        <h1 id="tr-title">Gizlilik</h1>
        <p>
          Afterglow ücretsiz, ticari olmayan bir hobi projesidir. Hesap, e-posta, isim veya telefon
          numarası istemez; reklam ya da üçüncü taraf analiz aracı kullanmaz.
        </p>
        <h2>Ziyaret sayımı</h2>
        <p>
          Siteyi kaç kişinin kullandığını görmek için kendi sunucumuzda sayım yaparız. İzin
          vermezsen ya da soruyu yanıtlamazsan yalnızca kimliksiz toplamlar artar (sayfa
          görüntülenmesi, sorgu sayısı); IP adresin ve tarayıcı bilgin bunun için kullanılmaz ve
          saklanmaz. Sorduğumuz banta “Evet” dersen tarayıcında rastgele bir kimlik saklanır; bu
          kimliğin geri çevrilemez özetiyle gün, sorgu sayısı, cihaz türü (telefon/bilgisayar) ve
          dil kaydedilir, böylece tekrar gelenleri ayırt ederiz. Sorgulanan yerler (~10 km) sadece
          “Evet” diyenler için ve kişiyle ilişkilendirilmeden sayılır. Hukuki dayanak açık rızandır;
          istediğin an sayfanın altındaki “Sayım tercihi” ile geri alabilirsin ve kimliğin
          tarayıcından silinir. “Evet” yanıtın bir yıl sonra yeniden sorulur. Kayıtlar en fazla 13
          ay tutulur. Kötüye kullanımı sınırlamak için isteklerin IP adresinin geri çevrilemez özeti
          saatlik sınır için kısa süre tutulur.
        </p>
        <h2>Bildirimleri açmazsan</h2>
        <p>
          Seçtiğin yer o anki tahmini hesaplamak için sunucumuza gelir ve seninle ilişkilendirilerek
          saklanmaz. Hava durumu servisine (Open-Meteo) giden istekleri senin adına sunucumuz yapar;
          senin IP adresin onlara gitmez. Yer aramaları da sunucumuz üzerinden yapılır. Cihazının
          GPS konumu hiçbir zaman kullanılmaz.
        </p>
        <h2>Bildirimleri açarsan</h2>
        <ul>
          <li>
            <strong>Ne saklanır:</strong> seçtiğin yerin yaklaşık konumu (~10 km hassasiyetle), saat
            dilimin, bildirim saatin, skor eşiğin, dil tercihin ve tarayıcının sana bildirim
            ulaştırmak için verdiği teknik adres. Ayarlarını değiştirmeye yarayan anahtarlar
            veritabanında sadece geri çevrilemez özet olarak durur.
          </li>
          <li>
            <strong>Neden:</strong> öğlen telefonun kapalıyken bile, seçtiğin yer için gün batımını
            hesaplayıp sana haber verebilmek için. Hukuki dayanak açık rızandır.
          </li>
          <li>
            <strong>Nerede:</strong> Supabase üzerinde, İrlanda’daki (Avrupa Birliği) bir
            veritabanında. Bu, verinin Türkiye dışına aktarılması anlamına gelir.
          </li>
          <li>
            <strong>Ne kadar süre:</strong> bildirimleri kapatana kadar. “Bildirimleri kapat”a
            bastığın an kaydın silinir. Tarayıcının bildirim adresi geçersiz olursa (ör. siteyi
            silersen) kayıt otomatik silinir.
          </li>
          <li>
            <strong>Puanlar:</strong> “Nasıldı?” sorusuna verdiğin puanlar tahminleri iyileştirmek
            için kullanılır. Bildirimleri kapattığında puanların aboneliğinden ayrılarak anonim
            olarak (~10 km konum ve tarih ile) kalır.
          </li>
        </ul>
        <h2>Üçüncü taraflar</h2>
        <ul>
          <li>
            Harita görselleri doğrudan tarayıcından OpenFreeMap’ten yüklenir; bu sırada IP adresini
            görürler.
          </li>
          <li>
            Bildirimler tarayıcının push servisi (Google, Apple, Mozilla veya Microsoft) üzerinden
            iletilir; içerik şifrelidir ve konum içermez.
          </li>
          <li>
            Barındırma sağlayıcıları (Vercel, Supabase) kendi kayıtlarında IP adreslerini kısa süre
            tutar.
          </li>
        </ul>
        <h2>Cihazında saklananlar</h2>
        <p>
          Dil tercihin, son seçtiğin yer, sayım tercihin ve bildirim ayarlarını yönetmeye yarayan
          anahtar tarayıcının yerel depolamasında durur. Bunlar sitenin çalışması için gereklidir.
          Rastgele ziyaretçi kimliği yalnızca izin verirsen saklanır. Çerez kullanılmaz.
        </p>
        <h2>Hakların</h2>
        <p>
          Verini istediğin an silebilirsin: sitede “Bildirimleri kapat”a basman yeterli. Hesap
          olmadığı için başka bir kimlik doğrulaması gerekmez. Sorular için projenin GitHub
          sayfasından iletişime geçebilirsin.
        </p>
      </article>

      <hr />

      <article lang="en" aria-labelledby="en-title">
        <h1 id="en-title">Privacy</h1>
        <p>
          Afterglow is a free, non-commercial hobby project. It asks for no account, e-mail, name or
          phone number, and uses no advertising or third-party analytics trackers.
        </p>
        <h2>Visit counting</h2>
        <p>
          To see how many people use the site, our own server counts visits. If you decline or do
          not answer, only totals without any identifier go up (page views, number of queries); your
          IP address and browser details are not used for this and are not stored. If you answer
          “Yes” to our banner, a random id is kept in your browser; an irreversible digest of it is
          stored with the day, the number of queries, the device type (phone or computer) and the
          language, so that returning visitors can be told apart. Queried places (~10 km) are
          counted only for people who said “Yes”, and are not linked to a person. The legal basis is
          your consent; you can withdraw it at any time with “Counting preference” at the bottom of
          the page, and the id is removed from your browser. A “Yes” is asked again after one year.
          Records are kept for at most 13 months. To limit abuse, an irreversible digest of a
          request's IP address is held briefly for an hourly rate limit.
        </p>
        <h2>If you do not turn on alerts</h2>
        <p>
          The place you choose reaches our server to compute that forecast and is not stored in
          connection with you. Our server calls the weather service (Open-Meteo) on your behalf, so
          your IP address is not sent to it; place searches go through our server too. Your device’s
          GPS location is never used.
        </p>
        <h2>If you turn on alerts</h2>
        <ul>
          <li>
            <strong>What is stored:</strong> the approximate location of the place you chose (~10 km
            precision), your time zone, alert hour, score threshold, language, and the technical
            address your browser provides for delivering notifications. The keys that let you change
            your settings are stored only as irreversible hashes.
          </li>
          <li>
            <strong>Why:</strong> to compute tonight’s sunset for your place at midday, while your
            phone is idle, and notify you. The legal basis is your explicit consent.
          </li>
          <li>
            <strong>Where:</strong> in a Supabase database in Ireland (European Union).
          </li>
          <li>
            <strong>How long:</strong> until you turn alerts off, which deletes your record
            immediately. If your browser’s notification address stops working (e.g. you remove the
            site), the record is deleted automatically.
          </li>
          <li>
            <strong>Ratings:</strong> answers to “How was the sunset?” are used to improve the
            forecast. When you turn alerts off, your ratings are detached from you and kept
            anonymously (date and ~10 km location).
          </li>
        </ul>
        <h2>Third parties</h2>
        <ul>
          <li>
            Map images load directly from OpenFreeMap in your browser, which therefore sees your IP
            address.
          </li>
          <li>
            Notifications travel through your browser’s push service (Google, Apple, Mozilla or
            Microsoft); the content is encrypted and contains no location.
          </li>
          <li>Hosting providers (Vercel, Supabase) keep IP addresses briefly in their own logs.</li>
        </ul>
        <h2>Stored on your device</h2>
        <p>
          Your language, last chosen place, counting preference and the key that manages your alerts
          are kept in your browser’s local storage; they are necessary for the site to work. The
          random visitor id is kept only if you agree. No cookies are used.
        </p>
        <h2>Your rights</h2>
        <p>
          You can delete your data at any time by pressing “Turn off alerts”. As there are no
          accounts, no other verification is needed. For questions, use the project’s GitHub page.
        </p>
      </article>
    </main>
  );
}
