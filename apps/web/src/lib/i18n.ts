import type { ReasonCode, ScoreLabel } from '@afterglow/core';

export type Lang = 'tr' | 'en';
export const LANGS: readonly Lang[] = ['tr', 'en'];

export interface Messages {
  appName: string;
  tagline: string;
  searchPlaceholder: string;
  searchLabel: string;
  searchHint: string;
  today: string;
  tomorrow: string;
  sunsetAt: (time: string) => string;
  goldenHour: string;
  civilDusk: string;
  confidence: string;
  confidenceLevel: { high: string; medium: string; low: string };
  whyTitle: string;
  factorsTitle: string;
  weekTitle: string;
  loading: string;
  retry: string;
  errors: Record<string, string>;
  noResults: string;
  labels: Record<ScoreLabel, string>;
  factors: Record<'lightPath' | 'canvas' | 'overhead' | 'clarity' | 'precip', string>;
  factorHints: Record<'lightPath' | 'canvas' | 'overhead' | 'clarity' | 'precip', string>;
  reasons: Record<ReasonCode, string>;
  language: string;
  footerData: string;
  scoreOutOf: (n: number) => string;
  mapTitle: string;
  mapAria: (azimuth: number) => string;
  mapClear: string;
  mapBlocked: string;
  mapHere: string;
  mapLowCloud: string;
  mapHighCloud: string;
  pushTitle: string;
  pushBody: (score: number, label: string, time: string) => string;
}

export const messages: Record<Lang, Messages> = {
  en: {
    appName: 'Afterglow',
    tagline: 'Is tonight’s sunset worth watching?',
    searchPlaceholder: 'Search a city or neighbourhood…',
    searchLabel: 'Search location',
    searchHint: 'Type at least 2 letters, then pick a place from the list.',
    today: 'Today',
    tomorrow: 'Tomorrow',
    sunsetAt: (t) => `Sunset ${t}`,
    goldenHour: 'Golden hour',
    civilDusk: 'Blue hour ends',
    confidence: 'Confidence',
    confidenceLevel: { high: 'high', medium: 'medium', low: 'low' },
    whyTitle: 'Why this score',
    factorsTitle: 'Factors',
    weekTitle: 'Next 7 days',
    loading: 'Reading the sky…',
    retry: 'Try again',
    errors: {
      invalid_request: 'That location or date is not valid.',
      no_sunset: 'The sun does not set here on this date.',
      no_data: 'No weather model has data for this place yet.',
      upstream: 'The weather provider is not responding. Please try again shortly.',
      internal: 'Something went wrong on our side.',
      network: 'Could not reach the server. Check your connection.',
    },
    noResults: 'No places found.',
    labels: { dull: 'Dull', fair: 'Fair', good: 'Good', spectacular: 'Spectacular' },
    factors: {
      lightPath: 'Western horizon',
      canvas: 'Cloud canvas',
      overhead: 'Clear overhead',
      clarity: 'Air clarity',
      precip: 'Rain',
    },
    factorHints: {
      lightPath: 'Is the path of the sunlight clear of low cloud?',
      canvas: 'Is there mid/high cloud to light up?',
      overhead: 'Low cloud right above you hides the show.',
      clarity: 'Haze, humidity and visibility.',
      precip: 'Rain at sunset hurts; rain just before it cleans the air.',
    },
    reasons: {
      light_path_clear: 'The western horizon is clear, so sunlight can reach the clouds.',
      light_path_partly_blocked: 'Some low cloud to the west may dim the light.',
      light_path_blocked: 'Low cloud on the western horizon blocks the light.',
      canvas_ideal: 'Just the right amount of cloud above to catch the colours.',
      clear_sky: 'A cloudless sky: clean, but expect a plain gradient.',
      canvas_thin: 'Only a few clouds to catch the light.',
      canvas_heavy: 'Thick cloud cover above may swallow the colours.',
      overhead_low_clouds: 'Low cloud overhead hides the sky.',
      hazy: 'Haze or humidity will wash out the colours.',
      clean_air_after_rain: 'Rain just cleared the air, which often deepens colours.',
      raining: 'It is expected to rain around sunset.',
      afterglow_likely: 'High cloud: stay 10–20 minutes after sunset for the afterglow.',
      models_disagree: 'Weather models disagree, so this forecast is uncertain.',
      aerosol_unknown: 'Air-quality data is unavailable; haze is estimated.',
    },
    language: 'Language',
    footerData: 'Weather data by Open-Meteo (CC BY 4.0). Forecasts are estimates, not guarantees.',
    scoreOutOf: (n) => `${n} out of 100`,
    mapTitle: 'Where the light comes from',
    mapAria: (a) =>
      `Map showing the direction of the setting sun, ${a} degrees, with cloud conditions along it`,
    mapClear: 'clear',
    mapBlocked: 'low cloud',
    mapHere: 'Here',
    mapLowCloud: 'low cloud',
    mapHighCloud: 'high cloud',
    pushTitle: '🌅 A sunset worth watching tonight',
    pushBody: (score, label, time) => `${label} (${score}/100) · Sunset ${time}`,
  },
  tr: {
    appName: 'Afterglow',
    tagline: 'Bu akşamki gün batımı izlemeye değer mi?',
    searchPlaceholder: 'Şehir veya mahalle ara…',
    searchLabel: 'Konum ara',
    searchHint: 'En az 2 harf yaz, sonra listeden bir yer seç.',
    today: 'Bugün',
    tomorrow: 'Yarın',
    sunsetAt: (t) => `Gün batımı ${t}`,
    goldenHour: 'Altın saat',
    civilDusk: 'Mavi saat sonu',
    confidence: 'Güven',
    confidenceLevel: { high: 'yüksek', medium: 'orta', low: 'düşük' },
    whyTitle: 'Neden bu skor?',
    factorsTitle: 'Faktörler',
    weekTitle: 'Önümüzdeki 7 gün',
    loading: 'Gökyüzü okunuyor…',
    retry: 'Tekrar dene',
    errors: {
      invalid_request: 'Bu konum ya da tarih geçerli değil.',
      no_sunset: 'Bu tarihte burada güneş batmıyor.',
      no_data: 'Hiçbir hava modeli bu yer için henüz veri sunmuyor.',
      upstream: 'Hava durumu servisi yanıt vermiyor. Biraz sonra tekrar dene.',
      internal: 'Bizim tarafta bir şeyler ters gitti.',
      network: 'Sunucuya ulaşılamadı. Bağlantını kontrol et.',
    },
    noResults: 'Yer bulunamadı.',
    labels: { dull: 'Sönük', fair: 'Fena değil', good: 'İyi', spectacular: 'Muhteşem' },
    factors: {
      lightPath: 'Batı ufku',
      canvas: 'Bulut tuvali',
      overhead: 'Tepe açıklığı',
      clarity: 'Hava berraklığı',
      precip: 'Yağış',
    },
    factorHints: {
      lightPath: 'Güneş ışığının yolunda alçak bulut var mı?',
      canvas: 'Işığı yansıtacak orta/yüksek bulut var mı?',
      overhead: 'Tam tependeki alçak bulut gösteriyi gizler.',
      clarity: 'Pus, nem ve görüş mesafesi.',
      precip: 'Batımda yağış kötü, hemen öncesindeki yağış havayı temizler.',
    },
    reasons: {
      light_path_clear: 'Batı ufku açık, güneş ışığı bulutlara ulaşabilir.',
      light_path_partly_blocked: 'Batıdaki bir miktar alçak bulut ışığı azaltabilir.',
      light_path_blocked: 'Batı ufkundaki alçak bulut ışığı engelliyor.',
      canvas_ideal: 'Renkleri yakalamak için tam kıvamında bulut var.',
      clear_sky: 'Bulutsuz gökyüzü: temiz ama sade bir geçiş bekle.',
      canvas_thin: 'Işığı yakalayacak çok az bulut var.',
      canvas_heavy: 'Tepedeki kalın bulut renkleri yutabilir.',
      overhead_low_clouds: 'Tepedeki alçak bulut gökyüzünü gizliyor.',
      hazy: 'Pus ya da nem renkleri soldurur.',
      clean_air_after_rain: 'Yağmur havayı yeni temizledi, bu genelde renkleri derinleştirir.',
      raining: 'Gün batımı civarında yağmur bekleniyor.',
      afterglow_likely: 'Yüksek bulut var: batımdan 10–20 dk sonra da izle.',
      models_disagree: 'Hava modelleri birbirinden farklı diyor, tahmin belirsiz.',
      aerosol_unknown: 'Hava kalitesi verisi yok, pus tahmin edildi.',
    },
    language: 'Dil',
    footerData: 'Hava verisi Open-Meteo (CC BY 4.0). Tahminler garanti değil, tahmindir.',
    scoreOutOf: (n) => `100 üzerinden ${n}`,
    mapTitle: 'Işık nereden geliyor?',
    mapAria: (a) =>
      `Batan güneşin yönünü, ${a} derece, ve bu yöndeki bulut durumunu gösteren harita`,
    mapClear: 'açık',
    mapBlocked: 'alçak bulut',
    mapHere: 'Burası',
    mapLowCloud: 'alçak bulut',
    mapHighCloud: 'yüksek bulut',
    pushTitle: '🌅 Bu akşam izlemeye değer bir gün batımı',
    pushBody: (score, label, time) => `${label} (${score}/100) · Gün batımı ${time}`,
  },
};

export function confidenceBucket(c: number): 'high' | 'medium' | 'low' {
  if (c >= 0.75) return 'high';
  if (c >= 0.45) return 'medium';
  return 'low';
}

export function detectLang(navigatorLang: string | undefined): Lang {
  return navigatorLang?.toLowerCase().startsWith('tr') ? 'tr' : 'en';
}
