import 'server-only';
import type { AdminStats } from './db';

/**
 * Every outside service the app depends on, with its free-plan limit and, where we can measure
 * it from our own counters, current usage. Limits checked December 2026 against the providers'
 * pricing pages; update them here when a provider changes its plan.
 */
export interface ServiceUsage {
  name: string;
  plan: string;
  note: string;
  meters: { label: string; used: number; limit: number }[];
}

/** One forecast asks for 6 locations plus air quality; assume the provider counts each. */
const CALLS_PER_FORECAST = 7;

export function serviceUsage(stats: AdminStats): ServiceUsage[] {
  const sum = (field: 'today' | 'month', ...metrics: string[]) =>
    stats.counters
      .filter((c) => metrics.includes(c.metric))
      .reduce((total, c) => total + c[field], 0);
  const openMeteo = (field: 'today' | 'month') =>
    sum(field, 'forecast', 'forecast_error') * CALLS_PER_FORECAST +
    sum(field, 'geocode', 'geocode_error');

  return [
    {
      name: 'Open-Meteo (hava, hava kalitesi, yer arama)',
      plan: 'Ücretsiz, ticari olmayan kullanım',
      note: 'Tahmini üst sınır: her tahmin 7 çağrı sayılır. 600/dakika ve 5.000/saat sınırı da var.',
      meters: [
        { label: 'Bugün (çağrı)', used: openMeteo('today'), limit: 10_000 },
        { label: 'Bu ay (çağrı)', used: openMeteo('month'), limit: 300_000 },
      ],
    },
    {
      name: 'Vercel (barındırma)',
      plan: 'Hobby',
      note: 'Sadece saydığımız fonksiyon çağrıları; gerçek toplam ve 100 GB trafik için Vercel panosuna bak.',
      meters: [
        {
          label: 'Bu ay (fonksiyon çağrısı)',
          used: sum('month', 'forecast', 'forecast_error', 'geocode', 'geocode_error'),
          limit: 1_000_000,
        },
      ],
    },
    {
      name: 'Supabase (veritabanı)',
      plan: 'Free',
      note: '5 GB çıkış trafiği; proje 1 hafta kullanılmazsa duraklatılır (saatlik iş bunu önler).',
      meters: [
        { label: 'Veritabanı (MB)', used: Math.round(stats.databaseBytes / 2 ** 20), limit: 500 },
      ],
    },
    {
      name: 'GitHub Actions (saatlik bildirim)',
      plan: 'Herkese açık repo',
      note: 'Ücretsiz, dakika sınırı yok. 60 gün repo hareketsiz kalırsa zamanlanmış iş durur.',
      meters: [],
    },
    {
      name: 'OpenFreeMap (harita)',
      plan: 'Ücretsiz',
      note: 'Yayımlanmış bir kota yok; hizmet garantisi de yok.',
      meters: [],
    },
    {
      name: 'Tarayıcı push servisleri (Google, Apple, Mozilla, Microsoft)',
      plan: 'Ücretsiz',
      note: 'Pratikte sınır yok.',
      meters: [],
    },
  ];
}
